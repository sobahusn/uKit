import { Effect } from "effect";
import { PDFDocument } from "pdf-lib";
import { FileSystemService } from "../FileSystemLayer";
import { renderPdfPageViaWebView } from "./pdfJsBridge";
import { computePdfFileKey } from "./pdfThumbnails";

export interface OrganizedPdfResult {
  readonly uri: string;
  readonly name: string;
  readonly size: number;
  readonly mimeType: "application/pdf";
  readonly pageCount: number;
}

export interface OrganizePdfThumbnail {
  readonly pageNumber: number;
  readonly uri: string | null;
  readonly width: number;
  readonly height: number;
}

/**
 * Pure `pdf-lib` helper that extracts and reorders `keptPageIndices` (0-based)
 * from `sourceBytes` into a new PDF document.
 */
export async function buildOrganizedPdfBytes(
  sourceBytes: Uint8Array,
  keptPageIndices: readonly number[],
): Promise<Uint8Array> {
  if (keptPageIndices.length === 0) {
    throw new Error("At least one page must be kept to organize a PDF.");
  }

  const srcDoc = await PDFDocument.load(sourceBytes, { ignoreEncryption: true });
  const totalPages = srcDoc.getPageCount();
  if (totalPages === 0) {
    throw new Error("Source PDF contains no pages.");
  }

  for (const idx of keptPageIndices) {
    if (!Number.isInteger(idx) || idx < 0 || idx >= totalPages) {
      throw new Error(
        `Invalid page index ${idx}. Source PDF has ${totalPages} page(s).`,
      );
    }
  }

  const outDoc = await PDFDocument.create();
  const copied = await outDoc.copyPages(srcDoc, [...keptPageIndices]);
  for (const page of copied) {
    outDoc.addPage(page);
  }
  return outDoc.save();
}

/**
 * Reads a source PDF from `sourceUri`, keeps and reorders the specified 0-based
 * `keptPageIndices` via `pdf-lib`, and writes the result to `outputPath`.
 */
export function organizePdfPages(
  sourceUri: string,
  keptPageIndices: readonly number[],
  outputPath: string,
): Effect.Effect<OrganizedPdfResult, Error, FileSystemService> {
  return Effect.gen(function* () {
    const fs = yield* FileSystemService;
    const sourceBytes = yield* fs
      .readBytes(sourceUri)
      .pipe(Effect.mapError((e) => new Error(e.message)));

    const outBytes = yield* Effect.tryPromise({
      try: () => buildOrganizedPdfBytes(sourceBytes, keptPageIndices),
      catch: (cause) =>
        cause instanceof Error ? cause : new Error(String(cause)),
    });

    const writtenUri = yield* fs
      .writeBytes(outputPath, outBytes)
      .pipe(Effect.mapError((e) => new Error(e.message)));
    const size = yield* fs
      .getFileSize(writtenUri)
      .pipe(
        Effect.catch(() => Effect.succeed(outBytes.byteLength)),
      );

    const fileName =
      outputPath.split("/").filter((seg) => seg.length > 0).pop() ??
      "organized.pdf";

    return {
      uri: writtenUri,
      name: fileName,
      size,
      mimeType: "application/pdf",
      pageCount: keptPageIndices.length,
    };
  });
}

/**
 * Generates page thumbnails via `react-native-pdf-thumbnail`, falling back
 * gracefully to page-number placeholder cards when native thumbnail rendering
 * is unavailable (e.g., Expo Go or non-native preview).
 */
export function generatePdfPageThumbnails(
  sourceUri: string,
  options?: {
    readonly quality?: number | undefined;
    readonly maxWidth?: number | undefined;
    readonly maxHeight?: number | undefined;
  },
): Effect.Effect<readonly OrganizePdfThumbnail[], Error, FileSystemService> {
  return Effect.gen(function* () {
    const fs = yield* FileSystemService;
    const bytes = yield* fs
      .readBytes(sourceUri)
      .pipe(Effect.mapError((e) => new Error(e.message)));
    const pageCount = yield* Effect.tryPromise({
      try: async () => {
        const doc = await PDFDocument.load(bytes, { ignoreEncryption: true });
        return doc.getPageCount();
      },
      catch: (cause) =>
        cause instanceof Error ? cause : new Error(String(cause)),
    });

    const fileKey = computePdfFileKey(sourceUri, bytes.byteLength);
    const targetWidth = Math.max(64, Math.round(options?.maxWidth ?? 540));
    const rawQuality = options?.quality ?? 80;
    const normalizedQuality = Math.min(
      1,
      Math.max(0.1, rawQuality > 1 ? rawQuality / 100 : rawQuality),
    );
    const results: OrganizePdfThumbnail[] = [];
    for (let idx = 0; idx < pageCount; idx += 1) {
      const rendered = yield* Effect.tryPromise({
        try: () =>
          renderPdfPageViaWebView(
            fileKey,
            bytes,
            idx,
            targetWidth,
            normalizedQuality,
          ),
        catch: (cause) =>
          cause instanceof Error ? cause : new Error(String(cause)),
      }).pipe(Effect.catch(() => Effect.succeed(null)));

      results.push(
        rendered !== null
          ? {
              pageNumber: idx + 1,
              uri: rendered.uri,
              width: rendered.width,
              height: rendered.height,
            }
          : {
              pageNumber: idx + 1,
              uri: null,
              width: 540,
              height: 720,
            },
      );
    }

    return results;
  });
}
