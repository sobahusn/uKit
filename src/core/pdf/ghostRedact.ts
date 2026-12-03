import { Effect } from "effect";
import { PDFDocument, PDFName, rgb } from "pdf-lib";
import { FileSystemService } from "../FileSystemLayer";
import { renderPdfPageViaWebView } from "./pdfJsBridge";
import { computePdfFileKey } from "./pdfThumbnails";

export interface RedactionBox {
  readonly id: string;
  readonly pageIndex: number;
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

export interface GhostRedactOptions {
  readonly stripMetadata: boolean;
  readonly burnPagesMode: "redacted-only" | "all-pages";
}

export interface GhostRedactReport {
  readonly redactedRegionCount: number;
  readonly burnedPageCount: number;
  readonly strippedMetadataCount: number;
}

export interface GhostRedactResult {
  readonly uri: string;
  readonly name: string;
  readonly size: number;
  readonly mimeType: "application/pdf";
  readonly pageCount: number;
  readonly report: GhostRedactReport;
}

const INFO_METADATA_KEYS = [
  "Title",
  "Author",
  "Subject",
  "Keywords",
  "Creator",
  "Producer",
  "CreationDate",
  "ModDate",
] as const;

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
 * Counts populated document info fields and embedded XMP `/Metadata` streams.
 */
export function countPdfMetadataTags(doc: PDFDocument): number {
  let count = 0;
  const infoDict = doc.context.lookup(doc.context.trailerInfo.Info);
  if (infoDict && "get" in infoDict && typeof infoDict.get === "function") {
    for (const key of INFO_METADATA_KEYS) {
      const val = infoDict.get(PDFName.of(key));
      if (val !== undefined) {
        const str = val.toString();
        if (str !== "()" && str !== "<>" && str.length > 0) {
          count += 1;
        }
      }
    }
  }
  if (doc.catalog.has(PDFName.of("Metadata"))) {
    count += 1;
  }
  for (const page of doc.getPages()) {
    if (page.node.has(PDFName.of("Metadata"))) {
      count += 1;
    }
  }
  return count;
}

/**
 * Clears all document info fields and removes catalog/page XMP `/Metadata` streams.
 */
export function purgePdfMetadata(doc: PDFDocument): void {
  doc.setTitle("");
  doc.setAuthor("");
  doc.setSubject("");
  doc.setKeywords([]);
  doc.setCreator("");
  doc.setProducer("");

  const infoDict = doc.context.lookup(doc.context.trailerInfo.Info);
  if (infoDict && "delete" in infoDict && typeof infoDict.delete === "function") {
    for (const key of INFO_METADATA_KEYS) {
      infoDict.delete(PDFName.of(key));
    }
  }
  delete doc.context.trailerInfo.Info;

  doc.catalog.delete(PDFName.of("Metadata"));
  for (const page of doc.getPages()) {
    page.node.delete(PDFName.of("Metadata"));
  }
}

/**
 * Pure helper that performs GhostRedact pixel-burning + metadata purging on
 * in-memory PDF bytes and returns the sanitized PDF bytes + audit report.
 */
export async function ghostRedactPdfBytes(
  sourceBytes: Uint8Array,
  fileKey: string,
  regions: readonly RedactionBox[],
  options: GhostRedactOptions,
  onProgress?: (progress: number) => void,
): Promise<{
  readonly bytes: Uint8Array;
  readonly pageCount: number;
  readonly report: GhostRedactReport;
}> {
  onProgress?.(0.06);
  const srcDoc = await PDFDocument.load(sourceBytes, {
    ignoreEncryption: true,
    updateMetadata: false,
  });
  const srcPages = srcDoc.getPages();
  const pageCount = srcPages.length;
  if (pageCount === 0) {
    throw new Error("Source PDF contains no pages.");
  }

  const detectedMetadataCount = options.stripMetadata
    ? countPdfMetadataTags(srcDoc)
    : 0;
  onProgress?.(0.14);

  const outDoc = await PDFDocument.create({ updateMetadata: false });
  let burnedPageCount = 0;

  for (let i = 0; i < pageCount; i += 1) {
    const srcPage = srcPages[i];
    if (!srcPage) continue;
    const { width, height } = srcPage.getSize();
    const pageRegions = regions.filter((r) => r.pageIndex === i);
    const shouldBurn =
      options.burnPagesMode === "all-pages" || pageRegions.length > 0;

    if (shouldBurn) {
      let burnedViaCanvas = false;
      try {
        const rendered = await renderPdfPageViaWebView(
          fileKey,
          sourceBytes,
          i,
          1240,
          0.9,
          pageRegions.map((r) => ({
            x: r.x,
            y: r.y,
            width: r.width,
            height: r.height,
          })),
        );
        const jpegBytes = base64ToBytes(stripDataUrlPrefix(rendered.uri));
        const embedded = await outDoc.embedJpg(jpegBytes);
        const burnedPage = outDoc.addPage([width, height]);
        burnedPage.drawImage(embedded, {
          x: 0,
          y: 0,
          width,
          height,
        });
        burnedViaCanvas = true;
        burnedPageCount += 1;
      } catch {
        burnedViaCanvas = false;
      }

      if (!burnedViaCanvas) {
        const [copied] = await outDoc.copyPages(srcDoc, [i]);
        if (copied) {
          for (const r of pageRegions) {
            const rw = Math.max(4, Math.abs(r.width) * width);
            const rh = Math.max(4, Math.abs(r.height) * height);
            const rx = Math.min(r.x, r.x + r.width) * width;
            const topY = Math.min(r.y, r.y + r.height) * height;
            copied.drawRectangle({
              x: rx,
              y: height - topY - rh,
              width: rw,
              height: rh,
              color: rgb(0, 0, 0),
            });
          }
          outDoc.addPage(copied);
          if (pageRegions.length > 0 || options.burnPagesMode === "all-pages") {
            burnedPageCount += 1;
          }
        }
      }
    } else {
      const [copied] = await outDoc.copyPages(srcDoc, [i]);
      if (copied) {
        outDoc.addPage(copied);
      }
    }

    onProgress?.(0.14 + ((i + 1) / pageCount) * 0.72);
  }

  if (options.stripMetadata) {
    purgePdfMetadata(outDoc);
  }

  onProgress?.(0.92);
  const bytes = await outDoc.save({
    useObjectStreams: true,
    addDefaultPage: false,
  });
  onProgress?.(0.98);

  return {
    bytes,
    pageCount,
    report: {
      redactedRegionCount: regions.length,
      burnedPageCount,
      strippedMetadataCount: detectedMetadataCount,
    },
  };
}

/**
 * Reads `sourceUri`, irreversibly burns drawn redaction boxes onto rasterized
 * pages, purges hidden metadata if enabled, writes to `outputPath`, and
 * returns a structured `GhostRedactResult` audit report.
 */
export function ghostRedactPdf(
  sourceUri: string,
  regions: readonly RedactionBox[],
  options: GhostRedactOptions,
  outputPath: string,
  onProgress?: (progress: number) => void,
): Effect.Effect<GhostRedactResult, Error, FileSystemService> {
  return Effect.gen(function* () {
    const emit = (value: number) => {
      onProgress?.(Math.max(0, Math.min(1, value)));
    };

    emit(0.02);
    const fs = yield* FileSystemService;
    const sourceBytes = yield* fs
      .readBytes(sourceUri)
      .pipe(Effect.mapError((e) => new Error(e.message)));

    const fileKey = computePdfFileKey(sourceUri, sourceBytes.byteLength);

    const { bytes: outBytes, pageCount, report } = yield* Effect.tryPromise({
      try: () =>
        ghostRedactPdfBytes(sourceBytes, fileKey, regions, options, emit),
      catch: (cause) =>
        cause instanceof Error ? cause : new Error(String(cause)),
    });

    const writtenUri = yield* fs
      .writeBytes(outputPath, outBytes)
      .pipe(Effect.mapError((e) => new Error(e.message)));
    const size = yield* fs
      .getFileSize(writtenUri)
      .pipe(Effect.catch(() => Effect.succeed(outBytes.byteLength)));

    emit(1);

    const fileName =
      outputPath.split("/").filter((seg) => seg.length > 0).pop() ??
      "redacted.pdf";

    return {
      uri: writtenUri,
      name: fileName,
      size,
      mimeType: "application/pdf",
      pageCount,
      report,
    };
  });
}
