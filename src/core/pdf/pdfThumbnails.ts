import { Effect, Queue, Stream } from "effect";
import { Atom, AtomRegistry } from "effect/reactivity";
import { renderPdfPageViaWebView } from "./pdfJsBridge";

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
 * Renders a single 0-based PDF page thumbnail via the offscreen `pdf.js`
 * WebView canvas renderer and caches the `data:image/jpeg;base64,...` URI
 * in the Effect `Atom` store.
 */
export function renderSinglePdfThumbnail(
  fileKey: string,
  pdfBytes: Uint8Array,
  pageIndex: number,
  options?: {
    readonly quality?: number | undefined;
    readonly maxWidth?: number | undefined;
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

    const rawQuality = options?.quality ?? 75;
    const normalizedQuality = Math.min(
      1,
      Math.max(0.1, rawQuality > 1 ? rawQuality / 100 : rawQuality),
    );
    const targetWidth = Math.max(64, Math.round(options?.maxWidth ?? 540));

    const rendered = yield* Effect.tryPromise({
      try: () =>
        renderPdfPageViaWebView(
          fileKey,
          pdfBytes,
          pageIndex,
          targetWidth,
          normalizedQuality,
        ),
      catch: (cause) => {
        const err = cause instanceof Error ? cause : new Error(String(cause));
        console.warn(`[PdfJsWebView] page ${pageIndex} failed:`, err.message);
        return err;
      },
    });

    const entry: PdfThumbnailCacheEntry = {
      uri: rendered.uri,
      width: rendered.width,
      height: rendered.height,
    };
    setCachedPdfThumbnail(fileKey, pageIndex, entry);
    return entry;
  });
}

export interface ActivePdfTarget {
  readonly fileKey: string;
  readonly pdfBytes: Uint8Array;
  readonly pageCount: number;
  readonly pageOffset: number;
}

let activeInspectionId = "pdf-insp-0";
let activeTargets: readonly ActivePdfTarget[] = [];
const inFlightPages = new Set<string>();

/**
 * Registers the active PDF targets for viewport-driven on-demand thumbnail
 * rendering (replacing eager rendering of all 180+ pages upfront).
 */
export function registerActivePdfTargets(
  inspectionId: string,
  targets: readonly ActivePdfTarget[],
): void {
  activeInspectionId = inspectionId;
  activeTargets = targets;
  inFlightPages.clear();
}

function findTargetForGlobalPage(globalPageNumber: number): {
  readonly target: ActivePdfTarget;
  readonly pageIndex: number;
} | null {
  for (const target of activeTargets) {
    const localIdx = globalPageNumber - target.pageOffset - 1;
    if (localIdx >= 0 && localIdx < target.pageCount) {
      return { target, pageIndex: localIdx };
    }
  }
  return null;
}

/**
 * Lazily renders only the requested visible viewport page numbers (with a
 * strict max-2 concurrency limit) and streams results to `pdfThumbnailUpdatesStream`.
 */
export function requestVisiblePdfThumbnails(
  visiblePageNumbers: readonly number[],
  targetWidth = 280,
): void {
  if (activeTargets.length === 0 || visiblePageNumbers.length === 0) {
    return;
  }

  const inspectionId = activeInspectionId;
  const safeWidth = Math.max(120, Math.round(targetWidth));
  const toRender: {
    readonly globalPageNumber: number;
    readonly fileKey: string;
    readonly pdfBytes: Uint8Array;
    readonly pageIndex: number;
    readonly flightKey: string;
  }[] = [];

  for (const pageNumber of visiblePageNumbers) {
    const resolved = findTargetForGlobalPage(pageNumber);
    if (!resolved) continue;
    const { target, pageIndex } = resolved;
    const cached = getCachedPdfThumbnail(target.fileKey, pageIndex);
    if (cached !== undefined && cached.width >= safeWidth) {
      continue;
    }
    const flightKey = `${inspectionId}:${pageNumber}:${safeWidth}`;
    if (inFlightPages.has(flightKey)) {
      continue;
    }
    inFlightPages.add(flightKey);
    toRender.push({
      globalPageNumber: pageNumber,
      fileKey: target.fileKey,
      pdfBytes: target.pdfBytes,
      pageIndex,
      flightKey,
    });
  }

  if (toRender.length === 0) {
    return;
  }

  const program = Effect.forEach(
    toRender,
    (item) =>
      renderSinglePdfThumbnail(item.fileKey, item.pdfBytes, item.pageIndex, {
        quality: 72,
        maxWidth: safeWidth,
        bypassCache: safeWidth > 280,
      }).pipe(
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
              width: safeWidth,
              height: Math.round(safeWidth * 1.414),
              failed: true,
              error: cause.message,
            }),
        ),
        Effect.ensuring(
          Effect.sync(() => {
            inFlightPages.delete(item.flightKey);
          }),
        ),
      ),
    { concurrency: 2 },
  ).pipe(
    Effect.tap((updates) =>
      Effect.sync(() => {
        if (inspectionId === activeInspectionId && updates.length > 0) {
          publishThumbnailBatch({ inspectionId, updates });
        }
      }),
    ),
  );

  Effect.runFork(program);
}

/**
 * Lazily renders PDF page thumbnails in throttled batches (`concurrency: 2`)
 * and emits progressive updates to `pdfThumbnailUpdatesStream`.
 */
export function renderPdfThumbnailsProgressive(
  inspectionId: string,
  targets: readonly {
    readonly fileKey: string;
    readonly pdfBytes: Uint8Array;
    readonly pageCount: number;
    readonly pageOffset: number;
  }[],
  options?: {
    readonly quality?: number | undefined;
    readonly maxWidth?: number | undefined;
    readonly batchSize?: number | undefined;
    readonly concurrency?: number | undefined;
  },
): Effect.Effect<void, never> {
  return Effect.gen(function* () {
    const batchSize = Math.max(1, options?.batchSize ?? 6);
    const concurrency = Math.max(1, Math.min(4, options?.concurrency ?? 3));

    const pending: {
      readonly fileKey: string;
      readonly pdfBytes: Uint8Array;
      readonly pageIndex: number;
      readonly globalPageNumber: number;
    }[] = [];

    for (const target of targets) {
      for (let i = 0; i < target.pageCount; i += 1) {
        if (getCachedPdfThumbnail(target.fileKey, i) === undefined) {
          pending.push({
            fileKey: target.fileKey,
            pdfBytes: target.pdfBytes,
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
            item.fileKey,
            item.pdfBytes,
            item.pageIndex,
            {
              quality: options?.quality ?? 75,
              maxWidth: options?.maxWidth ?? 540,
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
