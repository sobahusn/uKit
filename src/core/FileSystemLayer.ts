import { Context, Data, Effect, Layer } from "effect";
import { Directory, File, Paths } from "expo-file-system";
import * as Sharing from "expo-sharing";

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
  readonly saveToDocuments: (
    sourceUri: string,
    fileName: string,
  ) => Effect.Effect<SavedFileResult, FileSystemError>;
  readonly getFileSize: (uri: string) => Effect.Effect<number, FileSystemError>;
  readonly deleteFile: (uri: string) => Effect.Effect<void, FileSystemError>;
  readonly getCacheSize: Effect.Effect<number, FileSystemError>;
  readonly clearCache: Effect.Effect<CacheCleanupResult, FileSystemError>;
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

function sanitizeFileName(fileName: string): string {
  const trimmed = fileName.trim();
  const base = trimmed.length > 0 ? trimmed : "output";
  return base.replace(/[^a-zA-Z0-9._-]/g, "_");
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
        message: `Failed to ensure directory ${directory.uri}`,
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
        try: async () => {
          const file = new File(uri);
          return await file.bytes();
        },
        catch: (cause) =>
          new FileSystemError({
            operation: "readBytes",
            uri,
            message: `Failed to read bytes from ${uri}`,
            cause,
          }),
      }),

    readText: (uri) =>
      Effect.tryPromise({
        try: async () => {
          const file = new File(uri);
          return await file.text();
        },
        catch: (cause) =>
          new FileSystemError({
            operation: "readText",
            uri,
            message: `Failed to read text from ${uri}`,
            cause,
          }),
      }),

    readBase64: (uri) =>
      Effect.tryPromise({
        try: async () => {
          const file = new File(uri);
          return await file.base64();
        },
        catch: (cause) =>
          new FileSystemError({
            operation: "readBase64",
            uri,
            message: `Failed to read base64 from ${uri}`,
            cause,
          }),
      }),

    writeBytes: (uri, bytes) =>
      Effect.tryPromise({
        try: async () => {
          const file = new File(uri);
          if (!file.exists) {
            file.create({ intermediates: true, overwrite: true });
          }
          await file.write(bytes);
          return file.uri;
        },
        catch: (cause) =>
          new FileSystemError({
            operation: "writeBytes",
            uri,
            message: `Failed to write bytes to ${uri}`,
            cause,
          }),
      }),

    writeText: (uri, content) =>
      Effect.tryPromise({
        try: async () => {
          const file = new File(uri);
          if (!file.exists) {
            file.create({ intermediates: true, overwrite: true });
          }
          await file.write(content);
          return file.uri;
        },
        catch: (cause) =>
          new FileSystemError({
            operation: "writeText",
            uri,
            message: `Failed to write text to ${uri}`,
            cause,
          }),
      }),

    copyFile: (sourceUri, targetUri) =>
      Effect.tryPromise({
        try: async () => {
          const source = new File(sourceUri);
          const target = new File(targetUri);
          await source.copy(target, { overwrite: true });
          return target.uri;
        },
        catch: (cause) =>
          new FileSystemError({
            operation: "copyFile",
            uri: sourceUri,
            message: `Failed to copy ${sourceUri} to ${targetUri}`,
            cause,
          }),
      }),

    saveToDocuments: (sourceUri, fileName) =>
      Effect.gen(function* () {
        const exportDir = yield* ensureDirectoryExists(
          getExportDirectory(),
          "saveToDocuments",
        );
        const target = new File(exportDir, sanitizeFileName(fileName));
        return yield* Effect.tryPromise({
          try: async () => {
            const source = new File(sourceUri);
            await source.copy(target, { overwrite: true });
            return {
              uri: target.uri,
              size: target.size,
            };
          },
          catch: (cause) =>
            new FileSystemError({
              operation: "saveToDocuments",
              uri: sourceUri,
              message: `Failed to save ${fileName} to documents`,
              cause,
            }),
        });
      }),

    getFileSize: (uri) =>
      Effect.try({
        try: () => {
          const file = new File(uri);
          return file.exists ? file.size : 0;
        },
        catch: (cause) =>
          new FileSystemError({
            operation: "getFileSize",
            uri,
            message: `Failed to inspect file size for ${uri}`,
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
      try: () => {
        const workDir = getWorkDirectory();
        if (!workDir.exists) {
          workDir.create({ intermediates: true, idempotent: true });
          return { deletedFiles: 0, freedBytes: 0 };
        }
        const freedBytes = computeDirectoryBytes(workDir);
        const deletedFiles = countDirectoryFiles(workDir);
        workDir.delete();
        workDir.create({ intermediates: true, idempotent: true });
        return { deletedFiles, freedBytes };
      },
      catch: (cause) =>
        new FileSystemError({
          operation: "clearCache",
          message: "Failed to clear uKit temporary cache",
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
