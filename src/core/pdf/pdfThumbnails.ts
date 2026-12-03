import { Effect, Queue, Stream } from "effect";
import { Atom, AtomRegistry } from "effect/reactivity";
import { Directory, File, Paths } from "expo-file-system";
import * as UkitPdfRenderer from "../../../modules/ukit-pdf-renderer";
import { FileSystemService } from "../FileSystemLayer";

export interface PdfThumbnailCacheEntry {
  readonly uri: string;
  readonly width: number;
  readonly height: number;
}

export interface PdfThumbnailPageUpdate {
  readonly pageNumber: number;
  readonly uri: string | null;
  readonly width: number;
  readonly height: number;
  readonly failed?: boolean | undefined;
  readonly error?: string | null | undefined;
}

export interface PdfThumbnailBatchEvent {
  readonly inspectionId: string;
  readonly updates: readonly PdfThumbnailPageUpdate[];
}

export const pdfThumbnailCacheAtom = Atom.make<
  ReadonlyMap<string, PdfThumbnailCacheEntry>
>(new Map());

export const pdfThumbnailRegistry = AtomRegistry.make();

const thumbnailUpdateListeners = new Set<
  (event: PdfThumbnailBatchEvent) => void
>();

export const pdfThumbnailUpdatesStream: Stream.Stream<PdfThumbnailBatchEvent> =
  Stream.callback<PdfThumbnailBatchEvent>((queue) =>
    Effect.sync(() => {
      const listener = (event: PdfThumbnailBatchEvent) => {
        Queue.offerUnsafe(queue, event);
      };
      thumbnailUpdateListeners.add(listener);
      return Effect.sync(() => {
        thumbnailUpdateListeners.delete(listener);
      });
    }),
  );

function publishThumbnailBatch(event: PdfThumbnailBatchEvent): void {
  for (const listener of thumbnailUpdateListeners) {
    listener(event);
  }
}

/**
 * Ensures any local filesystem path includes the `file://` scheme so
 * React Native `<Image source={{ uri }} />` renders reliably on Android.
 */
export function normalizeFileUri(uri: string): string {
  const trimmed = uri.trim();
  if (trimmed.startsWith("/")) {
    return `file://${trimmed}`;
  }
  return trimmed;
}

/**
 * Computes a deterministic short key for a PDF URI and optional byte size.
 */
export function computePdfFileKey(uri: string, byteLength?: number): string {
  const input = byteLength !== undefined ? `${uri}::${byteLength}` : uri;
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(36);
}

function cacheEntryKey(fileKey: string, pageIndex: number): string {
  return `${fileKey}:${pageIndex}`;
}

export function getCachedPdfThumbnail(
  fileKey: string,
  pageIndex: number,
): PdfThumbnailCacheEntry | undefined {
  return pdfThumbnailRegistry
    .get(pdfThumbnailCacheAtom)
    .get(cacheEntryKey(fileKey, pageIndex));
}

export function setCachedPdfThumbnail(
  fileKey: string,
  pageIndex: number,
  entry: PdfThumbnailCacheEntry,
): void {
  pdfThumbnailRegistry.update(pdfThumbnailCacheAtom, (prev) => {
    const next = new Map(prev);
    next.set(cacheEntryKey(fileKey, pageIndex), entry);
    return next;
  });
}

/**
 * Copies non-`file://` URIs (such as Android `content://` SAF/picker URIs)
 * into `FileSystem.cacheDirectory/ukit_temp/thumbs/` so `react-native-pdf-thumbnail`
 * always receives a readable local `file://` path.
 */
export function ensureLocalReadablePdfUri(
  sourceUri: string,
  fileKey: string,
  sourceBytes?: Uint8Array,
): Effect.Effect<string, Error, FileSystemService> {
  return Effect.gen(function* () {
    const normalized = normalizeFileUri(sourceUri);
    if (normalized.startsWith("file://")) {
      return normalized;
    }

    const fs = yield* FileSystemService;
    const bytes =
      sourceBytes !== undefined
        ? sourceBytes
        : yield* fs
            .readBytes(sourceUri)
            .pipe(Effect.mapError((e) => new Error(e.message)));

    const cachedFileUri = yield* Effect.try({
      try: () => {
        const thumbsDir = new Directory(Paths.cache, "ukit_temp", "thumbs");
        if (!thumbsDir.exists) {
          thumbsDir.create({ intermediates: true, idempotent: true });
        }
        const targetFile = new File(thumbsDir, `${fileKey}.pdf`);
        if (!targetFile.exists) {
          targetFile.create({ intermediates: true, overwrite: true });
          targetFile.write(bytes);
        }
        return normalizeFileUri(targetFile.uri);
      },
      catch: (cause) =>
        cause instanceof Error ? cause : new Error(String(cause)),
    }).pipe(
      Effect.catch(() =>
        Effect.gen(function* () {
          const tempUri = yield* fs
            .createTempFileUri(`${fileKey}.pdf`)
            .pipe(Effect.mapError((e) => new Error(e.message)));
          const written = yield* fs
            .writeBytes(tempUri, bytes)
            .pipe(Effect.mapError((e) => new Error(e.message)));
          return normalizeFileUri(written);
        }),
      ),
    );

    return cachedFileUri;
  });
}

/**
 * Renders a single 0-based PDF page thumbnail at `quality: 75` (default),
 * caching the normalized `file://` image URI in the Effect `Atom` store.
 */
export function renderSinglePdfThumbnail(
  localFileUri: string,
  fileKey: string,
  pageIndex: number,
  options?: {
    readonly quality?: number | undefined;
    readonly maxWidth?: number | undefined;
    readonly maxHeight?: number | undefined;
    readonly bypassCache?: boolean | undefined;
  },
): Effect.Effect<PdfThumbnailCacheEntry, Error> {
  return Effect.gen(function* () {
    if (!options?.bypassCache) {
      const cached = getCachedPdfThumbnail(fileKey, pageIndex);
      if (cached !== undefined) {
        return cached;
      }
    }

    const targetWidth = Math.max(64, Math.round(options?.maxWidth ?? 540));

    const raw = yield* Effect.tryPromise({
      try: () =>
        UkitPdfRenderer.renderPageAsync(
          normalizeFileUri(localFileUri),
          pageIndex,
          targetWidth,
        ),
      catch: (cause) => {
        const err = cause instanceof Error ? cause : new Error(String(cause));
        console.warn(`[UkitPdfRenderer] page ${pageIndex} failed:`, err.message);
        return err;
      },
    });

    const entry: PdfThumbnailCacheEntry = {
      uri: normalizeFileUri(raw.uri),
      width: raw.width,
      height: raw.height,
    };
    setCachedPdfThumbnail(fileKey, pageIndex, entry);
    return entry;
  });
}

/**
 * Lazily renders PDF page thumbnails in throttled batches (`concurrency: 3`)
 * and emits progressive updates to `pdfThumbnailUpdatesStream`.
 */
export function renderPdfThumbnailsProgressive(
  inspectionId: string,
  targets: readonly {
    readonly localFileUri: string;
    readonly fileKey: string;
    readonly pageCount: number;
    readonly pageOffset: number;
  }[],
  options?: {
    readonly quality?: number | undefined;
    readonly maxWidth?: number | undefined;
    readonly maxHeight?: number | undefined;
    readonly batchSize?: number | undefined;
    readonly concurrency?: number | undefined;
  },
): Effect.Effect<void, never> {
  return Effect.gen(function* () {
    const batchSize = Math.max(1, options?.batchSize ?? 6);
    const concurrency = Math.max(1, Math.min(4, options?.concurrency ?? 3));

    const pending: {
      readonly localFileUri: string;
      readonly fileKey: string;
      readonly pageIndex: number;
      readonly globalPageNumber: number;
    }[] = [];

    for (const target of targets) {
      for (let i = 0; i < target.pageCount; i += 1) {
        if (getCachedPdfThumbnail(target.fileKey, i) === undefined) {
          pending.push({
            localFileUri: target.localFileUri,
            fileKey: target.fileKey,
            pageIndex: i,
            globalPageNumber: target.pageOffset + i + 1,
          });
        }
      }
    }

    for (let start = 0; start < pending.length; start += batchSize) {
      const slice = pending.slice(start, start + batchSize);
      const updates = yield* Effect.forEach(
        slice,
        (item) =>
          renderSinglePdfThumbnail(
            item.localFileUri,
            item.fileKey,
            item.pageIndex,
            {
              quality: options?.quality ?? 75,
              maxWidth: options?.maxWidth ?? 540,
              maxHeight: options?.maxHeight ?? 720,
            },
          ).pipe(
            Effect.map(
              (entry): PdfThumbnailPageUpdate => ({
                pageNumber: item.globalPageNumber,
                uri: entry.uri,
                width: entry.width,
                height: entry.height,
              }),
            ),
            Effect.catch(
              (cause): Effect.Effect<PdfThumbnailPageUpdate> =>
                Effect.succeed({
                  pageNumber: item.globalPageNumber,
                  uri: null,
                  width: 540,
                  height: 720,
                  failed: true,
                  error: cause.message,
                }),
            ),
          ),
        { concurrency },
      );

      publishThumbnailBatch({
        inspectionId,
        updates,
      });
    }
  });
}
