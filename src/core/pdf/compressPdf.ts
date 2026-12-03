import { Effect } from "effect";
import * as ImageManipulator from "expo-image-manipulator";
import { PDFDocument } from "pdf-lib";
import { FileSystemService } from "../FileSystemLayer";
import { renderPdfPageViaWebView } from "./pdfJsBridge";
import { computePdfFileKey } from "./pdfThumbnails";

export type PdfCompressionLevel = "light" | "recommended" | "extreme";

export interface PdfCompressionPresetSpec {
  readonly level: PdfCompressionLevel;
  readonly dpi: number;
  readonly quality: number;
  readonly estimatedRatio: number;
}

export const PDF_COMPRESSION_PRESETS: Record<
  PdfCompressionLevel,
  PdfCompressionPresetSpec
> = {
  extreme: {
    level: "extreme",
    dpi: 75,
    quality: 0.4,
    estimatedRatio: 0.24,
  },
  recommended: {
    level: "recommended",
    dpi: 110,
    quality: 0.62,
    estimatedRatio: 0.42,
  },
  light: {
    level: "light",
    dpi: 150,
    quality: 0.82,
    estimatedRatio: 0.72,
  },
};

export interface CompressedPdfResult {
  readonly uri: string;
  readonly name: string;
  readonly size: number;
  readonly originalSize: number;
  readonly mimeType: "application/pdf";
  readonly pageCount: number;
}

function base64ToBytes(base64: string): Uint8Array {
  const clean = base64.replace(/[^A-Za-z0-9+/=]/g, "");
  if (typeof atob === "function") {
    const bin = atob(clean);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i += 1) {
      out[i] = bin.charCodeAt(i);
    }
    return out;
  }
  return Uint8Array.from(Buffer.from(clean, "base64"));
}

function stripDataUrlPrefix(dataUri: string): string {
  return dataUri.replace(/^data:image\/[a-zA-Z0-9+.-]+;base64,/, "");
}

/**
 * Estimates compressed PDF byte size and reduction percentage for UI preview.
 */
export function estimateCompressedPdfSize(
  originalBytes: number,
  level: PdfCompressionLevel,
): { readonly estimatedBytes: number; readonly reductionPercent: number } {
  const safeOriginal = Math.max(0, originalBytes);
  const ratio = PDF_COMPRESSION_PRESETS[level].estimatedRatio;
  const estimatedBytes = Math.round(safeOriginal * ratio);
  const reductionPercent =
    safeOriginal > 0 ? Math.round((1 - ratio) * 100) : 0;
  return { estimatedBytes, reductionPercent };
}

/**
 * Strips metadata and unused indirect objects while re-saving with
 * `useObjectStreams: true` for structural PDF size reduction.
 */
export async function buildStructurallyCompressedPdfBytes(
  sourceBytes: Uint8Array,
): Promise<{
  readonly bytes: Uint8Array;
  readonly pageDimensions: readonly { readonly width: number; readonly height: number }[];
}> {
  const srcDoc = await PDFDocument.load(sourceBytes, {
    ignoreEncryption: true,
    updateMetadata: false,
  });
  const totalPages = srcDoc.getPageCount();
  if (totalPages === 0) {
    throw new Error("Source PDF contains no pages.");
  }

  const pageDimensions = srcDoc.getPages().map((page) => {
    const { width, height } = page.getSize();
    return { width, height };
  });

  const outDoc = await PDFDocument.create({ updateMetadata: false });
  const indices = Array.from({ length: totalPages }, (_, idx) => idx);
  const copied = await outDoc.copyPages(srcDoc, indices);
  for (const page of copied) {
    outDoc.addPage(page);
  }
  const bytes = await outDoc.save({
    useObjectStreams: true,
    addDefaultPage: false,
  });
  return { bytes, pageDimensions };
}

/**
 * Compresses a PDF 100% offline using `pdf-lib` (`useObjectStreams: true` and
 * metadata/unused-object stripping) combined with `PdfJsWebView` +
 * `expo-image-manipulator` page re-sampling at preset DPI and JPEG quality.
 */
export function compressPdf(
  sourceUri: string,
  level: PdfCompressionLevel,
  outputPath: string,
  onProgress?: (progress: number) => void,
): Effect.Effect<CompressedPdfResult, Error, FileSystemService> {
  return Effect.gen(function* () {
    let lastEmittedPct = -1;
    const emit = (value: number) => {
      const clamped = Math.max(0, Math.min(1, value));
      const pct = Math.floor(clamped * 100);
      if (pct > lastEmittedPct) {
        lastEmittedPct = pct;
        onProgress?.(clamped);
      }
    };

    emit(0.02);
    const fs = yield* FileSystemService;
    const sourceBytes = yield* fs
      .readBytes(sourceUri)
      .pipe(Effect.mapError((e) => new Error(e.message)));
    emit(0.08);

    const preset = PDF_COMPRESSION_PRESETS[level];
    const structural = yield* Effect.tryPromise({
      try: () => buildStructurallyCompressedPdfBytes(sourceBytes),
      catch: (cause) =>
        cause instanceof Error ? cause : new Error(String(cause)),
    });
    emit(0.14);

    const pageCount = structural.pageDimensions.length;
    const fileKey = computePdfFileKey(sourceUri, sourceBytes.byteLength);

    const rasterDoc = yield* Effect.tryPromise({
      try: () => PDFDocument.create({ updateMetadata: false }),
      catch: (cause) =>
        cause instanceof Error ? cause : new Error(String(cause)),
    });

    let rasterSucceeded = true;

    for (let i = 0; i < pageCount; i += 1) {
      const dims = structural.pageDimensions[i] ?? { width: 595, height: 842 };
      const targetWidth = Math.max(
        320,
        Math.min(2200, Math.round((dims.width / 72) * preset.dpi)),
      );

      const rendered = yield* Effect.tryPromise({
        try: () =>
          renderPdfPageViaWebView(
            fileKey,
            sourceBytes,
            i,
            targetWidth,
            preset.quality,
          ),
        catch: (cause) =>
          cause instanceof Error ? cause : new Error(String(cause)),
      }).pipe(Effect.catch(() => Effect.succeed(null)));

      if (rendered === null) {
        rasterSucceeded = false;
        break;
      }

      const initialJpegBytes = base64ToBytes(stripDataUrlPrefix(rendered.uri));
      let finalPageJpeg = initialJpegBytes;

      // Re-sample through expo-image-manipulator when available on device
      const manipulated = yield* Effect.tryPromise({
        try: async () => {
          const tempName = `compress_p${i}_${Date.now()}.jpg`;
          const tempUri = await Effect.runPromise(
            fs
              .createTempFileUri(tempName)
              .pipe(Effect.mapError((e) => new Error(e.message))),
          );
          const writtenUri = await Effect.runPromise(
            fs
              .writeBytes(tempUri, initialJpegBytes)
              .pipe(Effect.mapError((e) => new Error(e.message))),
          );
          const result = await ImageManipulator.manipulateAsync(
            writtenUri,
            [{ resize: { width: targetWidth } }],
            {
              compress: preset.quality,
              format: ImageManipulator.SaveFormat.JPEG,
              base64: true,
            },
          );
          return result.base64 ? base64ToBytes(result.base64) : initialJpegBytes;
        },
        catch: (cause) =>
          cause instanceof Error ? cause : new Error(String(cause)),
      }).pipe(Effect.catch(() => Effect.succeed(initialJpegBytes)));

      if (manipulated.byteLength > 0) {
        finalPageJpeg = manipulated;
      }

      const embeddedOk = yield* Effect.tryPromise({
        try: async () => {
          const embeddedImage = await rasterDoc.embedJpg(finalPageJpeg);
          const page = rasterDoc.addPage([dims.width, dims.height]);
          page.drawImage(embeddedImage, {
            x: 0,
            y: 0,
            width: dims.width,
            height: dims.height,
          });
          return true;
        },
        catch: (cause) =>
          cause instanceof Error ? cause : new Error(String(cause)),
      }).pipe(Effect.catch(() => Effect.succeed(false)));

      if (!embeddedOk) {
        rasterSucceeded = false;
        break;
      }

      emit(0.14 + ((i + 1) / pageCount) * 0.72);
      // Yield to the JS event loop between pages so UI animations stay at 60fps
      yield* Effect.promise(
        () => new Promise<void>((resolve) => setTimeout(resolve, 0)),
      );
    }

    let finalBytes = structural.bytes;

    if (rasterSucceeded && rasterDoc.getPageCount() === pageCount) {
      const rasterBytes = yield* Effect.tryPromise({
        try: () =>
          rasterDoc.save({
            useObjectStreams: true,
            addDefaultPage: false,
          }),
        catch: (cause) =>
          cause instanceof Error ? cause : new Error(String(cause)),
      }).pipe(Effect.catch(() => Effect.succeed(null)));

      if (
        rasterBytes !== null &&
        rasterBytes.byteLength > 0 &&
        rasterBytes.byteLength <= structural.bytes.byteLength
      ) {
        finalBytes = rasterBytes;
      }
    }

    emit(0.94);

    const writtenUri = yield* fs
      .writeBytes(outputPath, finalBytes)
      .pipe(Effect.mapError((e) => new Error(e.message)));
    const size = yield* fs
      .getFileSize(writtenUri)
      .pipe(Effect.catch(() => Effect.succeed(finalBytes.byteLength)));

    emit(1);

    const fileName =
      outputPath.split("/").filter((seg) => seg.length > 0).pop() ??
      "compressed.pdf";

    return {
      uri: writtenUri,
      name: fileName,
      size,
      originalSize: sourceBytes.byteLength,
      mimeType: "application/pdf",
      pageCount,
    };
  });
}
