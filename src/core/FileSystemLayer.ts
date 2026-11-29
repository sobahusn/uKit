import { Context, Data, Effect, Layer } from "effect";
import { Directory, File, Paths } from "expo-file-system";
import * as FileSystemLegacy from "expo-file-system/legacy";
import * as Sharing from "expo-sharing";
import { Platform } from "react-native";
import { detectFileType } from "../utils/mimeDetector";

export class FileSystemError extends Data.TaggedError("FileSystemError")<{
  readonly operation: string;
  readonly uri?: string | undefined;
  readonly message: string;
  readonly cause?: unknown;
}> {}

export class SharingError extends Data.TaggedError("SharingError")<{
  readonly uri: string;
  readonly message: string;
  readonly cause?: unknown;
}> {}

export interface ShareOptions {
  readonly mimeType?: string | undefined;
  readonly dialogTitle?: string | undefined;
  readonly UTI?: string | undefined;
}

export interface SavedFileResult {
  readonly uri: string;
  readonly size: number;
  readonly fileName: string;
}

export interface PickedDirectoryResult {
  readonly uri: string;
  readonly label: string;
}

export interface CacheCleanupResult {
  readonly deletedFiles: number;
  readonly freedBytes: number;
}

export interface FileSystemServiceShape {
  readonly ensureWorkDir: Effect.Effect<string, FileSystemError>;
  readonly createTempFileUri: (
    fileName: string,
  ) => Effect.Effect<string, FileSystemError>;
  readonly readBytes: (
    uri: string,
  ) => Effect.Effect<Uint8Array, FileSystemError>;
  readonly readText: (uri: string) => Effect.Effect<string, FileSystemError>;
  readonly readBase64: (uri: string) => Effect.Effect<string, FileSystemError>;
  readonly writeBytes: (
    uri: string,
    bytes: Uint8Array,
  ) => Effect.Effect<string, FileSystemError>;
  readonly writeText: (
    uri: string,
    content: string,
  ) => Effect.Effect<string, FileSystemError>;
  readonly copyFile: (
    sourceUri: string,
    targetUri: string,
  ) => Effect.Effect<string, FileSystemError>;
  readonly pickDownloadDirectory: Effect.Effect<
    PickedDirectoryResult | null,
    FileSystemError
  >;
  readonly saveToDevice: (
    sourceUri: string,
    customFileName: string,
    targetDirUri?: string | null | undefined,
    mimeType?: string | undefined,
    lockedExtension?: string | undefined,
  ) => Effect.Effect<SavedFileResult, FileSystemError>;
  readonly saveToDocuments: (
    sourceUri: string,
    fileName: string,
  ) => Effect.Effect<SavedFileResult, FileSystemError>;
  readonly getFileSize: (uri: string) => Effect.Effect<number, FileSystemError>;
  readonly deleteFile: (uri: string) => Effect.Effect<void, FileSystemError>;
  readonly getCacheSize: Effect.Effect<number, FileSystemError>;
  readonly clearCache: Effect.Effect<CacheCleanupResult, FileSystemError>;
  readonly getExportsSize: Effect.Effect<number, FileSystemError>;
  readonly clearExports: Effect.Effect<CacheCleanupResult, FileSystemError>;
  readonly shareFile: (
    uri: string,
    options?: ShareOptions | undefined,
  ) => Effect.Effect<void, SharingError>;
}

export class FileSystemService extends Context.Service<
  FileSystemService,
  FileSystemServiceShape
>()("@ukit/core/FileSystemService") {}

const WORK_DIR_NAME = "ukit";
const EXPORT_DIR_NAME = "ukit-exports";

const BASE64_ALPHABET =
  "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

const BASE64_LOOKUP = (() => {
  const table = new Int16Array(256);
  table.fill(-1);
  for (let i = 0; i < BASE64_ALPHABET.length; i += 1) {
    table[BASE64_ALPHABET.charCodeAt(i)] = i;
  }
  return table;
})();

export function base64ToBytes(base64: string): Uint8Array {
  const cleaned = base64.replace(/[\r\n\s]/g, "");
  if (cleaned.length === 0) {
    return new Uint8Array(0);
  }
  let padding = 0;
  if (cleaned.endsWith("==")) {
    padding = 2;
  } else if (cleaned.endsWith("=")) {
    padding = 1;
  }
  const outputLength = Math.max(0, Math.floor((cleaned.length * 3) / 4) - padding);
  const out = new Uint8Array(outputLength);
  let outIndex = 0;

  for (let i = 0; i < cleaned.length; i += 4) {
    const c0 = BASE64_LOOKUP[cleaned.charCodeAt(i)] ?? -1;
    const c1 = BASE64_LOOKUP[cleaned.charCodeAt(i + 1)] ?? -1;
    const ch2 = cleaned[i + 2] ?? "=";
    const ch3 = cleaned[i + 3] ?? "=";
    const c2 = ch2 === "=" ? 0 : (BASE64_LOOKUP[ch2.charCodeAt(0)] ?? -1);
    const c3 = ch3 === "=" ? 0 : (BASE64_LOOKUP[ch3.charCodeAt(0)] ?? -1);

    if (c0 < 0 || c1 < 0 || c2 < 0 || c3 < 0) {
      throw new Error("Invalid base64 input");
    }

    const triple = (c0 << 18) | (c1 << 12) | (c2 << 6) | c3;
    if (outIndex < outputLength) out[outIndex++] = (triple >>> 16) & 0xff;
    if (ch2 !== "=" && outIndex < outputLength) {
      out[outIndex++] = (triple >>> 8) & 0xff;
    }
    if (ch3 !== "=" && outIndex < outputLength) {
      out[outIndex++] = triple & 0xff;
    }
  }

  return out;
}

export function bytesToBase64(bytes: Uint8Array): string {
  if (bytes.length === 0) {
    return "";
  }
  const parts: string[] = [];
  for (let i = 0; i < bytes.length; i += 3) {
    const b0 = bytes[i] ?? 0;
    const hasB1 = i + 1 < bytes.length;
    const hasB2 = i + 2 < bytes.length;
    const b1 = hasB1 ? (bytes[i + 1] ?? 0) : 0;
    const b2 = hasB2 ? (bytes[i + 2] ?? 0) : 0;

    const triple = (b0 << 16) | (b1 << 8) | b2;
    parts.push(
      BASE64_ALPHABET[(triple >>> 18) & 0x3f] ?? "",
      BASE64_ALPHABET[(triple >>> 12) & 0x3f] ?? "",
      hasB1 ? (BASE64_ALPHABET[(triple >>> 6) & 0x3f] ?? "") : "=",
      hasB2 ? (BASE64_ALPHABET[triple & 0x3f] ?? "") : "=",
    );
  }
  return parts.join("");
}

export function buildUriCandidates(rawUri: string): readonly string[] {
  const candidates: string[] = [];
  const pushUnique = (value: string) => {
    const trimmed = value.trim();
    if (trimmed.length > 0 && !candidates.includes(trimmed)) {
      candidates.push(trimmed);
    }
  };

  pushUnique(rawUri);
  if (rawUri.startsWith("/")) {
    pushUnique(`file://${rawUri}`);
  }
  try {
    const decoded = decodeURI(rawUri);
    pushUnique(decoded);
    if (decoded.startsWith("/")) {
      pushUnique(`file://${decoded}`);
    }
    pushUnique(encodeURI(decoded));
  } catch {
    // Ignore malformed URI percent-encoding sequences
  }

  return candidates;
}

function formatCauseMessage(cause: unknown): string {
  if (cause instanceof Error && cause.message.trim().length > 0) {
    return cause.message;
  }
  if (typeof cause === "string" && cause.trim().length > 0) {
    return cause;
  }
  return "Unknown I/O error";
}

async function readBytesResilient(uri: string): Promise<Uint8Array> {
  const candidates = buildUriCandidates(uri);
  let lastError: unknown;

  for (const candidate of candidates) {
    try {
      const file = new File(candidate);
      return await file.bytes();
    } catch (err) {
      lastError = err;
    }

    try {
      const b64 = await FileSystemLegacy.readAsStringAsync(candidate, {
        encoding: "base64",
      });
      return base64ToBytes(b64);
    } catch (err) {
      lastError = err;
    }

    try {
      const file = new File(candidate);
      const b64 = await file.base64();
      return base64ToBytes(b64);
    } catch (err) {
      lastError = err;
    }

    try {
      const response = await fetch(candidate);
      if (response.ok || response.status === 0) {
        const buffer = await response.arrayBuffer();
        if (buffer.byteLength > 0) {
          return new Uint8Array(buffer);
        }
      }
    } catch (err) {
      lastError = err;
    }
  }

  throw lastError instanceof Error
    ? lastError
    : new Error(formatCauseMessage(lastError));
}

async function readTextResilient(uri: string): Promise<string> {
  const candidates = buildUriCandidates(uri);
  let lastError: unknown;

  for (const candidate of candidates) {
    try {
      const file = new File(candidate);
      return await file.text();
    } catch (err) {
      lastError = err;
    }

    try {
      return await FileSystemLegacy.readAsStringAsync(candidate, {
        encoding: "utf8",
      });
    } catch (err) {
      lastError = err;
    }

    try {
      const response = await fetch(candidate);
      if (response.ok || response.status === 0) {
        return await response.text();
      }
    } catch (err) {
      lastError = err;
    }
  }

  throw lastError instanceof Error
    ? lastError
    : new Error(formatCauseMessage(lastError));
}

async function writeBytesResilient(
  uri: string,
  bytes: Uint8Array,
): Promise<string> {
  try {
    const file = new File(uri);
    if (!file.exists) {
      file.create({ intermediates: true, overwrite: true });
    }
    await file.write(bytes);
    return file.uri;
  } catch (primaryError) {
    try {
      await FileSystemLegacy.writeAsStringAsync(uri, bytesToBase64(bytes), {
        encoding: "base64",
      });
      return uri;
    } catch {
      throw primaryError;
    }
  }
}

async function copyFileResilient(
  sourceUri: string,
  targetUri: string,
): Promise<string> {
  const candidates = buildUriCandidates(sourceUri);
  let lastError: unknown;

  for (const candidate of candidates) {
    try {
      const source = new File(candidate);
      const target = new File(targetUri);
      await source.copy(target, { overwrite: true });
      return target.uri;
    } catch (err) {
      lastError = err;
    }

    try {
      await FileSystemLegacy.copyAsync({
        from: candidate,
        to: targetUri,
      });
      return targetUri;
    } catch (err) {
      lastError = err;
    }
  }

  try {
    const bytes = await readBytesResilient(sourceUri);
    return await writeBytesResilient(targetUri, bytes);
  } catch (err) {
    lastError = err;
  }

  throw lastError instanceof Error
    ? lastError
    : new Error(formatCauseMessage(lastError));
}

function sanitizeFileName(fileName: string): string {
  const trimmed = fileName.trim();
  const base = trimmed.length > 0 ? trimmed : "output";
  return base.replace(/[^a-zA-Z0-9._-]/g, "_");
}

function splitNameAndExtension(fileName: string): {
  readonly stem: string;
  readonly ext: string;
} {
  const dotIdx = fileName.lastIndexOf(".");
  if (dotIdx <= 0 || dotIdx === fileName.length - 1) {
    return { stem: fileName, ext: "" };
  }
  return {
    stem: fileName.slice(0, dotIdx),
    ext: fileName.slice(dotIdx + 1).toLowerCase(),
  };
}

const MIME_EXTENSION_MAP: Readonly<Record<string, string>> = {
  "application/pdf": "pdf",
  "image/jpeg": "jpg",
  "image/jpg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/svg+xml": "svg",
  "application/zip": "zip",
  "application/x-zip-compressed": "zip",
  "text/markdown": "md",
  "text/html": "html",
  "text/plain": "txt",
};

export function extensionFromMimeType(
  mimeType: string | null | undefined,
): string {
  if (!mimeType) {
    return "";
  }
  const normalized = mimeType.split(";")[0]?.trim().toLowerCase() ?? "";
  return MIME_EXTENSION_MAP[normalized] ?? "";
}

/**
 * Strips any user-typed trailing file extension so base-name inputs edit
 * only the filename stem while a locked extension suffix handles the type.
 */
export function stripOutputExtensionInput(rawInput: string): string {
  return rawInput
    .replace(
      /(?:\.(?:pdf|jpe?g|png|webp|zip|svg|md|txt|html?|heic|gif|docx?|csv|json))+$/i,
      "",
    )
    .replace(/\.[a-zA-Z][a-zA-Z0-9]{0,6}$/, "");
}

function normalizeLockedExtension(ext: string | null | undefined): string {
  if (!ext) {
    return "";
  }
  return ext.replace(/^\.+/, "").trim().toLowerCase();
}

/**
 * Normalizes a user-supplied output filename while automatically enforcing
 * the locked output extension (or extension derived from the fallback name).
 */
export function resolveOutputFileName(
  customName: string,
  fallbackName: string,
  lockedExtension?: string | null | undefined,
): string {
  const safeFallback = sanitizeFileName(fallbackName);
  const { stem: fallbackStem, ext: fallbackExt } =
    splitNameAndExtension(safeFallback);
  const expectedExt =
    normalizeLockedExtension(lockedExtension) || fallbackExt;

  const normalizedFallback =
    expectedExt.length > 0
      ? `${fallbackStem.replace(/\.+$/, "") || "output"}.${expectedExt}`
      : safeFallback;

  const trimmedCustom = customName.trim().replace(/\.+$/, "");
  if (trimmedCustom.length === 0) {
    return normalizedFallback;
  }

  const sanitizedCustom = sanitizeFileName(trimmedCustom).replace(/\.+$/, "");
  if (sanitizedCustom.length === 0) {
    return normalizedFallback;
  }
  if (!expectedExt) {
    return sanitizedCustom;
  }

  const { stem, ext } = splitNameAndExtension(sanitizedCustom);
  if (ext === expectedExt) {
    return sanitizedCustom;
  }
  if (ext.length > 0 && /^[a-z][a-z0-9]{0,6}$/i.test(ext)) {
    const cleanStem = stem.replace(/\.+$/, "");
    return cleanStem.length > 0
      ? `${cleanStem}.${expectedExt}`
      : normalizedFallback;
  }
  return `${sanitizedCustom}.${expectedExt}`;
}

/**
 * Formats an Android SAF or local file URI into a concise display label.
 */
export function formatSaveDirectoryLabel(
  dirUri: string | null | undefined,
): string {
  if (!dirUri || dirUri.trim().length === 0) {
    return "Default Downloads";
  }
  let decoded = dirUri;
  try {
    decoded = decodeURIComponent(dirUri);
  } catch {
    // use raw URI
  }

  const treeMarker = "/tree/";
  const treeIdx = decoded.indexOf(treeMarker);
  if (treeIdx >= 0) {
    const rawTree = decoded.slice(treeIdx + treeMarker.length);
    const cleaned = rawTree.replace(/^primary:/i, "").replace(/\/+$/, "");
    if (cleaned.length > 0) {
      return cleaned;
    }
  }

  const stripped = decoded.replace(/\/+$/, "");
  const lastSegment = stripped.split("/").pop() ?? "";
  return lastSegment.length > 0 ? lastSegment : "Custom Folder";
}

function getWorkDirectory(): Directory {
  return new Directory(Paths.cache, WORK_DIR_NAME);
}

function getExportDirectory(): Directory {
  return new Directory(Paths.document, EXPORT_DIR_NAME);
}

function ensureDirectoryExists(
  directory: Directory,
  operation: string,
): Effect.Effect<Directory, FileSystemError> {
  return Effect.try({
    try: () => {
      if (!directory.exists) {
        directory.create({ intermediates: true, idempotent: true });
      }
      return directory;
    },
    catch: (cause) =>
      new FileSystemError({
        operation,
        uri: directory.uri,
        message: `Failed to ensure directory ${directory.uri}: ${formatCauseMessage(cause)}`,
        cause,
      }),
  });
}

function computeDirectoryBytes(directory: Directory): number {
  if (!directory.exists) {
    return 0;
  }
  let total = 0;
  for (const entry of directory.list()) {
    if (entry instanceof File) {
      total += entry.size;
    } else if (entry instanceof Directory) {
      total += computeDirectoryBytes(entry);
    }
  }
  return total;
}

function countDirectoryFiles(directory: Directory): number {
  if (!directory.exists) {
    return 0;
  }
  let count = 0;
  for (const entry of directory.list()) {
    if (entry instanceof File) {
      count += 1;
    } else if (entry instanceof Directory) {
      count += countDirectoryFiles(entry);
    }
  }
  return count;
}

function clearManagedDirectory(directory: Directory): CacheCleanupResult {
  if (!directory.exists) {
    directory.create({ intermediates: true, idempotent: true });
    return { deletedFiles: 0, freedBytes: 0 };
  }
  const freedBytes = computeDirectoryBytes(directory);
  const deletedFiles = countDirectoryFiles(directory);
  directory.delete();
  directory.create({ intermediates: true, idempotent: true });
  return { deletedFiles, freedBytes };
}

export const FileSystemLive: Layer.Layer<FileSystemService> = Layer.succeed(
  FileSystemService,
  {
    ensureWorkDir: Effect.map(
      ensureDirectoryExists(getWorkDirectory(), "ensureWorkDir"),
      (dir) => dir.uri,
    ),

    createTempFileUri: (fileName) =>
      Effect.map(
        ensureDirectoryExists(getWorkDirectory(), "createTempFileUri"),
        (dir) => {
          const safeName = sanitizeFileName(fileName);
          const uniqueName = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}-${safeName}`;
          return new File(dir, uniqueName).uri;
        },
      ),

    readBytes: (uri) =>
      Effect.tryPromise({
        try: () => readBytesResilient(uri),
        catch: (cause) =>
          new FileSystemError({
            operation: "readBytes",
            uri,
            message: `Failed to read bytes from ${uri}: ${formatCauseMessage(cause)}`,
            cause,
          }),
      }),

    readText: (uri) =>
      Effect.tryPromise({
        try: () => readTextResilient(uri),
        catch: (cause) =>
          new FileSystemError({
            operation: "readText",
            uri,
            message: `Failed to read text from ${uri}: ${formatCauseMessage(cause)}`,
            cause,
          }),
      }),

    readBase64: (uri) =>
      Effect.tryPromise({
        try: async () => {
          const candidates = buildUriCandidates(uri);
          for (const candidate of candidates) {
            try {
              return await new File(candidate).base64();
            } catch {
              try {
                return await FileSystemLegacy.readAsStringAsync(candidate, {
                  encoding: "base64",
                });
              } catch {
                // continue to next candidate
              }
            }
          }
          const bytes = await readBytesResilient(uri);
          return bytesToBase64(bytes);
        },
        catch: (cause) =>
          new FileSystemError({
            operation: "readBase64",
            uri,
            message: `Failed to read base64 from ${uri}: ${formatCauseMessage(cause)}`,
            cause,
          }),
      }),

    writeBytes: (uri, bytes) =>
      Effect.tryPromise({
        try: () => writeBytesResilient(uri, bytes),
        catch: (cause) =>
          new FileSystemError({
            operation: "writeBytes",
            uri,
            message: `Failed to write bytes to ${uri}: ${formatCauseMessage(cause)}`,
            cause,
          }),
      }),

    writeText: (uri, content) =>
      Effect.tryPromise({
        try: async () => {
          try {
            const file = new File(uri);
            if (!file.exists) {
              file.create({ intermediates: true, overwrite: true });
            }
            await file.write(content);
            return file.uri;
          } catch (primaryError) {
            try {
              await FileSystemLegacy.writeAsStringAsync(uri, content, {
                encoding: "utf8",
              });
              return uri;
            } catch {
              throw primaryError;
            }
          }
        },
        catch: (cause) =>
          new FileSystemError({
            operation: "writeText",
            uri,
            message: `Failed to write text to ${uri}: ${formatCauseMessage(cause)}`,
            cause,
          }),
      }),

    copyFile: (sourceUri, targetUri) =>
      Effect.tryPromise({
        try: () => copyFileResilient(sourceUri, targetUri),
        catch: (cause) =>
          new FileSystemError({
            operation: "copyFile",
            uri: sourceUri,
            message: `Failed to copy ${sourceUri} to ${targetUri}: ${formatCauseMessage(cause)}`,
            cause,
          }),
      }),

    pickDownloadDirectory: Effect.tryPromise({
      try: async (): Promise<PickedDirectoryResult | null> => {
        if (Platform.OS === "android") {
          const permission =
            await FileSystemLegacy.StorageAccessFramework.requestDirectoryPermissionsAsync();
          if (!permission.granted) {
            return null;
          }
          return {
            uri: permission.directoryUri,
            label: formatSaveDirectoryLabel(permission.directoryUri),
          };
        }

        // iOS / non-Android: try Directory.pickDirectoryAsync, fall back to app documents export dir
        try {
          const picked = await Directory.pickDirectoryAsync();
          if (picked && picked.uri) {
            return {
              uri: picked.uri,
              label: formatSaveDirectoryLabel(picked.uri),
            };
          }
          return null;
        } catch {
          const fallbackDir = getExportDirectory();
          if (!fallbackDir.exists) {
            fallbackDir.create({ intermediates: true, idempotent: true });
          }
          return {
            uri: fallbackDir.uri,
            label: "Local Documents",
          };
        }
      },
      catch: (cause) =>
        new FileSystemError({
          operation: "pickDownloadDirectory",
          message: `Failed to select save folder: ${formatCauseMessage(cause)}`,
          cause,
        }),
    }),

    saveToDevice: (
      sourceUri,
      customFileName,
      targetDirUri,
      mimeType,
      lockedExtension,
    ) =>
      Effect.gen(function* () {
        const sourceSegment = sanitizeFileName(
          sourceUri.split("/").pop()?.split("?")[0] ?? "",
        );
        const sourceExt = splitNameAndExtension(sourceSegment).ext;
        const customExt = splitNameAndExtension(
          sanitizeFileName(customFileName),
        ).ext;
        const enforcedExt =
          normalizeLockedExtension(lockedExtension) ||
          extensionFromMimeType(mimeType) ||
          sourceExt ||
          customExt;
        const fallbackForSave = enforcedExt
          ? `ukit-output.${enforcedExt}`
          : customFileName;
        const resolvedName = resolveOutputFileName(
          customFileName,
          fallbackForSave,
          enforcedExt || undefined,
        );

        // Android Storage Access Framework directory URI
        if (targetDirUri && targetDirUri.startsWith("content://")) {
          return yield* Effect.tryPromise({
            try: async (): Promise<SavedFileResult> => {
              const bytes = await readBytesResilient(sourceUri);
              const { stem } = splitNameAndExtension(resolvedName);
              const resolvedMime =
                mimeType ??
                detectFileType({ name: resolvedName }).mimeType;
              const safFileUri =
                await FileSystemLegacy.StorageAccessFramework.createFileAsync(
                  targetDirUri,
                  stem || "ukit-output",
                  resolvedMime,
                );
              await FileSystemLegacy.writeAsStringAsync(
                safFileUri,
                bytesToBase64(bytes),
                { encoding: "base64" },
              );
              return {
                uri: safFileUri,
                size: bytes.byteLength,
                fileName: resolvedName,
              };
            },
            catch: (cause) =>
              new FileSystemError({
                operation: "saveToDevice",
                uri: targetDirUri,
                message: `Failed to save ${resolvedName} to selected folder: ${formatCauseMessage(cause)}`,
                cause,
              }),
          });
        }

        // Custom file:// directory URI or default app Documents/ukit-exports
        const exportDir = targetDirUri
          ? new Directory(targetDirUri)
          : yield* ensureDirectoryExists(
              getExportDirectory(),
              "saveToDevice",
            );
        const target = new File(exportDir, resolvedName);
        return yield* Effect.tryPromise({
          try: async (): Promise<SavedFileResult> => {
            const copiedUri = await copyFileResilient(sourceUri, target.uri);
            const finalFile = new File(copiedUri);
            let size = 0;
            try {
              size = finalFile.exists ? finalFile.size : 0;
            } catch {
              const info = await FileSystemLegacy.getInfoAsync(copiedUri).catch(
                () => null,
              );
              if (
                info &&
                info.exists &&
                "size" in info &&
                typeof info.size === "number"
              ) {
                size = info.size;
              }
            }
            return {
              uri: copiedUri,
              size,
              fileName: resolvedName,
            };
          },
          catch: (cause) =>
            new FileSystemError({
              operation: "saveToDevice",
              uri: sourceUri,
              message: `Failed to save ${resolvedName} to device: ${formatCauseMessage(cause)}`,
              cause,
            }),
        });
      }),

    saveToDocuments: (sourceUri, fileName) =>
      Effect.gen(function* () {
        const exportDir = yield* ensureDirectoryExists(
          getExportDirectory(),
          "saveToDocuments",
        );
        const resolvedName = sanitizeFileName(fileName);
        const target = new File(exportDir, resolvedName);
        return yield* Effect.tryPromise({
          try: async () => {
            const copiedUri = await copyFileResilient(sourceUri, target.uri);
            const finalFile = new File(copiedUri);
            let size = 0;
            try {
              size = finalFile.exists ? finalFile.size : 0;
            } catch {
              const info = await FileSystemLegacy.getInfoAsync(copiedUri).catch(
                () => null,
              );
              if (info && info.exists && "size" in info && typeof info.size === "number") {
                size = info.size;
              }
            }
            return {
              uri: copiedUri,
              size,
              fileName: resolvedName,
            };
          },
          catch: (cause) =>
            new FileSystemError({
              operation: "saveToDocuments",
              uri: sourceUri,
              message: `Failed to save ${fileName} to documents: ${formatCauseMessage(cause)}`,
              cause,
            }),
        });
      }),

    getFileSize: (uri) =>
      Effect.tryPromise({
        try: async () => {
          for (const candidate of buildUriCandidates(uri)) {
            try {
              const file = new File(candidate);
              if (file.exists) {
                return file.size;
              }
            } catch {
              // fallback to legacy info
            }
            try {
              const info = await FileSystemLegacy.getInfoAsync(candidate);
              if (info.exists && "size" in info && typeof info.size === "number") {
                return info.size;
              }
            } catch {
              // continue
            }
          }
          return 0;
        },
        catch: (cause) =>
          new FileSystemError({
            operation: "getFileSize",
            uri,
            message: `Failed to inspect file size for ${uri}: ${formatCauseMessage(cause)}`,
            cause,
          }),
      }),

    deleteFile: (uri) =>
      Effect.try({
        try: () => {
          const file = new File(uri);
          if (file.exists) {
            file.delete();
          }
        },
        catch: (cause) =>
          new FileSystemError({
            operation: "deleteFile",
            uri,
            message: `Failed to delete file ${uri}`,
            cause,
          }),
      }),

    getCacheSize: Effect.try({
      try: () => computeDirectoryBytes(getWorkDirectory()),
      catch: (cause) =>
        new FileSystemError({
          operation: "getCacheSize",
          message: "Failed to calculate uKit cache size",
          cause,
        }),
    }),

    clearCache: Effect.try({
      try: () => clearManagedDirectory(getWorkDirectory()),
      catch: (cause) =>
        new FileSystemError({
          operation: "clearCache",
          message: "Failed to clear uKit temporary cache",
          cause,
        }),
    }),

    getExportsSize: Effect.try({
      try: () => computeDirectoryBytes(getExportDirectory()),
      catch: (cause) =>
        new FileSystemError({
          operation: "getExportsSize",
          message: "Failed to calculate uKit exports directory size",
          cause,
        }),
    }),

    clearExports: Effect.try({
      try: () => clearManagedDirectory(getExportDirectory()),
      catch: (cause) =>
        new FileSystemError({
          operation: "clearExports",
          message: "Failed to clear uKit exports directory",
          cause,
        }),
    }),

    shareFile: (uri, options) =>
      Effect.tryPromise({
        try: async () => {
          const available = await Sharing.isAvailableAsync();
          if (!available) {
            throw new Error("Native sharing is not available on this device");
          }
          await Sharing.shareAsync(uri, {
            ...(options?.mimeType !== undefined
              ? { mimeType: options.mimeType }
              : {}),
            ...(options?.dialogTitle !== undefined
              ? { dialogTitle: options.dialogTitle }
              : {}),
            ...(options?.UTI !== undefined ? { UTI: options.UTI } : {}),
          });
        },
        catch: (cause) =>
          new SharingError({
            uri,
            message:
              cause instanceof Error
                ? cause.message
                : `Failed to share file ${uri}`,
            cause,
          }),
      }),
  },
);
