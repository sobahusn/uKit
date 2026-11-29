import { Context, Effect, Layer, Queue, Result, Schema, Stream } from "effect";
import { Directory, File, type FileHandle, FileMode, Paths } from "expo-file-system";
import * as FileSystemLegacy from "expo-file-system/legacy";
import TcpSocket from "react-native-tcp-socket";
import type Server from "react-native-tcp-socket/lib/types/Server";
import type Socket from "react-native-tcp-socket/lib/types/Socket";
import {
  type CancelTransferResponse,
  CancelTransferRequestSchema,
  InsufficientStorageError,
  PinInvalidError,
  type PrepareUploadRequest,
  PrepareUploadRequestSchema,
  type PrepareUploadResponse,
  type SenderPeerInfo,
  TransferAbortedError,
  type TransferFileMetadata,
  type TransferInfoResponse,
  type TransferSessionStatus,
  type UploadResponse,
  USHARE_API_PREFIX,
  USHARE_CHUNK_SIZE_BYTES,
  USHARE_DISK_SAFETY_MULTIPLIER,
  USHARE_PORT,
  sanitizeCrossOsFileName,
} from "./TransferProtocol.schema";

const MAX_HTTP_HEADER_BYTES = 64 * 1024;
const MAX_JSON_CONTROL_BODY_BYTES = 2 * 1024 * 1024;
const DEFAULT_SESSION_TTL_MS = 15 * 60 * 1000;

const utf8Encoder = new TextEncoder();
const utf8Decoder = new TextDecoder();

/**
 * Valid deterministic transitions for LAN transfer sessions.
 */
const ALLOWED_STATUS_TRANSITIONS: Record<
  TransferSessionStatus,
  ReadonlySet<TransferSessionStatus>
> = {
  Request: new Set<TransferSessionStatus>(["Accepted", "Declined", "Canceled"]),
  Accepted: new Set<TransferSessionStatus>(["Uploading", "Canceled"]),
  Declined: new Set<TransferSessionStatus>([]),
  Uploading: new Set<TransferSessionStatus>(["Uploading", "Finished", "Canceled"]),
  Finished: new Set<TransferSessionStatus>([]),
  Canceled: new Set<TransferSessionStatus>([]),
};

/**
 * Transitions a transfer session between protocol states deterministically,
 * failing with TransferAbortedError if the transition is illegal.
 */
export function transitionTransferStatus(
  sessionId: string,
  current: TransferSessionStatus,
  next: TransferSessionStatus,
): Effect.Effect<TransferSessionStatus, TransferAbortedError> {
  if (ALLOWED_STATUS_TRANSITIONS[current].has(next)) {
    return Effect.succeed(next);
  }
  return Effect.fail(
    new TransferAbortedError({
      sessionId,
      reason: `invalid-transition-${current}-to-${next}`,
      message: `Cannot transition transfer session ${sessionId} from ${current} to ${next}.`,
    }),
  );
}

/**
 * Validates that free device storage covers totalBytes * 1.1 safety margin.
 */
export function assertSufficientDiskSpace(
  totalBytes: number,
  availableBytes: number,
): Effect.Effect<void, InsufficientStorageError> {
  const safeTotal = Math.max(0, Number.isFinite(totalBytes) ? totalBytes : 0);
  const requiredBytes = Math.ceil(safeTotal * USHARE_DISK_SAFETY_MULTIPLIER);
  if (!Number.isFinite(availableBytes) || availableBytes < requiredBytes) {
    return Effect.fail(
      new InsufficientStorageError({
        requiredBytes,
        availableBytes: Number.isFinite(availableBytes) ? availableBytes : 0,
        message: `Insufficient free storage: need ${requiredBytes} bytes (including 10% safety buffer), only ${availableBytes} bytes available.`,
      }),
    );
  }
  return Effect.void;
}

/**
 * Queries currently available free bytes on local device storage.
 */
export const getFreeDiskBytes: Effect.Effect<number, InsufficientStorageError> =
  Effect.tryPromise({
    try: async () => {
      try {
        const free = await FileSystemLegacy.getFreeDiskStorageAsync();
        if (typeof free === "number" && Number.isFinite(free) && free >= 0) {
          return free;
        }
      } catch {
        // Fallback to synchronous Paths property when legacy bridge is unavailable.
      }
      const fallback = Paths.availableDiskSpace;
      return typeof fallback === "number" && Number.isFinite(fallback) ? fallback : 0;
    },
    catch: (error) =>
      new InsufficientStorageError({
        requiredBytes: 0,
        availableBytes: 0,
        message: `Unable to determine free disk storage: ${String(error)}`,
      }),
  });

export interface ParsedHttpHead {
  readonly method: string;
  readonly path: string;
  readonly query: Readonly<Record<string, string>>;
  readonly headers: Readonly<Record<string, string>>;
  readonly contentLength: number | null;
  readonly isChunked: boolean;
}

export interface HttpStreamParserHandlers {
  readonly onHeaders: (head: ParsedHttpHead) => Promise<void> | void;
  readonly onBodyChunk: (chunk: Uint8Array) => Promise<void> | void;
  readonly onComplete: (head: ParsedHttpHead) => Promise<void> | void;
}

/**
 * Stateful byte-oriented HTTP/1.1 incremental parser supporting fixed Content-Length
 * and Transfer-Encoding: chunked while emitting body slices capped at 64KB so large
 * payloads never buffer in JS memory.
 */
export interface HttpStreamParser {
  readonly push: (data: Uint8Array) => Promise<void>;
  readonly end: () => Promise<void>;
  readonly isCompleted: () => boolean;
}

function concatUint8(a: Uint8Array, b: Uint8Array): Uint8Array {
  if (a.byteLength === 0) return b;
  if (b.byteLength === 0) return a;
  const out = new Uint8Array(a.byteLength + b.byteLength);
  out.set(a, 0);
  out.set(b, a.byteLength);
  return out;
}

function findSequence(
  haystack: Uint8Array,
  needle: readonly number[],
  fromIndex = 0,
): number {
  const limit = haystack.byteLength - needle.length;
  outer: for (let i = Math.max(0, fromIndex); i <= limit; i += 1) {
    for (let j = 0; j < needle.length; j += 1) {
      if (haystack[i + j] !== needle[j]) {
        continue outer;
      }
    }
    return i;
  }
  return -1;
}

function parseHttpHeadBlock(headerBytes: Uint8Array): ParsedHttpHead {
  const text = utf8Decoder.decode(headerBytes);
  const lines = text.split("\r\n");
  const requestLine = lines[0] ?? "";
  const parts = requestLine.trim().split(/\s+/);
  const method = (parts[0] ?? "GET").toUpperCase();
  const rawTarget = parts[1] ?? "/";
  const qIndex = rawTarget.indexOf("?");
  const path = qIndex >= 0 ? rawTarget.slice(0, qIndex) : rawTarget;
  const queryString = qIndex >= 0 ? rawTarget.slice(qIndex + 1) : "";

  const query: Record<string, string> = {};
  if (queryString.length > 0) {
    const params = new URLSearchParams(queryString);
    params.forEach((value, key) => {
      query[key] = value;
    });
  }

  const headers: Record<string, string> = {};
  for (let i = 1; i < lines.length; i += 1) {
    const line = lines[i] ?? "";
    const colon = line.indexOf(":");
    if (colon > 0) {
      const name = line.slice(0, colon).trim().toLowerCase();
      const value = line.slice(colon + 1).trim();
      headers[name] = value;
    }
  }

  const transferEncoding = headers["transfer-encoding"]?.toLowerCase() ?? "";
  const isChunked = transferEncoding.includes("chunked");
  const rawLen = headers["content-length"];
  let contentLength: number | null = null;
  if (rawLen !== undefined && /^\d+$/.test(rawLen)) {
    const parsedLen = Number(rawLen);
    if (Number.isFinite(parsedLen) && parsedLen >= 0) {
      contentLength = parsedLen;
    }
  }

  return {
    method,
    path,
    query,
    headers,
    contentLength,
    isChunked,
  };
}

/**
 * Creates a byte-stream HTTP/1.1 parser that emits <=64KB Uint8Array body chunks.
 */
export function createHttpStreamParser(
  handlers: HttpStreamParserHandlers,
  maxChunkBytes: number = USHARE_CHUNK_SIZE_BYTES,
): HttpStreamParser {
  let phase: "headers" | "body_fixed" | "body_chunk_size" | "body_chunk_data" | "body_chunk_crlf" | "body_chunk_trailer" | "done" =
    "headers";
  let pending: Uint8Array = new Uint8Array(0);
  let head: ParsedHttpHead | null = null;
  let remainingFixedBytes = 0;
  let remainingChunkBytes = 0;

  const emitBodySlices = async (data: Uint8Array): Promise<void> => {
    let offset = 0;
    while (offset < data.byteLength) {
      const end = Math.min(data.byteLength, offset + maxChunkBytes);
      const slice = data.subarray(offset, end);
      await handlers.onBodyChunk(slice);
      offset = end;
    }
  };

  const finishRequest = async (): Promise<void> => {
    if (phase === "done" || head === null) {
      return;
    }
    phase = "done";
    await handlers.onComplete(head);
  };

  const push = async (incoming: Uint8Array): Promise<void> => {
    if (phase === "done") {
      return;
    }

    if (phase === "headers") {
      pending = concatUint8(pending, incoming);
      const headerEnd = findSequence(pending, [13, 10, 13, 10]);
      if (headerEnd < 0) {
        if (pending.byteLength > MAX_HTTP_HEADER_BYTES) {
          throw new Error("HTTP headers exceed maximum allowed 64KB size.");
        }
        return;
      }

      const headerSlice = pending.subarray(0, headerEnd);
      const bodyRemainder = pending.subarray(headerEnd + 4);
      pending = new Uint8Array(0);

      head = parseHttpHeadBlock(headerSlice);
      await handlers.onHeaders(head);

      if (head.isChunked) {
        phase = "body_chunk_size";
      } else if (head.contentLength !== null && head.contentLength > 0) {
        remainingFixedBytes = head.contentLength;
        phase = "body_fixed";
      } else {
        await finishRequest();
        return;
      }

      if (bodyRemainder.byteLength > 0) {
        await push(bodyRemainder);
      }
      return;
    }

    if (phase === "body_fixed") {
      const toConsume = Math.min(incoming.byteLength, remainingFixedBytes);
      if (toConsume > 0) {
        const bodySlice =
          toConsume === incoming.byteLength
            ? incoming
            : incoming.subarray(0, toConsume);
        remainingFixedBytes -= toConsume;
        await emitBodySlices(bodySlice);
      }
      if (remainingFixedBytes === 0) {
        await finishRequest();
      }
      return;
    }

    // Chunked transfer-encoding incremental parser
    pending = concatUint8(pending, incoming);

    while (true) {
      if (phase === "body_chunk_size") {
        const lineEnd = findSequence(pending, [13, 10]);
        if (lineEnd < 0) {
          return;
        }
        const rawSizeLine = utf8Decoder.decode(pending.subarray(0, lineEnd));
        pending = pending.subarray(lineEnd + 2);
        const semiIndex = rawSizeLine.indexOf(";");
        const hexSize = (semiIndex >= 0 ? rawSizeLine.slice(0, semiIndex) : rawSizeLine).trim();
        const chunkLen = Number.parseInt(hexSize, 16);
        if (!Number.isFinite(chunkLen) || chunkLen < 0) {
          throw new Error(`Invalid HTTP chunk size: "${rawSizeLine}"`);
        }
        if (chunkLen === 0) {
          phase = "body_chunk_trailer";
        } else {
          remainingChunkBytes = chunkLen;
          phase = "body_chunk_data";
        }
        continue;
      }

      if (phase === "body_chunk_data") {
        if (pending.byteLength === 0) {
          return;
        }
        const take = Math.min(pending.byteLength, remainingChunkBytes);
        const dataSlice = pending.subarray(0, take);
        pending = pending.subarray(take);
        remainingChunkBytes -= take;
        await emitBodySlices(dataSlice);
        if (remainingChunkBytes === 0) {
          phase = "body_chunk_crlf";
        }
        continue;
      }

      if (phase === "body_chunk_crlf") {
        if (pending.byteLength < 2) {
          return;
        }
        if (pending[0] !== 13 || pending[1] !== 10) {
          throw new Error("Malformed HTTP chunk terminator (expected CRLF).");
        }
        pending = pending.subarray(2);
        phase = "body_chunk_size";
        continue;
      }

      if (phase === "body_chunk_trailer") {
        // Terminal 0-byte chunk ends immediately with \r\n or optional trailers + \r\n\r\n.
        if (pending.byteLength >= 2 && pending[0] === 13 && pending[1] === 10) {
          pending = pending.subarray(2);
          await finishRequest();
          return;
        }
        const trailerEnd = findSequence(pending, [13, 10, 13, 10]);
        if (trailerEnd >= 0) {
          pending = pending.subarray(trailerEnd + 4);
          await finishRequest();
          return;
        }
        return;
      }
    }
  };

  const end = async (): Promise<void> => {
    if (phase === "done") {
      return;
    }
    if (head !== null && head.contentLength === null && !head.isChunked) {
      await finishRequest();
    }
  };

  return {
    push,
    end,
    isCompleted: () => phase === "done",
  };
}

export interface IncomingFileState {
  readonly metadata: TransferFileMetadata;
  readonly sanitizedFileName: string;
  readonly token: string;
  readonly bytesReceived: number;
  readonly completed: boolean;
  readonly savedUri?: string | undefined;
}

export interface TransferSession {
  readonly sessionId: string;
  readonly sender: SenderPeerInfo;
  readonly senderIp: string;
  readonly status: TransferSessionStatus;
  readonly totalBytes: number;
  readonly bytesReceived: number;
  readonly files: Readonly<Record<string, IncomingFileState>>;
  readonly createdAt: number;
  readonly updatedAt: number;
}

export interface TransferServerStartOptions {
  readonly port?: number;
  readonly host?: string;
  readonly pin?: string;
  readonly autoAccept?: boolean;
  readonly exportDirectoryUri?: string;
}

export interface TransferServerServiceShape {
  readonly startServer: (
    localInfo: TransferInfoResponse,
    options?: TransferServerStartOptions,
  ) => Effect.Effect<{ readonly port: number }, TransferAbortedError>;
  readonly stopServer: Effect.Effect<void, never>;
  readonly isRunning: Effect.Effect<boolean, never>;
  readonly respondToRequest: (
    sessionId: string,
    accept: boolean,
  ) => Effect.Effect<TransferSession, TransferAbortedError>;
  readonly cancelSession: (
    sessionId: string,
    reason?: string,
  ) => Effect.Effect<CancelTransferResponse, TransferAbortedError>;
  readonly getSessions: Effect.Effect<readonly TransferSession[], never>;
  readonly sessionChangesStream: Stream.Stream<readonly TransferSession[]>;
}

export class TransferServerService extends Context.Service<
  TransferServerService,
  TransferServerServiceShape
>()("@ukit/core/transfer/TransferServerService") {}

interface ActivePartUpload {
  readonly sessionId: string;
  readonly fileId: string;
  readonly partFile: File;
  readonly handle: FileHandle;
  bytesWritten: number;
  completed: boolean;
}

interface InternalSessionRecord {
  session: TransferSession;
  readonly tempDir: Directory;
  readonly partFiles: Map<string, File>;
  readonly openUploads: Set<ActivePartUpload>;
  approvalResolver?: ((accepted: boolean) => void) | undefined;
}

function createIdSuffix(): string {
  const rand = Math.floor(Math.random() * 1_000_000_000)
    .toString(36)
    .padStart(6, "0");
  return `${Date.now().toString(36)}-${rand}`;
}

function writeHttpJsonResponse(
  socket: Socket,
  statusCode: number,
  statusText: string,
  payload: unknown,
): void {
  if (socket.destroyed) {
    return;
  }
  const json = JSON.stringify(payload);
  const bodyBytes = utf8Encoder.encode(json);
  const headers = [
    `HTTP/1.1 ${statusCode} ${statusText}`,
    "Content-Type: application/json; charset=utf-8",
    `Content-Length: ${bodyBytes.byteLength}`,
    "Connection: close",
    "",
    "",
  ].join("\r\n");

  try {
    socket.write(headers);
    socket.end(bodyBytes);
  } catch {
    try {
      socket.destroy();
    } catch {
      // Ignore secondary destroy errors.
    }
  }
}

function safeTokenName(raw: string): string {
  return raw.replace(/[^A-Za-z0-9._-]/g, "_").slice(0, 64) || "item";
}

function getStagingDirectory(sessionId: string): Directory {
  const safeId = safeTokenName(sessionId);
  return new Directory(Paths.cache, "ushare-staging", safeId);
}

function ensureDefaultExportDirectory(): Directory {
  const dir = new Directory(Paths.document, "ukit-exports");
  if (!dir.exists) {
    dir.create({ intermediates: true, idempotent: true });
  }
  return dir;
}

function buildUniqueExportFile(
  exportDirUri: string | undefined,
  sanitizedName: string,
): File {
  const targetDir =
    exportDirUri !== undefined && exportDirUri.length > 0
      ? new Directory(exportDirUri)
      : ensureDefaultExportDirectory();

  if (!targetDir.exists) {
    targetDir.create({ intermediates: true, idempotent: true });
  }

  const candidate = new File(targetDir, sanitizedName);
  if (!candidate.exists) {
    return candidate;
  }

  const lastDot = sanitizedName.lastIndexOf(".");
  const hasExt = lastDot > 0 && lastDot < sanitizedName.length - 1;
  const stem = hasExt ? sanitizedName.slice(0, lastDot) : sanitizedName;
  const ext = hasExt ? sanitizedName.slice(lastDot) : "";

  for (let i = 1; i <= 9999; i += 1) {
    const suffixed = sanitizeCrossOsFileName(`${stem} (${i})${ext}`);
    const nextFile = new File(targetDir, suffixed);
    if (!nextFile.exists) {
      return nextFile;
    }
  }

  return new File(targetDir, sanitizeCrossOsFileName(`${stem}-${Date.now()}${ext}`));
}

/**
 * Streams chunked file payload from a temp .part File into the final destination
 * using sequential 64KB FileHandle reads/writes when File.move is unavailable across volumes.
 */
async function commitPartFileToDestination(
  partFile: File,
  destinationFile: File,
): Promise<string> {
  destinationFile.create({ intermediates: true, overwrite: true });
  const reader = partFile.open(FileMode.ReadOnly);
  const writer = destinationFile.open(FileMode.Truncate);
  try {
    while (true) {
      const chunk = await reader.readBytes(USHARE_CHUNK_SIZE_BYTES);
      if (chunk.byteLength === 0) {
        break;
      }
      writer.writeBytes(chunk);
    }
  } finally {
    try {
      reader.close();
    } catch {
      // Ignore close failures on cleanup.
    }
    try {
      writer.close();
    } catch {
      // Ignore close failures on cleanup.
    }
  }

  try {
    if (partFile.exists) {
      partFile.delete();
    }
  } catch {
    // Ignore best-effort staging removal errors.
  }

  return destinationFile.uri;
}

export const TransferServerLive: Layer.Layer<TransferServerService> = Layer.effect(
  TransferServerService,
  Effect.sync(() => {
    const sessions = new Map<string, InternalSessionRecord>();
    const listeners = new Set<(snapshot: readonly TransferSession[]) => void>();
    let activeServer: Server | null = null;
    let activeLocalInfo: TransferInfoResponse | null = null;
    let activeOptions: TransferServerStartOptions = {};
    let expiryTimer: ReturnType<typeof setInterval> | null = null;

    const getSnapshot = (): readonly TransferSession[] =>
      Array.from(sessions.values())
        .map((entry) => entry.session)
        .sort((a, b) => b.createdAt - a.createdAt);

    const notifyListeners = () => {
      const snapshot = getSnapshot();
      for (const listener of listeners) {
        listener(snapshot);
      }
    };

    const cleanupSessionResources = (record: InternalSessionRecord): number => {
      let cleanedCount = 0;

      for (const activeUpload of record.openUploads) {
        try {
          activeUpload.handle.close();
        } catch {
          // Handle might already be closed.
        }
      }
      record.openUploads.clear();

      for (const partFile of record.partFiles.values()) {
        try {
          if (partFile.exists) {
            partFile.delete();
            cleanedCount += 1;
          }
        } catch {
          // Ignore individual unlink failures during cleanup.
        }
      }
      record.partFiles.clear();

      try {
        if (record.tempDir.exists) {
          record.tempDir.delete();
        }
      } catch {
        // Ignore directory cleanup failures.
      }

      if (record.approvalResolver !== undefined) {
        const resolveApproval = record.approvalResolver;
        record.approvalResolver = undefined;
        resolveApproval(false);
      }

      return cleanedCount;
    };

    const abortOrCancelSessionSync = (
      sessionId: string,
      targetStatus: "Declined" | "Canceled" = "Canceled",
    ): { readonly session: TransferSession; readonly cleanedTempFiles: number } | null => {
      const record = sessions.get(sessionId);
      if (record === undefined) {
        return null;
      }

      const cleanedTempFiles = cleanupSessionResources(record);
      const current = record.session.status;
      const canTransition = ALLOWED_STATUS_TRANSITIONS[current].has(targetStatus);
      const nextStatus = canTransition ? targetStatus : current;

      record.session = {
        ...record.session,
        status: nextStatus,
        updatedAt: Date.now(),
      };
      notifyListeners();
      return { session: record.session, cleanedTempFiles };
    };

    const stopServerSync = () => {
      if (expiryTimer !== null) {
        clearInterval(expiryTimer);
        expiryTimer = null;
      }

      for (const sessionId of sessions.keys()) {
        const entry = sessions.get(sessionId);
        if (
          entry !== undefined &&
          (entry.session.status === "Request" ||
            entry.session.status === "Accepted" ||
            entry.session.status === "Uploading")
        ) {
          abortOrCancelSessionSync(sessionId, "Canceled");
        }
      }

      const server = activeServer;
      activeServer = null;
      if (server !== null) {
        try {
          server.close();
        } catch {
          // Ignore TCP server teardown error.
        }
      }
    };

    const handlePrepareUpload = async (
      rawBody: Uint8Array,
      senderIp: string,
    ): Promise<{
      readonly status: number;
      readonly statusText: string;
      readonly payload: unknown;
    }> => {
      let parsedJson: unknown;
      try {
        parsedJson = JSON.parse(utf8Decoder.decode(rawBody));
      } catch {
        return {
          status: 400,
          statusText: "Bad Request",
          payload: { error: "InvalidJsonBody", message: "Request body must be valid JSON." },
        };
      }

      const decoded = Schema.decodeUnknownResult(PrepareUploadRequestSchema)(parsedJson);
      if (Result.isFailure(decoded)) {
        return {
          status: 400,
          statusText: "Bad Request",
          payload: {
            error: "ValidationError",
            message: "prepare-upload payload failed schema validation.",
          },
        };
      }

      const reqBody: PrepareUploadRequest = decoded.success;

      if (
        activeOptions.pin !== undefined &&
        activeOptions.pin.length > 0 &&
        reqBody.pin !== activeOptions.pin
      ) {
        const pinError = new PinInvalidError({
          message: "Transfer rejected: invalid or missing PIN.",
        });
        return {
          status: 401,
          statusText: "Unauthorized",
          payload: { error: pinError._tag, message: pinError.message },
        };
      }

      const entries = Object.entries(reqBody.files);
      if (entries.length === 0) {
        return {
          status: 400,
          statusText: "Bad Request",
          payload: {
            error: "EmptyManifest",
            message: "At least one file entry is required.",
          },
        };
      }

      let totalBytes = 0;
      for (const [, fileMeta] of entries) {
        if (!Number.isFinite(fileMeta.size) || fileMeta.size < 0) {
          return {
            status: 400,
            statusText: "Bad Request",
            payload: {
              error: "InvalidFileSize",
              message: `Invalid size for file "${fileMeta.fileName}".`,
            },
          };
        }
        totalBytes += fileMeta.size;
      }

      const diskResult = await Effect.runPromiseExit(
        Effect.gen(function* () {
          const freeBytes = yield* getFreeDiskBytes;
          yield* assertSufficientDiskSpace(totalBytes, freeBytes);
        }),
      );
      if (diskResult._tag === "Failure") {
        const storageErr = new InsufficientStorageError({
          requiredBytes: Math.ceil(totalBytes * USHARE_DISK_SAFETY_MULTIPLIER),
          availableBytes: 0,
          message:
            "Insufficient free disk space to safely receive transfer (1.1x margin required).",
        });
        return {
          status: 507,
          statusText: "Insufficient Storage",
          payload: { error: storageErr._tag, message: storageErr.message },
        };
      }

      const sessionId = `ushare-${createIdSuffix()}`;
      const stagingDir = getStagingDirectory(sessionId);
      const fileStates: Record<string, IncomingFileState> = {};
      const tokenMap: Record<string, string> = {};

      for (const [fileId, fileMeta] of entries) {
        const sanitizedFileName = sanitizeCrossOsFileName(fileMeta.fileName);
        const token = `tok-${createIdSuffix()}`;
        tokenMap[fileId] = token;
        fileStates[fileId] = {
          metadata: fileMeta,
          sanitizedFileName,
          token,
          bytesReceived: 0,
          completed: false,
        };
      }

      const now = Date.now();
      const initialSession: TransferSession = {
        sessionId,
        sender: reqBody.info,
        senderIp,
        status: "Request",
        totalBytes,
        bytesReceived: 0,
        files: fileStates,
        createdAt: now,
        updatedAt: now,
      };

      const record: InternalSessionRecord = {
        session: initialSession,
        tempDir: stagingDir,
        partFiles: new Map(),
        openUploads: new Set(),
      };
      sessions.set(sessionId, record);
      notifyListeners();

      const autoAccept = activeOptions.autoAccept ?? true;
      let accepted = autoAccept;
      if (!autoAccept) {
        accepted = await new Promise<boolean>((resolve) => {
          record.approvalResolver = resolve;
        });
      } else {
        const transitionExit = Effect.runSyncExit(
          transitionTransferStatus(sessionId, record.session.status, "Accepted"),
        );
        if (transitionExit._tag === "Success") {
          record.session = {
            ...record.session,
            status: transitionExit.value,
            updatedAt: Date.now(),
          };
          notifyListeners();
        }
      }

      if (!accepted) {
        if (record.session.status === "Request") {
          abortOrCancelSessionSync(sessionId, "Declined");
        }
        const declinedPayload: PrepareUploadResponse = {
          sessionId,
          accepted: false,
          files: {},
        };
        return {
          status: 403,
          statusText: "Forbidden",
          payload: declinedPayload,
        };
      }

      const responsePayload: PrepareUploadResponse = {
        sessionId,
        accepted: true,
        files: tokenMap,
        expiresAt: now + DEFAULT_SESSION_TTL_MS,
      };
      return {
        status: 200,
        statusText: "OK",
        payload: responsePayload,
      };
    };

    const handleCancelEndpoint = async (
      rawBody: Uint8Array,
    ): Promise<{
      readonly status: number;
      readonly statusText: string;
      readonly payload: unknown;
    }> => {
      let parsedJson: unknown;
      try {
        parsedJson = JSON.parse(utf8Decoder.decode(rawBody));
      } catch {
        return {
          status: 400,
          statusText: "Bad Request",
          payload: { error: "InvalidJsonBody", message: "Request body must be valid JSON." },
        };
      }

      const decoded = Schema.decodeUnknownResult(CancelTransferRequestSchema)(parsedJson);
      if (Result.isFailure(decoded)) {
        return {
          status: 400,
          statusText: "Bad Request",
          payload: {
            error: "ValidationError",
            message: "cancel payload requires a valid sessionId.",
          },
        };
      }

      const result = abortOrCancelSessionSync(decoded.success.sessionId, "Canceled");
      if (result === null) {
        return {
          status: 404,
          statusText: "Not Found",
          payload: {
            error: "SessionNotFound",
            message: `Transfer session ${decoded.success.sessionId} does not exist.`,
          },
        };
      }

      const response: CancelTransferResponse = {
        sessionId: result.session.sessionId,
        status: result.session.status,
        cleanedTempFiles: result.cleanedTempFiles,
      };
      return {
        status: 200,
        statusText: "OK",
        payload: response,
      };
    };

    const handleTcpConnection = (socket: Socket) => {
      const senderIp = socket.remoteAddress ?? "0.0.0.0";
      let jsonChunks: Uint8Array[] = [];
      let jsonBytes = 0;
      let activeUpload: ActivePartUpload | null = null;
      let activeRoute: "info" | "prepare-upload" | "upload" | "cancel" | "not-found" =
        "not-found";
      let requestFailed = false;
      let responseSent = false;

      const sendOnce = (status: number, statusText: string, payload: unknown) => {
        if (responseSent) {
          return;
        }
        responseSent = true;
        writeHttpJsonResponse(socket, status, statusText, payload);
      };

      const abortActiveUpload = () => {
        if (activeUpload === null || activeUpload.completed) {
          return;
        }
        const upload = activeUpload;
        activeUpload = null;
        const record = sessions.get(upload.sessionId);
        if (record !== undefined) {
          record.openUploads.delete(upload);
          abortOrCancelSessionSync(upload.sessionId, "Canceled");
        } else {
          try {
            upload.handle.close();
          } catch {
            // Ignore cleanup error.
          }
          try {
            if (upload.partFile.exists) {
              upload.partFile.delete();
            }
          } catch {
            // Ignore cleanup error.
          }
        }
      };

      const parser = createHttpStreamParser({
        onHeaders: async (head) => {
          const { method, path, query } = head;

          if (method === "GET" && path === `${USHARE_API_PREFIX}/info`) {
            activeRoute = "info";
            return;
          }
          if (method === "POST" && path === `${USHARE_API_PREFIX}/prepare-upload`) {
            activeRoute = "prepare-upload";
            return;
          }
          if (method === "POST" && path === `${USHARE_API_PREFIX}/cancel`) {
            activeRoute = "cancel";
            return;
          }
          if (method === "POST" && path === `${USHARE_API_PREFIX}/upload`) {
            activeRoute = "upload";
            const sessionId = query["sessionId"] ?? "";
            const fileId = query["fileId"] ?? "";
            const token = query["token"] ?? "";

            const record = sessions.get(sessionId);
            if (record === undefined) {
              requestFailed = true;
              sendOnce(404, "Not Found", {
                error: "SessionNotFound",
                message: `Unknown session "${sessionId}".`,
              });
              return;
            }

            const fileState = record.session.files[fileId];
            if (fileState === undefined || fileState.token !== token) {
              requestFailed = true;
              sendOnce(403, "Forbidden", {
                error: "InvalidUploadToken",
                message: "File ID or upload token is invalid for this session.",
              });
              return;
            }

            if (
              record.session.status !== "Accepted" &&
              record.session.status !== "Uploading"
            ) {
              requestFailed = true;
              sendOnce(409, "Conflict", {
                error: "InvalidSessionState",
                message: `Session ${sessionId} is in "${record.session.status}" state and cannot accept uploads.`,
              });
              return;
            }

            if (record.session.status !== "Uploading") {
              const nextStatusExit = Effect.runSyncExit(
                transitionTransferStatus(sessionId, record.session.status, "Uploading"),
              );
              if (nextStatusExit._tag === "Failure") {
                requestFailed = true;
                sendOnce(409, "Conflict", {
                  error: "TransferAbortedError",
                  message: `Session ${sessionId} could not enter Uploading state.`,
                });
                return;
              }
              record.session = {
                ...record.session,
                status: nextStatusExit.value,
                updatedAt: Date.now(),
              };
              notifyListeners();
            }

            if (!record.tempDir.exists) {
              record.tempDir.create({ intermediates: true, idempotent: true });
            }
            const partFile = new File(record.tempDir, `${safeTokenName(fileId)}.part`);
            partFile.create({ intermediates: true, overwrite: true });
            const handle = partFile.open(FileMode.Truncate);
            record.partFiles.set(fileId, partFile);

            const uploadEntry: ActivePartUpload = {
              sessionId,
              fileId,
              partFile,
              handle,
              bytesWritten: 0,
              completed: false,
            };
            record.openUploads.add(uploadEntry);
            activeUpload = uploadEntry;
            return;
          }

          activeRoute = "not-found";
          requestFailed = true;
          sendOnce(404, "Not Found", {
            error: "EndpointNotFound",
            message: `Unknown uShare endpoint: ${method} ${path}`,
          });
        },
        onBodyChunk: async (chunk) => {
          if (requestFailed) {
            return;
          }
          if (activeRoute === "prepare-upload" || activeRoute === "cancel") {
            jsonBytes += chunk.byteLength;
            if (jsonBytes > MAX_JSON_CONTROL_BODY_BYTES) {
              requestFailed = true;
              jsonChunks = [];
              sendOnce(413, "Payload Too Large", {
                error: "PayloadTooLarge",
                message: "Control JSON payload exceeds 2MB limit.",
              });
              return;
            }
            jsonChunks.push(chunk);
            return;
          }

          if (activeRoute === "upload" && activeUpload !== null) {
            const record = sessions.get(activeUpload.sessionId);
            if (
              record === undefined ||
              record.session.status === "Canceled" ||
              record.session.status === "Declined"
            ) {
              requestFailed = true;
              abortActiveUpload();
              sendOnce(409, "Conflict", {
                error: "TransferAbortedError",
                message: "Transfer was canceled while uploading.",
              });
              return;
            }

            activeUpload.handle.writeBytes(chunk);
            activeUpload.bytesWritten += chunk.byteLength;

            const prevFileState = record.session.files[activeUpload.fileId];
            if (prevFileState !== undefined) {
              const updatedFiles: Record<string, IncomingFileState> = {
                ...record.session.files,
                [activeUpload.fileId]: {
                  ...prevFileState,
                  bytesReceived: activeUpload.bytesWritten,
                },
              };
              const totalReceived = Object.values(updatedFiles).reduce(
                (acc, f) => acc + f.bytesReceived,
                0,
              );
              record.session = {
                ...record.session,
                bytesReceived: totalReceived,
                files: updatedFiles,
                updatedAt: Date.now(),
              };
            }
          }
        },
        onComplete: async () => {
          if (requestFailed) {
            return;
          }
          if (activeRoute === "info") {
            if (activeLocalInfo === null) {
              sendOnce(503, "Service Unavailable", {
                error: "ServerNotConfigured",
                message: "Local uShare device info is unavailable.",
              });
              return;
            }
            sendOnce(200, "OK", activeLocalInfo);
            return;
          }

          if (activeRoute === "prepare-upload") {
            const fullBody = concatChunks(jsonChunks, jsonBytes);
            jsonChunks = [];
            const res = await handlePrepareUpload(fullBody, senderIp);
            sendOnce(res.status, res.statusText, res.payload);
            return;
          }

          if (activeRoute === "cancel") {
            const fullBody = concatChunks(jsonChunks, jsonBytes);
            jsonChunks = [];
            const res = await handleCancelEndpoint(fullBody);
            sendOnce(res.status, res.statusText, res.payload);
            return;
          }

          if (activeRoute === "upload" && activeUpload !== null) {
            const upload = activeUpload;
            upload.completed = true;
            try {
              upload.handle.close();
            } catch {
              // Ignore handle close failures on normal completion.
            }

            const record = sessions.get(upload.sessionId);
            if (record === undefined) {
              sendOnce(410, "Gone", {
                error: "SessionGone",
                message: "Transfer session no longer exists.",
              });
              return;
            }

            record.openUploads.delete(upload);
            const currentFileState = record.session.files[upload.fileId];
            if (currentFileState === undefined) {
              sendOnce(404, "Not Found", {
                error: "FileNotFound",
                message: "Uploaded file metadata no longer exists.",
              });
              return;
            }

            const destFile = buildUniqueExportFile(
              activeOptions.exportDirectoryUri,
              currentFileState.sanitizedFileName,
            );
            const savedUri = await commitPartFileToDestination(
              upload.partFile,
              destFile,
            );
            record.partFiles.delete(upload.fileId);

            const nextFiles: Record<string, IncomingFileState> = {
              ...record.session.files,
              [upload.fileId]: {
                ...currentFileState,
                bytesReceived: upload.bytesWritten,
                completed: true,
                savedUri,
              },
            };

            const allDone = Object.values(nextFiles).every((item) => item.completed);
            let nextStatus = record.session.status;
            if (allDone) {
              const doneExit = Effect.runSyncExit(
                transitionTransferStatus(upload.sessionId, nextStatus, "Finished"),
              );
              if (doneExit._tag === "Success") {
                nextStatus = doneExit.value;
              }
              try {
                if (record.tempDir.exists) {
                  record.tempDir.delete();
                }
              } catch {
                // Ignore temp directory removal errors.
              }
            }

            record.session = {
              ...record.session,
              status: nextStatus,
              bytesReceived: Object.values(nextFiles).reduce(
                (acc, f) => acc + f.bytesReceived,
                0,
              ),
              files: nextFiles,
              updatedAt: Date.now(),
            };
            notifyListeners();

            const uploadResponse: UploadResponse = {
              sessionId: upload.sessionId,
              fileId: upload.fileId,
              bytesWritten: upload.bytesWritten,
              sessionStatus: record.session.status,
              savedUri,
            };
            sendOnce(200, "OK", uploadResponse);
          }
        },
      });

      let chain: Promise<void> = Promise.resolve();

      socket.on("data", (rawChunk: Buffer | string) => {
        const bytes =
          typeof rawChunk === "string"
            ? utf8Encoder.encode(rawChunk)
            : new Uint8Array(rawChunk);

        socket.pause();
        chain = chain
          .then(() => parser.push(bytes))
          .catch((error: unknown) => {
            requestFailed = true;
            abortActiveUpload();
            sendOnce(400, "Bad Request", {
              error: "StreamParseError",
              message: String(error),
            });
          })
          .finally(() => {
            if (!socket.destroyed && !responseSent) {
              socket.resume();
            }
          });
      });

      socket.on("end", () => {
        chain = chain
          .then(() => parser.end())
          .catch(() => {
            abortActiveUpload();
          });
      });

      socket.on("close", () => {
        chain = chain.then(() => {
          if (activeUpload !== null && !activeUpload.completed) {
            abortActiveUpload();
          }
        });
      });

      socket.on("error", () => {
        abortActiveUpload();
      });
    };

    const startServer = (
      localInfo: TransferInfoResponse,
      options?: TransferServerStartOptions,
    ): Effect.Effect<{ readonly port: number }, TransferAbortedError> =>
      Effect.gen(function* () {
        stopServerSync();

        activeLocalInfo = localInfo;
        activeOptions = options ?? {};
        const listenPort = options?.port ?? localInfo.port ?? USHARE_PORT;
        const listenHost = options?.host ?? "0.0.0.0";

        const boundPort = yield* Effect.tryPromise({
          try: () =>
            new Promise<number>((resolve, reject) => {
              let settled = false;
              const server = TcpSocket.createServer(handleTcpConnection);

              server.on("error", (err: Error) => {
                if (!settled) {
                  settled = true;
                  try {
                    server.close();
                  } catch {
                    // Ignore cleanup error.
                  }
                  reject(err);
                }
              });

              server.listen(
                { port: listenPort, host: listenHost, reuseAddress: true },
                () => {
                  activeServer = server;
                  const addr = server.address();
                  const resolvedPort = addr?.port ?? listenPort;
                  if (!settled) {
                    settled = true;
                    resolve(resolvedPort);
                  }
                },
              );
            }),
          catch: (error) =>
            new TransferAbortedError({
              sessionId: "server",
              reason: "tcp-server-listen-failed",
              message: `Failed to start uShare TCP server on ${listenHost}:${listenPort}: ${String(error)}`,
            }),
        });

        expiryTimer = setInterval(() => {
          const now = Date.now();
          for (const [sessionId, record] of sessions.entries()) {
            if (
              record.session.status === "Request" &&
              now - record.session.updatedAt > DEFAULT_SESSION_TTL_MS
            ) {
              abortOrCancelSessionSync(sessionId, "Canceled");
            }
          }
        }, 60_000);

        return { port: boundPort };
      });

    const stopServer: Effect.Effect<void, never> = Effect.sync(() => {
      stopServerSync();
    });

    const isRunning: Effect.Effect<boolean, never> = Effect.sync(
      () => activeServer !== null,
    );

    const respondToRequest = (
      sessionId: string,
      accept: boolean,
    ): Effect.Effect<TransferSession, TransferAbortedError> =>
      Effect.gen(function* () {
        const record = sessions.get(sessionId);
        if (record === undefined) {
          return yield* Effect.fail(
            new TransferAbortedError({
              sessionId,
              reason: "session-not-found",
              message: `Transfer session ${sessionId} was not found.`,
            }),
          );
        }

        const targetStatus: TransferSessionStatus = accept ? "Accepted" : "Declined";
        const nextStatus = yield* transitionTransferStatus(
          sessionId,
          record.session.status,
          targetStatus,
        );

        record.session = {
          ...record.session,
          status: nextStatus,
          updatedAt: Date.now(),
        };

        const resolveApproval = record.approvalResolver;
        record.approvalResolver = undefined;
        if (resolveApproval !== undefined) {
          resolveApproval(accept);
        }
        if (!accept) {
          cleanupSessionResources(record);
        }
        notifyListeners();
        return record.session;
      });

    const cancelSession = (
      sessionId: string,
      reason?: string,
    ): Effect.Effect<CancelTransferResponse, TransferAbortedError> =>
      Effect.gen(function* () {
        const record = sessions.get(sessionId);
        if (record === undefined) {
          return yield* Effect.fail(
            new TransferAbortedError({
              sessionId,
              reason: reason ?? "session-not-found",
              message: `Transfer session ${sessionId} was not found.`,
            }),
          );
        }

        const nextStatus = yield* transitionTransferStatus(
          sessionId,
          record.session.status,
          "Canceled",
        );
        const cleanedTempFiles = cleanupSessionResources(record);
        record.session = {
          ...record.session,
          status: nextStatus,
          updatedAt: Date.now(),
        };
        notifyListeners();

        return {
          sessionId,
          status: record.session.status,
          cleanedTempFiles,
        };
      });

    const getSessions: Effect.Effect<readonly TransferSession[], never> = Effect.sync(
      getSnapshot,
    );

    const sessionChangesStream: Stream.Stream<readonly TransferSession[]> =
      Stream.callback<readonly TransferSession[]>((queue) =>
        Effect.sync(() => {
          const listener = (snapshot: readonly TransferSession[]) => {
            Queue.offerUnsafe(queue, snapshot);
          };
          listeners.add(listener);
          Queue.offerUnsafe(queue, getSnapshot());
          return Effect.sync(() => {
            listeners.delete(listener);
          });
        }),
      );

    return {
      startServer,
      stopServer,
      isRunning,
      respondToRequest,
      cancelSession,
      getSessions,
      sessionChangesStream,
    };
  }),
);

function concatChunks(chunks: readonly Uint8Array[], totalBytes: number): Uint8Array {
  const out = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return out;
}
