import { Context, Data, Effect, Layer } from "effect";
import * as DocumentPicker from "expo-document-picker";
import { File } from "expo-file-system";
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

function resolveFileSize(uri: string, reportedSize?: number | null): number {
  if (typeof reportedSize === "number" && reportedSize >= 0) {
    return reportedSize;
  }
  try {
    const file = new File(uri);
    return file.exists ? file.size : 0;
  } catch {
    return 0;
  }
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

        return result.assets.map((asset) => ({
          uri: asset.uri,
          name:
            asset.name ||
            extractFileNameFromUri(asset.uri, "document"),
          size: resolveFileSize(asset.uri, asset.size),
          mimeType: asset.mimeType ?? null,
        }));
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

        return result.assets.map((asset, index) => ({
          uri: asset.uri,
          name:
            asset.fileName ??
            extractFileNameFromUri(asset.uri, `image-${index + 1}.jpg`),
          size: resolveFileSize(asset.uri, asset.fileSize),
          mimeType: asset.mimeType ?? null,
          width: asset.width,
          height: asset.height,
        }));
      }),
  },
);
