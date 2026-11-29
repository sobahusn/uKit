import { Context, Data, Effect, Layer } from "effect";
import * as DocumentPicker from "expo-document-picker";
import { Directory, File, Paths } from "expo-file-system";
import * as FileSystemLegacy from "expo-file-system/legacy";
import * as ImagePicker from "expo-image-picker";

export class PickerCanceledError extends Data.TaggedError(
  "PickerCanceledError",
)<{
  readonly source: "document" | "image";
  readonly message: string;
}> {}

export class PickerFailedError extends Data.TaggedError("PickerFailedError")<{
  readonly source: "document" | "image";
  readonly message: string;
  readonly cause?: unknown;
}> {}

export interface PickedFile {
  readonly uri: string;
  readonly name: string;
  readonly size: number;
  readonly mimeType: string | null;
  readonly width?: number | undefined;
  readonly height?: number | undefined;
}

export interface PickDocumentsOptions {
  readonly mimeTypes?: readonly string[] | undefined;
  readonly multiple?: boolean | undefined;
}

export interface PickImagesOptions {
  readonly multiple?: boolean | undefined;
  readonly quality?: number | undefined;
}

export interface PickerServiceShape {
  readonly pickDocuments: (
    options?: PickDocumentsOptions | undefined,
  ) => Effect.Effect<
    readonly PickedFile[],
    PickerCanceledError | PickerFailedError
  >;
  readonly pickImages: (
    options?: PickImagesOptions | undefined,
  ) => Effect.Effect<
    readonly PickedFile[],
    PickerCanceledError | PickerFailedError
  >;
  readonly pickCameraPhoto: (
    options?: PickImagesOptions | undefined,
  ) => Effect.Effect<
    readonly PickedFile[],
    PickerCanceledError | PickerFailedError
  >;
}

export class PickerService extends Context.Service<
  PickerService,
  PickerServiceShape
>()("@ukit/core/PickerService") {}

function extractFileNameFromUri(uri: string, fallback: string): string {
  const cleaned = uri.split("?")[0]?.split("#")[0] ?? "";
  const segment = cleaned.split("/").pop();
  return segment && segment.length > 0 ? segment : fallback;
}

function sanitizePickedFileName(fileName: string): string {
  const trimmed = fileName.trim();
  const base = trimmed.length > 0 ? trimmed : "document";
  return base.replace(/[^a-zA-Z0-9._-]/g, "_");
}

function buildPickedUriCandidates(rawUri: string): readonly string[] {
  const list: string[] = [rawUri];
  try {
    const decoded = decodeURI(rawUri);
    if (decoded !== rawUri) {
      list.push(decoded);
    }
  } catch {
    // ignore malformed encoding
  }
  return list;
}

/**
 * Copies picked assets into uKit's managed cache directory with a clean
 * ASCII filename while temporary picker/provider permissions are active.
 * Falls back gracefully to the original URI when copying is unsupported.
 */
async function stabilizePickedUri(
  sourceUri: string,
  fileName: string,
  index: number,
): Promise<string> {
  try {
    const workDir = new Directory(Paths.cache, "ukit");
    if (!workDir.exists) {
      workDir.create({ intermediates: true, idempotent: true });
    }
    const targetName = `picked-${Date.now()}-${index}-${sanitizePickedFileName(fileName)}`;
    const targetFile = new File(workDir, targetName);

    for (const candidate of buildPickedUriCandidates(sourceUri)) {
      try {
        await FileSystemLegacy.copyAsync({
          from: candidate,
          to: targetFile.uri,
        });
        return targetFile.uri;
      } catch {
        // try File.copy next
      }

      try {
        await new File(candidate).copy(targetFile, { overwrite: true });
        return targetFile.uri;
      } catch {
        // try next candidate
      }
    }
  } catch {
    // Keep original URI if cache stabilization fails (e.g. web/test)
  }

  return sourceUri;
}

async function resolveFileSize(
  uri: string,
  reportedSize?: number | null,
): Promise<number> {
  if (typeof reportedSize === "number" && reportedSize > 0) {
    return reportedSize;
  }
  try {
    const file = new File(uri);
    if (file.exists && file.size > 0) {
      return file.size;
    }
  } catch {
    // ignore
  }
  try {
    const info = await FileSystemLegacy.getInfoAsync(uri);
    if (info.exists && "size" in info && typeof info.size === "number") {
      return info.size;
    }
  } catch {
    // ignore
  }
  return typeof reportedSize === "number" && reportedSize >= 0 ? reportedSize : 0;
}

export const PickerLive: Layer.Layer<PickerService> = Layer.succeed(
  PickerService,
  {
    pickDocuments: (options) =>
      Effect.gen(function* () {
        const result = yield* Effect.tryPromise({
          try: () =>
            DocumentPicker.getDocumentAsync({
              type: options?.mimeTypes ? [...options.mimeTypes] : "*/*",
              multiple: options?.multiple ?? true,
              copyToCacheDirectory: true,
            }),
          catch: (cause) =>
            new PickerFailedError({
              source: "document",
              message: "Failed to open document picker",
              cause,
            }),
        });

        if (result.canceled) {
          return yield* new PickerCanceledError({
            source: "document",
            message: "Document selection canceled",
          });
        }

        return yield* Effect.tryPromise({
          try: () =>
            Promise.all(
              result.assets.map(async (asset, index) => {
                const name =
                  asset.name || extractFileNameFromUri(asset.uri, "document");
                const stabilizedUri = await stabilizePickedUri(
                  asset.uri,
                  name,
                  index,
                );
                const size = await resolveFileSize(stabilizedUri, asset.size);
                return {
                  uri: stabilizedUri,
                  name,
                  size,
                  mimeType: asset.mimeType ?? null,
                };
              }),
            ),
          catch: (cause) =>
            new PickerFailedError({
              source: "document",
              message: "Failed to prepare selected document",
              cause,
            }),
        });
      }),

    pickImages: (options) =>
      Effect.gen(function* () {
        const permission = yield* Effect.tryPromise({
          try: () => ImagePicker.requestMediaLibraryPermissionsAsync(),
          catch: (cause) =>
            new PickerFailedError({
              source: "image",
              message: "Failed to request photo library permission",
              cause,
            }),
        });

        if (!permission.granted) {
          return yield* new PickerFailedError({
            source: "image",
            message: "Photo library permission was denied",
          });
        }

        const result = yield* Effect.tryPromise({
          try: () =>
            ImagePicker.launchImageLibraryAsync({
              mediaTypes: ["images"],
              allowsMultipleSelection: options?.multiple ?? true,
              quality: options?.quality ?? 1,
            }),
          catch: (cause) =>
            new PickerFailedError({
              source: "image",
              message: "Failed to open image library picker",
              cause,
            }),
        });

        if (result.canceled) {
          return yield* new PickerCanceledError({
            source: "image",
            message: "Image selection canceled",
          });
        }

        return yield* Effect.tryPromise({
          try: () =>
            Promise.all(
              result.assets.map(async (asset, index) => {
                const name =
                  asset.fileName ??
                  extractFileNameFromUri(asset.uri, `image-${index + 1}.jpg`);
                const stabilizedUri = await stabilizePickedUri(
                  asset.uri,
                  name,
                  index,
                );
                const size = await resolveFileSize(
                  stabilizedUri,
                  asset.fileSize,
                );
                return {
                  uri: stabilizedUri,
                  name,
                  size,
                  mimeType: asset.mimeType ?? null,
                  width: asset.width,
                  height: asset.height,
                };
              }),
            ),
          catch: (cause) =>
            new PickerFailedError({
              source: "image",
              message: "Failed to prepare selected image",
              cause,
            }),
        });
      }),

    pickCameraPhoto: (options) =>
      Effect.gen(function* () {
        const permission = yield* Effect.tryPromise({
          try: () => ImagePicker.requestCameraPermissionsAsync(),
          catch: (cause) =>
            new PickerFailedError({
              source: "image",
              message: "Failed to request camera permission",
              cause,
            }),
        });

        if (!permission.granted) {
          return yield* new PickerFailedError({
            source: "image",
            message: "Camera permission was denied",
          });
        }

        const result = yield* Effect.tryPromise({
          try: () =>
            ImagePicker.launchCameraAsync({
              mediaTypes: ["images"],
              quality: options?.quality ?? 1,
            }),
          catch: (cause) =>
            new PickerFailedError({
              source: "image",
              message: "Failed to open camera",
              cause,
            }),
        });

        if (result.canceled) {
          return yield* new PickerCanceledError({
            source: "image",
            message: "Camera capture canceled",
          });
        }

        return yield* Effect.tryPromise({
          try: () =>
            Promise.all(
              result.assets.map(async (asset, index) => {
                const name =
                  asset.fileName ??
                  extractFileNameFromUri(asset.uri, `scan-${index + 1}.jpg`);
                const stabilizedUri = await stabilizePickedUri(
                  asset.uri,
                  name,
                  index,
                );
                const size = await resolveFileSize(
                  stabilizedUri,
                  asset.fileSize,
                );
                return {
                  uri: stabilizedUri,
                  name,
                  size,
                  mimeType: asset.mimeType ?? "image/jpeg",
                  width: asset.width,
                  height: asset.height,
                };
              }),
            ),
          catch: (cause) =>
            new PickerFailedError({
              source: "image",
              message: "Failed to prepare captured photo",
              cause,
            }),
        });
      }),
  },
);
