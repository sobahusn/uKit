import { Context, Effect, Layer, Queue, Result, Schema, Stream } from "effect";
import { File, FileMode } from "expo-file-system";
import type Socket from "react-native-tcp-socket/lib/types/Socket";
import { formatCauseMessage } from "../../utils/formatters";
import { loadTcpSocketModule } from "./NativeTransferBridge";
import {
  connectPinnedTlsSocket,
  exchangeJsonOverPinnedTlsSocket,
} from "./TlsSecurityLayer";
import {
  type CancelTransferResponse,
  CertificateMismatchError,
  InsufficientStorageError,
  type PeerDevice,
  PinInvalidError,
  PinRateLimitedError,
  type PrepareUploadRequest,
  PrepareUploadResponseSchema,
  type SenderPeerInfo,
  TransferAbortedError,
  type TransferFileMetadata,
  USHARE_API_PREFIX,
  USHARE_CHUNK_SIZE_BYTES,
  utf8ByteLength,
} from "./TransferProtocol.schema";

const utf8Encoder = new TextEncoder();
const utf8Decoder = new TextDecoder();

export type TransferClientError =
  | CertificateMismatchError
  | PinInvalidError
  | PinRateLimitedError
  | InsufficientStorageError
  | TransferAbortedError;

export interface OutboundTransferItem {
  readonly id: string;
  readonly uri: string;
  readonly name: string;
  readonly size: number;
  readonly mimeType: string;
  readonly relativePath?: string | undefined;
  readonly textPayload?: string | undefined;
}

export interface OutboundTransferProgress {
  readonly sessionId: string;
  readonly peerAlias: string;
  readonly peerIp: string;
  readonly currentFileName: string;
  readonly bytesSent: number;
  readonly totalBytes: number;
  readonly completedFiles: number;
  readonly totalFiles: number;
}

export interface SendFilesInput {
  readonly peer: PeerDevice;
  readonly senderInfo: SenderPeerInfo;
  readonly items: readonly OutboundTransferItem[];
  readonly pin?: string | undefined;
  readonly chunkSizeBytes?: number | undefined;
}

export interface SendTransferResult {
  readonly sessionId: string;
  readonly filesTransferred: number;
  readonly bytesTransferred: number;
}

async function connectPlainSocket(
  host: string,
  port: number,
  timeoutMs = 5_000,
): Promise<Socket> {
  const tcpSocket = await loadTcpSocketModule();
  if (tcpSocket === null) {
    throw new Error("Development Build Required for LAN Sockets");
  }

  return new Promise((resolve, reject) => {
    let settled = false;
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      try {
        sock.destroy();
      } catch {
        // Ignore timeout destroy error.
      }
      reject(new Error(`TCP connection timed out to ${host}:${port}`));
    }, timeoutMs);

    const sock = tcpSocket.createConnection({ host, port }, () => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(sock);
    });

    sock.on("error", (err: Error) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      reject(err);
    });
  });
}

function exchangeJsonOverPlainSocket(
  socket: Socket,
  request: {
    readonly method: "GET" | "POST";
    readonly path: string;
    readonly hostHeader: string;
    readonly body?: unknown;
  },
): Promise<{ readonly status: number; readonly body: unknown }> {
  const payloadText =
    request.body !== undefined ? JSON.stringify(request.body) : "";
  const payloadBytes = utf8Encoder.encode(payloadText);

  const headers = [
    `${request.method} ${request.path} HTTP/1.1`,
    `Host: ${request.hostHeader}`,
    "Accept: application/json",
    ...(request.body !== undefined
      ? [
          "Content-Type: application/json; charset=utf-8",
          `Content-Length: ${payloadBytes.byteLength}`,
        ]
      : []),
    "Connection: close",
    "",
    "",
  ].join("\r\n");

  return new Promise((resolve, reject) => {
    const chunks: Uint8Array[] = [];
    let settled = false;

    socket.on("data", (chunk: Buffer | string) => {
      chunks.push(
        typeof chunk === "string"
          ? utf8Encoder.encode(chunk)
          : new Uint8Array(chunk),
      );
    });

    socket.on("error", (err: Error) => {
      if (settled) return;
      settled = true;
      reject(err);
    });

    socket.on("close", () => {
      if (settled) return;
      settled = true;
      const total = chunks.reduce((acc, c) => acc + c.byteLength, 0);
      const merged = new Uint8Array(total);
      let offset = 0;
      for (const part of chunks) {
        merged.set(part, offset);
        offset += part.byteLength;
      }
      const raw = utf8Decoder.decode(merged);
      const sep = raw.indexOf("\r\n\r\n");
      if (sep < 0) {
        reject(new Error("Malformed HTTP response from peer."));
        return;
      }
      const head = raw.slice(0, sep);
      const bodyRaw = raw.slice(sep + 4);
      const statusMatch = /^HTTP\/1\.\d\s+(\d+)/i.exec(head);
      const status = statusMatch ? Number(statusMatch[1]) : 0;
      try {
        resolve({ status, body: JSON.parse(bodyRaw) as unknown });
      } catch (err) {
        reject(err);
      }
    });

    socket.write(headers);
    if (payloadBytes.byteLength > 0) {
      socket.write(payloadBytes);
    }
  });
}

async function openPeerSocket(peer: PeerDevice): Promise<Socket> {
  if (peer.protocol === "https") {
    return Effect.runPromise(
      connectPinnedTlsSocket({
        host: peer.ip,
        port: peer.port,
        expectedFingerprint: peer.fingerprint,
      }),
    );
  }
  return connectPlainSocket(peer.ip, peer.port);
}

async function sendPeerJson(
  peer: PeerDevice,
  path: string,
  body: unknown,
): Promise<{ readonly status: number; readonly body: unknown }> {
  const socket = await openPeerSocket(peer);
  try {
    if (peer.protocol === "https") {
      return await exchangeJsonOverPinnedTlsSocket(socket as never, {
        method: "POST",
        path,
        hostHeader: `${peer.ip}:${peer.port}`,
        body,
      });
    }
    return await exchangeJsonOverPlainSocket(socket, {
      method: "POST",
      path,
      hostHeader: `${peer.ip}:${peer.port}`,
      body,
    });
  } finally {
    try {
      socket.destroy();
    } catch {
      // Ignore cleanup close error.
    }
  }
}

async function streamUploadBodyToPeer(input: {
  readonly peer: PeerDevice;
  readonly sessionId: string;
  readonly fileId: string;
  readonly token: string;
  readonly item: OutboundTransferItem;
  readonly chunkSizeBytes: number;
  readonly isCanceled: () => boolean;
  readonly onChunkSent: (bytesDelta: number) => void;
}): Promise<void> {
  const socket = await openPeerSocket(input.peer);
  const path =
    `${USHARE_API_PREFIX}/upload` +
    `?sessionId=${encodeURIComponent(input.sessionId)}` +
    `&fileId=${encodeURIComponent(input.fileId)}` +
    `&token=${encodeURIComponent(input.token)}`;

  let inlineBytes: Uint8Array | null = null;
  let contentLength = input.item.size;
  if (input.item.textPayload !== undefined) {
    inlineBytes = utf8Encoder.encode(input.item.textPayload);
    contentLength = inlineBytes.byteLength;
  }

  const head = [
    `POST ${path} HTTP/1.1`,
    `Host: ${input.peer.ip}:${input.peer.port}`,
    `Content-Type: ${input.item.mimeType || "application/octet-stream"}`,
    `Content-Length: ${contentLength}`,
    "Connection: close",
    "",
    "",
  ].join("\r\n");

  const responseDone = new Promise<void>((resolve, reject) => {
    const resChunks: Uint8Array[] = [];
    let settled = false;

    socket.on("data", (chunk: Buffer | string) => {
      resChunks.push(
        typeof chunk === "string"
          ? utf8Encoder.encode(chunk)
          : new Uint8Array(chunk),
      );
    });

    socket.on("error", (err: Error) => {
      if (settled) return;
      settled = true;
      reject(err);
    });

    socket.on("close", () => {
      if (settled) return;
      settled = true;
      const total = resChunks.reduce((acc, c) => acc + c.byteLength, 0);
      if (total === 0 && input.isCanceled()) {
        resolve();
        return;
      }
      const merged = new Uint8Array(total);
      let offset = 0;
      for (const c of resChunks) {
        merged.set(c, offset);
        offset += c.byteLength;
      }
      const raw = utf8Decoder.decode(merged);
      const statusMatch = /^HTTP\/1\.\d\s+(\d+)/i.exec(raw);
      const status = statusMatch ? Number(statusMatch[1]) : 0;
      if (status >= 200 && status < 300) {
        resolve();
      } else {
        reject(new Error(`Peer returned HTTP ${status} during chunk upload.`));
      }
    });
  });

  try {
    socket.write(head);

    if (inlineBytes !== null) {
      let offset = 0;
      while (offset < inlineBytes.byteLength) {
        if (input.isCanceled()) {
          throw new TransferAbortedError({
            sessionId: input.sessionId,
            reason: "canceled-by-user",
            message: "Outbound transfer canceled.",
          });
        }
        const end = Math.min(inlineBytes.byteLength, offset + input.chunkSizeBytes);
        const slice = inlineBytes.subarray(offset, end);
        socket.write(slice);
        input.onChunkSent(slice.byteLength);
        offset = end;
      }
    } else {
      const file = new File(input.item.uri);
      const reader = file.open(FileMode.ReadOnly);
      try {
        while (true) {
          if (input.isCanceled()) {
            throw new TransferAbortedError({
              sessionId: input.sessionId,
              reason: "canceled-by-user",
              message: "Outbound transfer canceled.",
            });
          }
          const chunk = await reader.readBytes(input.chunkSizeBytes);
          if (chunk.byteLength === 0) {
            break;
          }
          socket.write(chunk);
          input.onChunkSent(chunk.byteLength);
        }
      } finally {
        try {
          reader.close();
        } catch {
          // Ignore close cleanup failure.
        }
      }
    }

    await responseDone;
  } catch (err) {
    try {
      socket.destroy();
    } catch {
      // Ignore destroy error.
    }
    throw err;
  }
}

export interface TransferClientServiceShape {
  readonly sendFilesToPeer: (
    input: SendFilesInput,
  ) => Effect.Effect<SendTransferResult, TransferClientError>;
  readonly sendTextToPeer: (input: {
    readonly peer: PeerDevice;
    readonly senderInfo: SenderPeerInfo;
    readonly text: string;
    readonly pin?: string | undefined;
  }) => Effect.Effect<SendTransferResult, TransferClientError>;
  readonly cancelOutboundTransfer: (
    sessionId: string,
    reason?: string,
  ) => Effect.Effect<CancelTransferResponse | null, never>;
  readonly sendProgressStream: Stream.Stream<OutboundTransferProgress | null>;
}

export class TransferClientService extends Context.Service<
  TransferClientService,
  TransferClientServiceShape
>()("@ukit/core/transfer/TransferClientService") {}

const globalSendProgressListeners = new Set<
  (progress: OutboundTransferProgress | null) => void
>();

export const uShareSendProgressStream: Stream.Stream<
  OutboundTransferProgress | null
> = Stream.callback<OutboundTransferProgress | null>((queue) =>
  Effect.sync(() => {
    const listener = (progress: OutboundTransferProgress | null) => {
      Queue.offerUnsafe(queue, progress);
    };
    globalSendProgressListeners.add(listener);
    return Effect.sync(() => {
      globalSendProgressListeners.delete(listener);
    });
  }),
);

export const TransferClientLive: Layer.Layer<TransferClientService> = Layer.effect(
  TransferClientService,
  Effect.sync(() => {
    const activeSessions = new Map<
      string,
      { readonly peer: PeerDevice; canceled: boolean }
    >();
    const listeners = new Set<
      (progress: OutboundTransferProgress | null) => void
    >();

    const emitProgress = (progress: OutboundTransferProgress | null) => {
      for (const listener of listeners) {
        listener(progress);
      }
      for (const globalListener of globalSendProgressListeners) {
        globalListener(progress);
      }
    };

    const sendFilesToPeer = (
      input: SendFilesInput,
    ): Effect.Effect<SendTransferResult, TransferClientError> =>
      Effect.tryPromise({
        try: async (): Promise<SendTransferResult> => {
          if (input.items.length === 0) {
            throw new TransferAbortedError({
              sessionId: "none",
              reason: "empty-queue",
              message: "Add at least one file, folder, or text snippet before sending.",
            });
          }

          const filesRecord: Record<string, TransferFileMetadata> = {};
          let totalBytes = 0;
          for (const item of input.items) {
            const byteSize =
              item.textPayload !== undefined
                ? utf8ByteLength(item.textPayload)
                : Math.max(0, item.size);
            totalBytes += byteSize;
            filesRecord[item.id] = {
              id: item.id,
              fileName: item.name,
              size: byteSize,
              fileType: item.mimeType || "application/octet-stream",
              ...(item.relativePath !== undefined
                ? { relativePath: item.relativePath }
                : {}),
              ...(item.textPayload !== undefined
                ? { textPayload: item.textPayload }
                : {}),
            };
          }

          const prepareReq: PrepareUploadRequest = {
            info: input.senderInfo,
            ...(input.pin !== undefined && input.pin.length > 0
              ? { pin: input.pin }
              : {}),
            files: filesRecord,
          };

          const prepRes = await sendPeerJson(
            input.peer,
            `${USHARE_API_PREFIX}/prepare-upload`,
            prepareReq,
          );

          const bodyRecord =
            prepRes.body !== null && typeof prepRes.body === "object"
              ? (prepRes.body as Record<string, unknown>)
              : {};

          if (prepRes.status === 401) {
            throw new PinInvalidError({
              message:
                typeof bodyRecord["message"] === "string"
                  ? bodyRecord["message"]
                  : "Peer rejected the transfer PIN.",
              ...(typeof bodyRecord["remainingAttempts"] === "number"
                ? { remainingAttempts: bodyRecord["remainingAttempts"] }
                : {}),
            });
          }
          if (prepRes.status === 429) {
            throw new PinRateLimitedError({
              peerIp: input.peer.ip,
              retryAfterSeconds:
                typeof bodyRecord["retryAfterSeconds"] === "number"
                  ? bodyRecord["retryAfterSeconds"]
                  : 60,
              lockedUntil:
                typeof bodyRecord["lockedUntil"] === "number"
                  ? bodyRecord["lockedUntil"]
                  : Date.now() + 60_000,
              message:
                typeof bodyRecord["message"] === "string"
                  ? bodyRecord["message"]
                  : "Too many invalid PIN attempts. Wait 60s before retrying.",
            });
          }
          if (prepRes.status === 507) {
            throw new InsufficientStorageError({
              requiredBytes: Math.ceil(totalBytes * 1.1),
              availableBytes: 0,
              message:
                typeof bodyRecord["message"] === "string"
                  ? bodyRecord["message"]
                  : "Peer does not have enough free disk space.",
            });
          }
          if (prepRes.status === 403 || prepRes.status < 200 || prepRes.status >= 300) {
            throw new TransferAbortedError({
              sessionId:
                typeof bodyRecord["sessionId"] === "string"
                  ? bodyRecord["sessionId"]
                  : "unknown",
              reason: "peer-declined",
              message: `${input.peer.alias} declined the incoming transfer request.`,
            });
          }

          const decodedPrep = Schema.decodeUnknownResult(
            PrepareUploadResponseSchema,
          )(prepRes.body);
          if (Result.isFailure(decodedPrep) || !decodedPrep.success.accepted) {
            throw new TransferAbortedError({
              sessionId: "unknown",
              reason: "invalid-prepare-response",
              message: "Peer returned an invalid transfer handshake response.",
            });
          }

          const sessionId = decodedPrep.success.sessionId;
          const fileTokens = decodedPrep.success.files;
          const sessionState = { peer: input.peer, canceled: false };
          activeSessions.set(sessionId, sessionState);

          let bytesSent = 0;
          let completedFiles = 0;
          const chunkSizeBytes = Math.max(
            4096,
            input.chunkSizeBytes ?? USHARE_CHUNK_SIZE_BYTES,
          );

          try {
            for (const item of input.items) {
              const token = fileTokens[item.id];
              if (!token) continue;

              emitProgress({
                sessionId,
                peerAlias: input.peer.alias,
                peerIp: input.peer.ip,
                currentFileName: item.name,
                bytesSent,
                totalBytes,
                completedFiles,
                totalFiles: input.items.length,
              });

              await streamUploadBodyToPeer({
                peer: input.peer,
                sessionId,
                fileId: item.id,
                token,
                item,
                chunkSizeBytes,
                isCanceled: () => sessionState.canceled,
                onChunkSent: (delta) => {
                  bytesSent += delta;
                  emitProgress({
                    sessionId,
                    peerAlias: input.peer.alias,
                    peerIp: input.peer.ip,
                    currentFileName: item.name,
                    bytesSent,
                    totalBytes,
                    completedFiles,
                    totalFiles: input.items.length,
                  });
                },
              });

              completedFiles += 1;
            }
          } finally {
            activeSessions.delete(sessionId);
            emitProgress(null);
          }

          return {
            sessionId,
            filesTransferred: completedFiles,
            bytesTransferred: bytesSent,
          };
        },
        catch: (error): TransferClientError => {
          if (
            error instanceof CertificateMismatchError ||
            error instanceof PinInvalidError ||
            error instanceof PinRateLimitedError ||
            error instanceof InsufficientStorageError ||
            error instanceof TransferAbortedError
          ) {
            return error;
          }
          return new TransferAbortedError({
            sessionId: "client",
            reason: "outbound-transfer-failed",
            message: formatCauseMessage(
              error,
              `Transfer failed: ${String(error)}`,
            ),
          });
        },
      });

    const sendTextToPeer = (input: {
      readonly peer: PeerDevice;
      readonly senderInfo: SenderPeerInfo;
      readonly text: string;
      readonly pin?: string | undefined;
    }): Effect.Effect<SendTransferResult, TransferClientError> => {
      const byteSize = utf8ByteLength(input.text);
      const id = `txt-${Date.now().toString(36)}`;
      return sendFilesToPeer({
        peer: input.peer,
        senderInfo: input.senderInfo,
        pin: input.pin,
        items: [
          {
            id,
            uri: "",
            name: "ushare-clipboard.txt",
            size: byteSize,
            mimeType: "text/plain",
            textPayload: input.text,
          },
        ],
      });
    };

    const cancelOutboundTransfer = (
      sessionId: string,
      reason?: string,
    ): Effect.Effect<CancelTransferResponse | null, never> =>
      Effect.promise(async () => {
        const entry = activeSessions.get(sessionId);
        if (entry === undefined) {
          return null;
        }
        entry.canceled = true;
        try {
          const res = await sendPeerJson(
            entry.peer,
            `${USHARE_API_PREFIX}/cancel`,
            {
              sessionId,
              reason: reason ?? "canceled-by-sender",
            },
          );
          if (res.body !== null && typeof res.body === "object") {
            return res.body as CancelTransferResponse;
          }
        } catch {
          // Ignore network cancel errors on abort.
        }
        return null;
      });

    const sendProgressStream: Stream.Stream<OutboundTransferProgress | null> =
      Stream.callback<OutboundTransferProgress | null>((queue) =>
        Effect.sync(() => {
          const listener = (progress: OutboundTransferProgress | null) => {
            Queue.offerUnsafe(queue, progress);
          };
          listeners.add(listener);
          return Effect.sync(() => {
            listeners.delete(listener);
          });
        }),
      );

    return {
      sendFilesToPeer,
      sendTextToPeer,
      cancelOutboundTransfer,
      sendProgressStream,
    };
  }),
);
