import { Context, Data, Effect, Layer } from "effect";
import { FlipType, ImageManipulator, SaveFormat } from "expo-image-manipulator";
import * as Print from "expo-print";
import JSZip from "jszip";
import { PDFDocument, PageSizes, StandardFonts, degrees, rgb } from "pdf-lib";
import QRCode from "qrcode";
import * as UkitPdfRenderer from "../../modules/ukit-pdf-renderer";
import { formatCauseMessage } from "../utils/formatters";
import { buildOrganizedPdfBytes } from "./pdf/organizePdf";
import {
  computePdfFileKey,
  ensureLocalReadablePdfUri,
  normalizeFileUri,
} from "./pdf/pdfThumbnails";
import { detectFileType, extractExtension } from "../utils/mimeDetector";
import {
  deduplicateArchiveName,
  sanitizeExtractedEntryName,
} from "../utils/pathSanitizer";
import { FileSystemError, FileSystemService } from "./FileSystemLayer";

export { deduplicateArchiveName, sanitizeExtractedEntryName };

export class PdfEngineError extends Data.TaggedError("PdfEngineError")<{
  readonly operation: string;
  readonly message: string;
  readonly cause?: unknown;
}> {}

export class ImageEngineError extends Data.TaggedError("ImageEngineError")<{
  readonly operation: string;
  readonly message: string;
  readonly cause?: unknown;
}> {}

export class MarkupEngineError extends Data.TaggedError("MarkupEngineError")<{
  readonly operation: string;
  readonly message: string;
  readonly cause?: unknown;
}> {}

export class InvalidPageRangeError extends Data.TaggedError(
  "InvalidPageRangeError",
)<{
  readonly range: string;
  readonly maxPages: number;
  readonly message: string;
}> {}

export class ArchiveEngineError extends Data.TaggedError("ArchiveEngineError")<{
  readonly operation: string;
  readonly message: string;
  readonly cause?: unknown;
}> {}

export class QrEngineError extends Data.TaggedError("QrEngineError")<{
  readonly operation: string;
  readonly message: string;
  readonly cause?: unknown;
}> {}

export interface EngineOutput {
  readonly uri: string;
  readonly name: string;
  readonly size: number;
  readonly mimeType: string;
  readonly width?: number | undefined;
  readonly height?: number | undefined;
  readonly pageCount?: number | undefined;
}

export type ImageOutputFormat = "jpeg" | "png" | "webp";
export type DocumentEnhancePreset =
  | "original"
  | "magic-color"
  | "bw-document"
  | "grayscale";
export type PdfPagePreset = "A4" | "Letter" | "Fit";
export type RotationDegrees = 90 | 180 | 270;

export interface ImageCropRect {
  readonly originX: number;
  readonly originY: number;
  readonly width: number;
  readonly height: number;
}

export type CropAspectOption = "free" | "1:1" | "4:3" | "16:9";

export function sanitizeCropRect(
  crop: ImageCropRect,
  sourceWidth?: number | undefined,
  sourceHeight?: number | undefined,
): ImageCropRect | undefined {
  if (
    !Number.isFinite(crop.originX) ||
    !Number.isFinite(crop.originY) ||
    !Number.isFinite(crop.width) ||
    !Number.isFinite(crop.height)
  ) {
    return undefined;
  }

  let originX = Math.max(0, Math.round(crop.originX));
  let originY = Math.max(0, Math.round(crop.originY));
  let width = Math.max(1, Math.round(crop.width));
  let height = Math.max(1, Math.round(crop.height));

  if (
    sourceWidth !== undefined &&
    Number.isFinite(sourceWidth) &&
    sourceWidth > 0
  ) {
    const maxW = Math.max(1, Math.round(sourceWidth));
    originX = Math.min(originX, maxW - 1);
    width = Math.min(width, maxW - originX);
  }

  if (
    sourceHeight !== undefined &&
    Number.isFinite(sourceHeight) &&
    sourceHeight > 0
  ) {
    const maxH = Math.max(1, Math.round(sourceHeight));
    originY = Math.min(originY, maxH - 1);
    height = Math.min(height, maxH - originY);
  }

  return {
    originX,
    originY,
    width: Math.max(1, width),
    height: Math.max(1, height),
  };
}

export function computeAspectCropRect(
  width: number | undefined,
  height: number | undefined,
  aspect: CropAspectOption,
): ImageCropRect | undefined {
  if (
    aspect === "free" ||
    width === undefined ||
    height === undefined ||
    !Number.isFinite(width) ||
    !Number.isFinite(height) ||
    width <= 0 ||
    height <= 0
  ) {
    return undefined;
  }

  const ratioMap = {
    "1:1": 1,
    "4:3": 4 / 3,
    "16:9": 16 / 9,
  } as const;
  const targetRatio = ratioMap[aspect];
  const currentRatio = width / height;

  if (currentRatio > targetRatio) {
    const cropWidth = Math.max(1, Math.round(height * targetRatio));
    const originX = Math.max(0, Math.round((width - cropWidth) / 2));
    return sanitizeCropRect(
      { originX, originY: 0, width: cropWidth, height: Math.round(height) },
      width,
      height,
    );
  }

  const cropHeight = Math.max(1, Math.round(width / targetRatio));
  const originY = Math.max(0, Math.round((height - cropHeight) / 2));
  return sanitizeCropRect(
    { originX: 0, originY, width: Math.round(width), height: cropHeight },
    width,
    height,
  );
}

export interface ContainBounds {
  readonly renderedWidth: number;
  readonly renderedHeight: number;
  readonly offsetX: number;
  readonly offsetY: number;
  readonly scale: number;
}

export function computeContainBounds(
  containerWidth: number,
  containerHeight: number,
  naturalWidth: number,
  naturalHeight: number,
): ContainBounds {
  const safeContainerW = Math.max(1, containerWidth);
  const safeContainerH = Math.max(1, containerHeight);
  const safeNatW = Math.max(1, naturalWidth);
  const safeNatH = Math.max(1, naturalHeight);
  const scale = Math.min(
    safeContainerW / safeNatW,
    safeContainerH / safeNatH,
  );
  const renderedWidth = safeNatW * scale;
  const renderedHeight = safeNatH * scale;
  const offsetX = (safeContainerW - renderedWidth) / 2;
  const offsetY = (safeContainerH - renderedHeight) / 2;
  return {
    renderedWidth,
    renderedHeight,
    offsetX,
    offsetY,
    scale,
  };
}

export function mapPreviewCropToSourcePixels(params: {
  readonly cropBox: ImageCropRect;
  readonly renderedWidth: number;
  readonly renderedHeight: number;
  readonly naturalWidth: number;
  readonly naturalHeight: number;
}): ImageCropRect | undefined {
  const { cropBox, renderedWidth, renderedHeight, naturalWidth, naturalHeight } =
    params;
  if (
    !Number.isFinite(renderedWidth) ||
    !Number.isFinite(renderedHeight) ||
    !Number.isFinite(naturalWidth) ||
    !Number.isFinite(naturalHeight) ||
    renderedWidth <= 0 ||
    renderedHeight <= 0 ||
    naturalWidth <= 0 ||
    naturalHeight <= 0
  ) {
    return undefined;
  }

  const scaleX = naturalWidth / renderedWidth;
  const scaleY = naturalHeight / renderedHeight;

  return sanitizeCropRect(
    {
      originX: cropBox.originX * scaleX,
      originY: cropBox.originY * scaleY,
      width: cropBox.width * scaleX,
      height: cropBox.height * scaleY,
    },
    naturalWidth,
    naturalHeight,
  );
}

export interface ImageResizeOptions {
  readonly width?: number | undefined;
  readonly height?: number | undefined;
}

export function computeFitResizeDimensions(
  width: number,
  height: number,
  maxDimension: number,
): ImageResizeOptions | undefined {
  if (
    !Number.isFinite(width) ||
    !Number.isFinite(height) ||
    !Number.isFinite(maxDimension) ||
    width <= 0 ||
    height <= 0 ||
    maxDimension <= 0
  ) {
    return undefined;
  }
  const longest = Math.max(width, height);
  if (longest <= maxDimension) {
    return undefined;
  }
  const scale = maxDimension / longest;
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}

export interface ImageManipulationOptions {
  readonly quality?: number | undefined;
  readonly format?: ImageOutputFormat | undefined;
  readonly resize?: ImageResizeOptions | undefined;
  readonly maxDimension?: number | undefined;
  readonly crop?: ImageCropRect | undefined;
  readonly sourceWidth?: number | undefined;
  readonly sourceHeight?: number | undefined;
  readonly rotate?: number | undefined;
  readonly flip?: "horizontal" | "vertical" | undefined;
  readonly outputName?: string | undefined;
}

export interface ImagesToPdfOptions {
  readonly pageSize?: PdfPagePreset | undefined;
  readonly maxDimension?: number | undefined;
  readonly outputName?: string | undefined;
}

export interface PdfToImagesOptions {
  readonly format?: "jpeg" | "png" | undefined;
  readonly quality?: number | undefined;
  readonly maxWidth?: number | undefined;
  readonly maxHeight?: number | undefined;
}

export interface PdfThumbnailOptions {
  readonly quality?: number | undefined;
  readonly maxWidth?: number | undefined;
  readonly maxHeight?: number | undefined;
}

export interface PdfPageThumbnail {
  readonly pageNumber: number;
  readonly uri: string;
  readonly width: number;
  readonly height: number;
}

export interface MarkupToPdfInput {
  readonly content: string;
  readonly format: "markdown" | "html";
  readonly title?: string | undefined;
  readonly outputName?: string | undefined;
}

export type WatermarkPosition = "center-diagonal" | "bottom-right";

export interface PdfWatermarkOptions {
  readonly text: string;
  readonly opacity?: number | undefined;
  readonly position?: WatermarkPosition | undefined;
  readonly fontSize?: number | undefined;
  readonly outputName?: string | undefined;
}

export interface DetectedExifTag {
  readonly key: string;
  readonly value: string;
}

export interface ImageMetadataSummary {
  readonly hasMetadata: boolean;
  readonly hasGps: boolean;
  readonly formatLabel: string;
  readonly tags: readonly DetectedExifTag[];
}

export interface StripExifOptions {
  readonly format?: ImageOutputFormat | undefined;
  readonly outputName?: string | undefined;
}

export interface ZipInputEntry {
  readonly uri: string;
  readonly name: string;
}

export interface ZipEntryInfo {
  readonly name: string;
  readonly uncompressedSize: number;
  readonly compressedSize: number;
}

export interface ZipInspectionResult {
  readonly totalFiles: number;
  readonly totalUncompressedSize: number;
  readonly entries: readonly ZipEntryInfo[];
}

export type QrOutputFormat = "png" | "svg";
export type QrErrorCorrectionLevel = "L" | "M" | "Q" | "H";

export interface QrGenerateOptions {
  readonly content: string;
  readonly format?: QrOutputFormat | undefined;
  readonly size?: number | undefined;
  readonly errorCorrectionLevel?: QrErrorCorrectionLevel | undefined;
  readonly outputName?: string | undefined;
}

export interface EnginesServiceShape {
  readonly mergePdfs: (
    uris: readonly string[],
    outputName?: string | undefined,
  ) => Effect.Effect<EngineOutput, PdfEngineError>;

  readonly splitPdf: (
    uri: string,
    pageRange: string,
    outputName?: string | undefined,
  ) => Effect.Effect<EngineOutput, PdfEngineError | InvalidPageRangeError>;

  readonly organizePdf: (
    uri: string,
    keptPageIndices: readonly number[],
    outputName?: string | undefined,
  ) => Effect.Effect<EngineOutput, PdfEngineError>;

  readonly rotatePdf: (
    uri: string,
    angle: RotationDegrees,
    pageIndices?: readonly number[] | undefined,
    outputName?: string | undefined,
  ) => Effect.Effect<EngineOutput, PdfEngineError>;

  readonly watermarkPdf: (
    uri: string,
    options: PdfWatermarkOptions,
  ) => Effect.Effect<EngineOutput, PdfEngineError>;

  readonly imagesToPdf: (
    uris: readonly string[],
    options?: ImagesToPdfOptions | undefined,
  ) => Effect.Effect<EngineOutput, PdfEngineError | ImageEngineError>;

  readonly pdfToImages: (
    uri: string,
    options?: PdfToImagesOptions | undefined,
  ) => Effect.Effect<
    readonly EngineOutput[],
    PdfEngineError | ImageEngineError
  >;

  readonly getPdfPageThumbnails: (
    uri: string,
    options?: PdfThumbnailOptions | undefined,
  ) => Effect.Effect<readonly PdfPageThumbnail[], PdfEngineError>;

  readonly manipulateImage: (
    uri: string,
    options: ImageManipulationOptions,
  ) => Effect.Effect<EngineOutput, ImageEngineError>;

  readonly enhanceDocumentImage: (
    uri: string,
    preset: DocumentEnhancePreset,
    cropRect?: ImageCropRect | undefined,
  ) => Effect.Effect<EngineOutput, ImageEngineError>;

  readonly inspectImageMetadata: (
    uri: string,
    fileName?: string | undefined,
  ) => Effect.Effect<ImageMetadataSummary, ImageEngineError>;

  readonly stripExifMetadata: (
    uri: string,
    options?: StripExifOptions | undefined,
  ) => Effect.Effect<EngineOutput, ImageEngineError>;

  readonly markupToPdf: (
    input: MarkupToPdfInput,
  ) => Effect.Effect<EngineOutput, MarkupEngineError>;

  readonly createZipArchive: (
    entries: readonly ZipInputEntry[],
    outputName?: string | undefined,
  ) => Effect.Effect<EngineOutput, ArchiveEngineError>;

  readonly inspectZipArchive: (
    uri: string,
  ) => Effect.Effect<ZipInspectionResult, ArchiveEngineError>;

  readonly extractZipArchive: (
    uri: string,
  ) => Effect.Effect<readonly EngineOutput[], ArchiveEngineError>;

  readonly generateQrCode: (
    options: QrGenerateOptions,
  ) => Effect.Effect<EngineOutput, QrEngineError>;
}

export class EnginesService extends Context.Service<
  EnginesService,
  EnginesServiceShape
>()("@ukit/core/EnginesService") {}

/**
 * Parses a 1-based page range specification like "1-3, 5" into ordered,
 * deduplicated 0-based page indices.
 */
export function parsePageRange(
  range: string,
  maxPages: number,
): Effect.Effect<readonly number[], InvalidPageRangeError> {
  return Effect.suspend(() => {
    if (maxPages < 1) {
      return Effect.fail(
        new InvalidPageRangeError({
          range,
          maxPages,
          message: "PDF document has no pages",
        }),
      );
    }

    const trimmed = range.trim();
    if (trimmed.length === 0) {
      return Effect.fail(
        new InvalidPageRangeError({
          range,
          maxPages,
          message: "Page range cannot be empty",
        }),
      );
    }

    const seen = new Set<number>();
    const indices: number[] = [];
    const tokens = trimmed.split(",");

    for (const rawToken of tokens) {
      const token = rawToken.trim();
      if (token.length === 0) {
        return Effect.fail(
          new InvalidPageRangeError({
            range,
            maxPages,
            message: `Invalid empty segment in page range "${range}"`,
          }),
        );
      }

      if (token.includes("-")) {
        const parts = token.split("-");
        if (parts.length !== 2) {
          return Effect.fail(
            new InvalidPageRangeError({
              range,
              maxPages,
              message: `Invalid range token "${token}"`,
            }),
          );
        }
        const start = Number(parts[0]?.trim());
        const end = Number(parts[1]?.trim());
        if (
          !Number.isInteger(start) ||
          !Number.isInteger(end) ||
          start < 1 ||
          end > maxPages ||
          start > end
        ) {
          return Effect.fail(
            new InvalidPageRangeError({
              range,
              maxPages,
              message: `Range "${token}" is out of bounds (1-${maxPages})`,
            }),
          );
        }
        for (let page = start; page <= end; page += 1) {
          const zeroBased = page - 1;
          if (!seen.has(zeroBased)) {
            seen.add(zeroBased);
            indices.push(zeroBased);
          }
        }
      } else {
        const page = Number(token);
        if (!Number.isInteger(page) || page < 1 || page > maxPages) {
          return Effect.fail(
            new InvalidPageRangeError({
              range,
              maxPages,
              message: `Page "${token}" is out of bounds (1-${maxPages})`,
            }),
          );
        }
        const zeroBased = page - 1;
        if (!seen.has(zeroBased)) {
          seen.add(zeroBased);
          indices.push(zeroBased);
        }
      }
    }

    return Effect.succeed(indices);
  });
}

/**
 * Formats 1-based page numbers into a sorted, deduplicated compact range
 * string such as "1-3, 5".
 */
export function formatPageRange(pageNumbers: readonly number[]): string {
  const unique = Array.from(
    new Set(pageNumbers.filter((n) => Number.isInteger(n) && n >= 1)),
  ).sort((a, b) => a - b);

  if (unique.length === 0) {
    return "";
  }

  const segments: string[] = [];
  let start = unique[0]!;
  let prev = unique[0]!;

  for (let i = 1; i < unique.length; i += 1) {
    const current = unique[i]!;
    if (current === prev + 1) {
      prev = current;
      continue;
    }
    segments.push(start === prev ? `${start}` : `${start}-${prev}`);
    start = current;
    prev = current;
  }

  segments.push(start === prev ? `${start}` : `${start}-${prev}`);
  return segments.join(", ");
}

/**
 * Tolerantly extracts valid 1-based page numbers from a range input string
 * to keep thumbnail page highlights synchronized while editing.
 */
export function parseSelectedPages(
  range: string,
  maxPages: number | null,
): readonly number[] {
  const trimmed = range.trim();
  if (trimmed.length === 0) {
    return [];
  }

  const limit =
    maxPages !== null && maxPages > 0 ? maxPages : Number.MAX_SAFE_INTEGER;
  const selected = new Set<number>();

  for (const rawToken of trimmed.split(",")) {
    const token = rawToken.trim();
    if (token.length === 0) continue;

    if (token.includes("-")) {
      const parts = token.split("-");
      if (parts.length !== 2) continue;
      const start = Number(parts[0]?.trim());
      const end = Number(parts[1]?.trim());
      if (
        !Number.isInteger(start) ||
        !Number.isInteger(end) ||
        start < 1 ||
        end < start
      ) {
        continue;
      }
      const clampedEnd = Math.min(limit, end);
      for (let page = start; page <= clampedEnd; page += 1) {
        selected.add(page);
      }
      continue;
    }

    const page = Number(token);
    if (Number.isInteger(page) && page >= 1 && page <= limit) {
      selected.add(page);
    }
  }

  return Array.from(selected).sort((a, b) => a - b);
}

function escapeHtml(text: string): string {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function formatInlineMarkdown(raw: string): string {
  let out = escapeHtml(raw);
  out = out.replace(/`([^`]+)`/g, "<code>$1</code>");
  out = out.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
  out = out.replace(/\*([^*]+)\*/g, "<em>$1</em>");
  out = out.replace(/\[([^\]]+)\]\((https?:\/\/[^)]+)\)/g, '<a href="$2">$1</a>');
  return out;
}

export function markdownToHtml(markdown: string, title = "Document"): string {
  const lines = markdown.replace(/\r\n/g, "\n").split("\n");
  const blocks: string[] = [];
  let inCodeBlock = false;
  let codeBuffer: string[] = [];
  let listItems: string[] = [];

  const flushList = () => {
    if (listItems.length > 0) {
      blocks.push(`<ul>${listItems.join("")}</ul>`);
      listItems = [];
    }
  };

  for (const line of lines) {
    if (line.trim().startsWith("```")) {
      flushList();
      if (inCodeBlock) {
        blocks.push(`<pre><code>${escapeHtml(codeBuffer.join("\n"))}</code></pre>`);
        codeBuffer = [];
        inCodeBlock = false;
      } else {
        inCodeBlock = true;
      }
      continue;
    }

    if (inCodeBlock) {
      codeBuffer.push(line);
      continue;
    }

    const trimmed = line.trim();
    if (trimmed.length === 0) {
      flushList();
      continue;
    }

    const headingMatch = /^(#{1,6})\s+(.*)$/.exec(trimmed);
    if (headingMatch) {
      flushList();
      const level = headingMatch[1]?.length ?? 1;
      const text = headingMatch[2] ?? "";
      blocks.push(`<h${level}>${formatInlineMarkdown(text)}</h${level}>`);
      continue;
    }

    if (trimmed.startsWith("> ")) {
      flushList();
      blocks.push(
        `<blockquote>${formatInlineMarkdown(trimmed.slice(2))}</blockquote>`,
      );
      continue;
    }

    if (/^[-*]\s+/.test(trimmed)) {
      listItems.push(
        `<li>${formatInlineMarkdown(trimmed.replace(/^[-*]\s+/, ""))}</li>`,
      );
      continue;
    }

    flushList();
    blocks.push(`<p>${formatInlineMarkdown(trimmed)}</p>`);
  }

  flushList();
  if (inCodeBlock && codeBuffer.length > 0) {
    blocks.push(`<pre><code>${escapeHtml(codeBuffer.join("\n"))}</code></pre>`);
  }

  return wrapPrintableHtml(blocks.join("\n"), title);
}

function wrapPrintableHtml(bodyHtml: string, title = "Document"): string {
  if (/<html[\s>]/i.test(bodyHtml)) {
    return bodyHtml;
  }
  return `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(title)}</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; color: #18191a; line-height: 1.6; padding: 32px; max-width: 720px; margin: 0 auto; }
    h1, h2, h3, h4, h5, h6 { margin-top: 1.4em; margin-bottom: 0.5em; line-height: 1.25; }
    p { margin: 0.75em 0; }
    code { font-family: ui-monospace, Menlo, monospace; background: #f3f2ee; padding: 2px 5px; border-radius: 4px; font-size: 0.9em; }
    pre { background: #f3f2ee; padding: 14px; border-radius: 8px; overflow-x: auto; }
    pre code { background: transparent; padding: 0; }
    blockquote { border-left: 3px solid #999; margin: 1em 0; padding-left: 14px; color: #555; }
    ul { padding-left: 22px; }
    a { color: #2b59c3; }
  </style>
</head>
<body>
${bodyHtml}
</body>
</html>`;
}

function toSaveFormat(format: ImageOutputFormat): SaveFormat {
  switch (format) {
    case "jpeg":
      return SaveFormat.JPEG;
    case "png":
      return SaveFormat.PNG;
    case "webp":
      return SaveFormat.WEBP;
  }
}

function imageMimeType(format: ImageOutputFormat): string {
  switch (format) {
    case "jpeg":
      return "image/jpeg";
    case "png":
      return "image/png";
    case "webp":
      return "image/webp";
  }
}

function imageExtension(format: ImageOutputFormat): string {
  return format === "jpeg" ? "jpg" : format;
}

function clampQuality(quality: number | undefined): number {
  if (quality === undefined || !Number.isFinite(quality)) {
    return 0.85;
  }
  const normalized = quality > 1 ? quality / 100 : quality;
  return Math.min(1, Math.max(0, normalized));
}

function mapFsToPdfError(
  operation: string,
  error: FileSystemError,
): PdfEngineError {
  return new PdfEngineError({
    operation,
    message: error.message,
    cause: error,
  });
}

function readAsciiRange(
  bytes: Uint8Array,
  start: number,
  length: number,
): string {
  const end = Math.min(bytes.length, start + length);
  let out = "";
  for (let i = start; i < end; i += 1) {
    const code = bytes[i] ?? 0;
    if (code === 0) break;
    if (code >= 32 && code <= 126) {
      out += String.fromCharCode(code);
    }
  }
  return out.trim();
}

export function inspectImageBytesMetadata(
  bytes: Uint8Array,
  nameOrUri: string,
): ImageMetadataSummary {
  const tags: DetectedExifTag[] = [];
  let hasGps = false;

  // JPEG SOI marker (0xFF 0xD8)
  if (bytes.length >= 4 && bytes[0] === 0xff && bytes[1] === 0xd8) {
    let offset = 2;
    while (offset + 4 < bytes.length) {
      if (bytes[offset] !== 0xff) {
        break;
      }
      const marker = bytes[offset + 1] ?? 0;
      if (marker === 0xda || marker === 0xd9) {
        break;
      }
      const segmentLength =
        ((bytes[offset + 2] ?? 0) << 8) | (bytes[offset + 3] ?? 0);
      if (segmentLength < 2 || offset + 2 + segmentLength > bytes.length) {
        break;
      }

      if (marker === 0xe1) {
        const header = readAsciiRange(bytes, offset + 4, 6);
        if (header === "Exif") {
          tags.push({ key: "EXIF Segment", value: "APP1 Present" });
          const tiffStart = offset + 10;
          if (tiffStart + 8 < bytes.length) {
            const littleEndian =
              bytes[tiffStart] === 0x49 && bytes[tiffStart + 1] === 0x49;
            const readU16 = (pos: number): number =>
              littleEndian
                ? (bytes[pos] ?? 0) | ((bytes[pos + 1] ?? 0) << 8)
                : ((bytes[pos] ?? 0) << 8) | (bytes[pos + 1] ?? 0);
            const readU32 = (pos: number): number =>
              littleEndian
                ? ((bytes[pos] ?? 0) |
                    ((bytes[pos + 1] ?? 0) << 8) |
                    ((bytes[pos + 2] ?? 0) << 16) |
                    ((bytes[pos + 3] ?? 0) << 24)) >>>
                  0
                : (((bytes[pos] ?? 0) << 24) |
                    ((bytes[pos + 1] ?? 0) << 16) |
                    ((bytes[pos + 2] ?? 0) << 8) |
                    (bytes[pos + 3] ?? 0)) >>>
                  0;

            const ifd0Offset = readU32(tiffStart + 4);
            const ifd0Start = tiffStart + ifd0Offset;
            if (ifd0Start + 2 < bytes.length) {
              const entryCount = Math.min(64, readU16(ifd0Start));
              for (let i = 0; i < entryCount; i += 1) {
                const entryPos = ifd0Start + 2 + i * 12;
                if (entryPos + 12 > bytes.length) break;
                const tagId = readU16(entryPos);
                const count = readU32(entryPos + 4);
                const valueOrOffset = readU32(entryPos + 8);
                if (tagId === 0x8825) {
                  hasGps = true;
                  tags.push({ key: "GPS Location", value: "Embedded IFD" });
                } else if (
                  tagId === 0x010f ||
                  tagId === 0x0110 ||
                  tagId === 0x0131 ||
                  tagId === 0x0132
                ) {
                  const textPos =
                    count <= 4 ? entryPos + 8 : tiffStart + valueOrOffset;
                  if (textPos >= 0 && textPos < bytes.length) {
                    const textVal = readAsciiRange(
                      bytes,
                      textPos,
                      Math.min(count, 48),
                    );
                    if (textVal.length > 0) {
                      const label =
                        tagId === 0x010f
                          ? "Camera Make"
                          : tagId === 0x0110
                            ? "Camera Model"
                            : tagId === 0x0131
                              ? "Software"
                              : "Timestamp";
                      tags.push({ key: label, value: textVal });
                    }
                  }
                }
              }
            }
          }
        } else if (readAsciiRange(bytes, offset + 4, 16).includes("http://")) {
          tags.push({ key: "XMP Metadata", value: "APP1 Packet" });
        }
      } else if (marker === 0xe2) {
        tags.push({ key: "ICC Profile", value: "APP2 Embedded" });
      }

      offset += 2 + segmentLength;
    }

    return {
      hasMetadata: tags.length > 0,
      hasGps,
      formatLabel: "JPEG",
      tags,
    };
  }

  // PNG signature: 89 50 4E 47 0D 0A 1A 0A
  if (
    bytes.length > 16 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47
  ) {
    let offset = 8;
    while (offset + 8 < bytes.length) {
      const length =
        (((bytes[offset] ?? 0) << 24) |
          ((bytes[offset + 1] ?? 0) << 16) |
          ((bytes[offset + 2] ?? 0) << 8) |
          (bytes[offset + 3] ?? 0)) >>>
        0;
      const chunkType = readAsciiRange(bytes, offset + 4, 4);
      if (
        chunkType === "tEXt" ||
        chunkType === "iTXt" ||
        chunkType === "zTXt" ||
        chunkType === "eXIf" ||
        chunkType === "tIME"
      ) {
        tags.push({ key: `PNG ${chunkType}`, value: `${length} B chunk` });
      }
      if (chunkType === "IEND" || offset + 12 + length > bytes.length) {
        break;
      }
      offset += 12 + length;
    }

    return {
      hasMetadata: tags.length > 0,
      hasGps: false,
      formatLabel: "PNG",
      tags,
    };
  }

  const ext = extractExtension(nameOrUri).toUpperCase();
  return {
    hasMetadata: false,
    hasGps: false,
    formatLabel: ext || "IMAGE",
    tags: [],
  };
}

const CRC32_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i += 1) {
    c = (CRC32_TABLE[(c ^ (bytes[i] ?? 0)) & 0xff] ?? 0) ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function adler32(bytes: Uint8Array): number {
  let a = 1;
  let b = 0;
  const MOD = 65521;
  for (let i = 0; i < bytes.length; i += 1) {
    a = (a + (bytes[i] ?? 0)) % MOD;
    b = (b + a) % MOD;
  }
  return ((b << 16) | a) >>> 0;
}

function writeU32BE(target: Uint8Array, offset: number, value: number): void {
  target[offset] = (value >>> 24) & 0xff;
  target[offset + 1] = (value >>> 16) & 0xff;
  target[offset + 2] = (value >>> 8) & 0xff;
  target[offset + 3] = value & 0xff;
}

function makePngChunk(type: string, data: Uint8Array): Uint8Array {
  const chunk = new Uint8Array(12 + data.length);
  writeU32BE(chunk, 0, data.length);
  chunk[4] = type.charCodeAt(0);
  chunk[5] = type.charCodeAt(1);
  chunk[6] = type.charCodeAt(2);
  chunk[7] = type.charCodeAt(3);
  chunk.set(data, 8);
  const crcInput = chunk.subarray(4, 8 + data.length);
  writeU32BE(chunk, 8 + data.length, crc32(crcInput));
  return chunk;
}

function zlibStore(raw: Uint8Array): Uint8Array {
  const maxBlock = 65535;
  const blockCount = Math.max(1, Math.ceil(raw.length / maxBlock));
  const out = new Uint8Array(2 + blockCount * 5 + raw.length + 4);
  let pos = 0;
  // zlib header (CM=8 deflate, CINFO=7, FCHECK so 0x7801 % 31 === 0)
  out[pos++] = 0x78;
  out[pos++] = 0x01;

  let offset = 0;
  for (let b = 0; b < blockCount; b += 1) {
    const len = Math.min(maxBlock, raw.length - offset);
    const isFinal = b === blockCount - 1 ? 1 : 0;
    out[pos++] = isFinal;
    out[pos++] = len & 0xff;
    out[pos++] = (len >>> 8) & 0xff;
    const nlen = (~len) & 0xffff;
    out[pos++] = nlen & 0xff;
    out[pos++] = (nlen >>> 8) & 0xff;
    out.set(raw.subarray(offset, offset + len), pos);
    pos += len;
    offset += len;
  }

  writeU32BE(out, pos, adler32(raw));
  return out;
}

export function encodeQrMatrixToPng(
  modules: { readonly size: number; get(row: number, col: number): number },
  targetSize: number,
  marginModules = 2,
): { readonly bytes: Uint8Array; readonly dimension: number } {
  const totalModules = modules.size + marginModules * 2;
  const scale = Math.max(1, Math.floor(targetSize / totalModules));
  const dimension = totalModules * scale;

  // Grayscale 8-bit PNG (color type 0): 1 filter byte + `dimension` pixel bytes per row
  const stride = 1 + dimension;
  const scanlines = new Uint8Array(stride * dimension);
  scanlines.fill(255);

  for (let y = 0; y < dimension; y += 1) {
    const rowOffset = y * stride;
    scanlines[rowOffset] = 0; // filter None
    const modRow = Math.floor(y / scale) - marginModules;
    if (modRow < 0 || modRow >= modules.size) continue;

    for (let x = 0; x < dimension; x += 1) {
      const modCol = Math.floor(x / scale) - marginModules;
      if (
        modCol >= 0 &&
        modCol < modules.size &&
        modules.get(modRow, modCol) !== 0
      ) {
        scanlines[rowOffset + 1 + x] = 0;
      }
    }
  }

  const ihdr = new Uint8Array(13);
  writeU32BE(ihdr, 0, dimension);
  writeU32BE(ihdr, 4, dimension);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 0; // color type: grayscale
  ihdr[10] = 0; // compression
  ihdr[11] = 0; // filter
  ihdr[12] = 0; // interlace

  const signature = new Uint8Array([
    0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
  ]);
  const ihdrChunk = makePngChunk("IHDR", ihdr);
  const idatChunk = makePngChunk("IDAT", zlibStore(scanlines));
  const iendChunk = makePngChunk("IEND", new Uint8Array(0));

  const png = new Uint8Array(
    signature.length + ihdrChunk.length + idatChunk.length + iendChunk.length,
  );
  let cursor = 0;
  png.set(signature, cursor);
  cursor += signature.length;
  png.set(ihdrChunk, cursor);
  cursor += ihdrChunk.length;
  png.set(idatChunk, cursor);
  cursor += idatChunk.length;
  png.set(iendChunk, cursor);

  return { bytes: png, dimension };
}

export const EnginesLive: Layer.Layer<EnginesService, never, FileSystemService> =
  Layer.effect(
    EnginesService,
    Effect.gen(function* () {
      const fs = yield* FileSystemService;

      const writePdfBytes = (
        bytes: Uint8Array,
        fileName: string,
        operation: string,
        pageCount: number,
      ): Effect.Effect<EngineOutput, PdfEngineError> =>
        Effect.gen(function* () {
          const uri = yield* fs
            .createTempFileUri(fileName)
            .pipe(Effect.mapError((e) => mapFsToPdfError(operation, e)));
          const writtenUri = yield* fs
            .writeBytes(uri, bytes)
            .pipe(Effect.mapError((e) => mapFsToPdfError(operation, e)));
          return {
            uri: writtenUri,
            name: fileName,
            size: bytes.byteLength,
            mimeType: "application/pdf",
            pageCount,
          };
        });

      const manipulateImageImpl = (
        uri: string,
        options: ImageManipulationOptions,
      ): Effect.Effect<EngineOutput, ImageEngineError> =>
        Effect.gen(function* () {
          const format: ImageOutputFormat = options.format ?? "jpeg";
          const compress = clampQuality(options.quality);

          const saved = yield* Effect.tryPromise({
            try: async () => {
              let resolvedCrop: ImageCropRect | undefined = options.crop
                ? sanitizeCropRect(
                    options.crop,
                    options.sourceWidth,
                    options.sourceHeight,
                  )
                : undefined;

              let probedWidth = options.sourceWidth ?? 0;
              let probedHeight = options.sourceHeight ?? 0;
              const needsMaxScale =
                options.resize === undefined &&
                options.maxDimension !== undefined &&
                options.maxDimension > 0;

              if (resolvedCrop !== undefined || needsMaxScale) {
                const probeContext = ImageManipulator.manipulate(uri);
                const probeRef = await probeContext.renderAsync();
                const actualW = probeRef.width;
                const actualH = probeRef.height;
                probeRef.release?.();
                probeContext.release?.();

                if (actualW > 0 && actualH > 0) {
                  probedWidth = actualW;
                  probedHeight = actualH;
                  if (resolvedCrop !== undefined) {
                    if (
                      options.sourceWidth !== undefined &&
                      options.sourceHeight !== undefined &&
                      options.sourceWidth > 0 &&
                      options.sourceHeight > 0 &&
                      (options.sourceWidth !== actualW ||
                        options.sourceHeight !== actualH)
                    ) {
                      resolvedCrop = mapPreviewCropToSourcePixels({
                        cropBox: resolvedCrop,
                        renderedWidth: options.sourceWidth,
                        renderedHeight: options.sourceHeight,
                        naturalWidth: actualW,
                        naturalHeight: actualH,
                      });
                    } else {
                      resolvedCrop = sanitizeCropRect(
                        resolvedCrop,
                        actualW,
                        actualH,
                      );
                    }
                  }
                }
              }

              const effectiveWidth = resolvedCrop?.width ?? probedWidth;
              const effectiveHeight = resolvedCrop?.height ?? probedHeight;
              const effectiveResize =
                options.resize ??
                (needsMaxScale && options.maxDimension !== undefined
                  ? computeFitResizeDimensions(
                      effectiveWidth,
                      effectiveHeight,
                      options.maxDimension,
                    )
                  : undefined);

              const context = ImageManipulator.manipulate(uri);
              if (resolvedCrop !== undefined) {
                context.crop(resolvedCrop);
              }
              if (effectiveResize) {
                context.resize({
                  ...(effectiveResize.width !== undefined
                    ? { width: effectiveResize.width }
                    : {}),
                  ...(effectiveResize.height !== undefined
                    ? { height: effectiveResize.height }
                    : {}),
                });
              }
              if (options.rotate !== undefined && options.rotate !== 0) {
                context.rotate(options.rotate);
              }
              if (options.flip !== undefined) {
                context.flip(
                  options.flip === "horizontal"
                    ? FlipType.Horizontal
                    : FlipType.Vertical,
                );
              }

              const imageRef = await context.renderAsync();
              const result = await imageRef.saveAsync({
                format: toSaveFormat(format),
                compress,
              });
              imageRef.release?.();
              context.release?.();
              return result;
            },
            catch: (cause) =>
              new ImageEngineError({
                operation: "manipulateImage",
                message: `Image manipulation failed for ${uri}`,
                cause,
              }),
          });

          const ext = imageExtension(format);
          const name = options.outputName ?? `image-${Date.now()}.${ext}`;
          const targetUri = yield* fs.createTempFileUri(name).pipe(
            Effect.mapError(
              (cause) =>
                new ImageEngineError({
                  operation: "manipulateImage",
                  message: cause.message,
                  cause,
                }),
            ),
          );
          const copiedUri = yield* fs.copyFile(saved.uri, targetUri).pipe(
            Effect.mapError(
              (cause) =>
                new ImageEngineError({
                  operation: "manipulateImage",
                  message: cause.message,
                  cause,
                }),
            ),
          );
          const size = yield* fs.getFileSize(copiedUri).pipe(
            Effect.mapError(
              (cause) =>
                new ImageEngineError({
                  operation: "manipulateImage",
                  message: cause.message,
                  cause,
                }),
            ),
          );

          return {
            uri: copiedUri,
            name,
            size,
            mimeType: imageMimeType(format),
            width: saved.width,
            height: saved.height,
          };
        });

      return {
        mergePdfs: (uris, outputName) =>
          Effect.gen(function* () {
            if (uris.length < 2) {
              return yield* new PdfEngineError({
                operation: "mergePdfs",
                message: "At least two PDF files are required to merge",
              });
            }

            const mergedDoc = yield* Effect.tryPromise({
              try: () => PDFDocument.create(),
              catch: (cause) =>
                new PdfEngineError({
                  operation: "mergePdfs",
                  message: "Failed to initialize merged PDF document",
                  cause,
                }),
            });

            for (const uri of uris) {
              const bytes = yield* fs
                .readBytes(uri)
                .pipe(Effect.mapError((e) => mapFsToPdfError("mergePdfs", e)));
              yield* Effect.tryPromise({
                try: async () => {
                  const srcDoc = await PDFDocument.load(bytes, {
                    ignoreEncryption: true,
                  });
                  const pages = await mergedDoc.copyPages(
                    srcDoc,
                    srcDoc.getPageIndices(),
                  );
                  for (const page of pages) {
                    mergedDoc.addPage(page);
                  }
                },
                catch: (cause) =>
                  new PdfEngineError({
                    operation: "mergePdfs",
                    message: `Failed to merge PDF ${uri}: ${formatCauseMessage(cause)}`,
                    cause,
                  }),
              });
            }

            const outBytes = yield* Effect.tryPromise({
              try: () => mergedDoc.save(),
              catch: (cause) =>
                new PdfEngineError({
                  operation: "mergePdfs",
                  message: "Failed to serialize merged PDF",
                  cause,
                }),
            });

            return yield* writePdfBytes(
              outBytes,
              outputName ?? "merged.pdf",
              "mergePdfs",
              mergedDoc.getPageCount(),
            );
          }),

        splitPdf: (uri, pageRange, outputName) =>
          Effect.gen(function* () {
            const bytes = yield* fs
              .readBytes(uri)
              .pipe(Effect.mapError((e) => mapFsToPdfError("splitPdf", e)));

            const srcDoc = yield* Effect.tryPromise({
              try: () =>
                PDFDocument.load(bytes, { ignoreEncryption: true }),
              catch: (cause) =>
                new PdfEngineError({
                  operation: "splitPdf",
                  message: `Failed to load PDF ${uri}`,
                  cause,
                }),
            });

            const selectedIndices = yield* parsePageRange(
              pageRange,
              srcDoc.getPageCount(),
            );

            const outBytes = yield* Effect.tryPromise({
              try: async () => {
                const outDoc = await PDFDocument.create();
                const copied = await outDoc.copyPages(srcDoc, [
                  ...selectedIndices,
                ]);
                for (const page of copied) {
                  outDoc.addPage(page);
                }
                return await outDoc.save();
              },
              catch: (cause) =>
                new PdfEngineError({
                  operation: "splitPdf",
                  message: "Failed to extract pages from PDF",
                  cause,
                }),
            });

            return yield* writePdfBytes(
              outBytes,
              outputName ?? "extracted.pdf",
              "splitPdf",
              selectedIndices.length,
            );
          }),

        organizePdf: (uri, keptPageIndices, outputName) =>
          Effect.gen(function* () {
            const bytes = yield* fs
              .readBytes(uri)
              .pipe(Effect.mapError((e) => mapFsToPdfError("organizePdf", e)));

            const outBytes = yield* Effect.tryPromise({
              try: () => buildOrganizedPdfBytes(bytes, keptPageIndices),
              catch: (cause) =>
                new PdfEngineError({
                  operation: "organizePdf",
                  message:
                    cause instanceof Error
                      ? cause.message
                      : "Failed to organize PDF pages",
                  cause,
                }),
            });

            return yield* writePdfBytes(
              outBytes,
              outputName ?? "organized.pdf",
              "organizePdf",
              keptPageIndices.length,
            );
          }),

        rotatePdf: (uri, angle, pageIndices, outputName) =>
          Effect.gen(function* () {
            const bytes = yield* fs
              .readBytes(uri)
              .pipe(Effect.mapError((e) => mapFsToPdfError("rotatePdf", e)));

            const { outBytes, pageCount } = yield* Effect.tryPromise({
              try: async () => {
                const doc = await PDFDocument.load(bytes, {
                  ignoreEncryption: true,
                });
                const pages = doc.getPages();
                const targets = pageIndices ?? doc.getPageIndices();
                for (const idx of targets) {
                  const page = pages[idx];
                  if (!page) {
                    throw new Error(`Page index ${idx} is out of bounds`);
                  }
                  const currentAngle = page.getRotation().angle;
                  page.setRotation(degrees((currentAngle + angle) % 360));
                }
                return {
                  outBytes: await doc.save(),
                  pageCount: pages.length,
                };
              },
              catch: (cause) =>
                new PdfEngineError({
                  operation: "rotatePdf",
                  message: `Failed to rotate PDF ${uri}`,
                  cause,
                }),
            });

            return yield* writePdfBytes(
              outBytes,
              outputName ?? "rotated.pdf",
              "rotatePdf",
              pageCount,
            );
          }),

        imagesToPdf: (uris, options) =>
          Effect.gen(function* () {
            if (uris.length === 0) {
              return yield* new PdfEngineError({
                operation: "imagesToPdf",
                message: "At least one image is required to build a PDF",
              });
            }

            const preset: PdfPagePreset = options?.pageSize ?? "A4";
            const doc = yield* Effect.tryPromise({
              try: () => PDFDocument.create(),
              catch: (cause) =>
                new PdfEngineError({
                  operation: "imagesToPdf",
                  message: "Failed to create PDF document",
                  cause,
                }),
            });

            for (const uri of uris) {
              const ext = extractExtension(uri);
              let sourceUri = uri;
              let isPng = ext === "png";

              if (
                (ext !== "jpg" && ext !== "jpeg" && ext !== "png") ||
                (options?.maxDimension !== undefined && options.maxDimension > 0)
              ) {
                const targetFmt = ext === "png" ? "png" : "jpeg";
                const converted = yield* manipulateImageImpl(uri, {
                  format: targetFmt,
                  quality: 92,
                  ...(options?.maxDimension !== undefined
                    ? { maxDimension: options.maxDimension }
                    : {}),
                });
                sourceUri = converted.uri;
                isPng = targetFmt === "png";
              }

              const imageBytes = yield* fs
                .readBytes(sourceUri)
                .pipe(
                  Effect.mapError((e) => mapFsToPdfError("imagesToPdf", e)),
                );

              yield* Effect.tryPromise({
                try: async () => {
                  const embedded = isPng
                    ? await doc.embedPng(imageBytes)
                    : await doc.embedJpg(imageBytes);

                  if (preset === "Fit") {
                    const page = doc.addPage([embedded.width, embedded.height]);
                    page.drawImage(embedded, {
                      x: 0,
                      y: 0,
                      width: embedded.width,
                      height: embedded.height,
                    });
                    return;
                  }

                  const [pageW, pageH] =
                    preset === "Letter" ? PageSizes.Letter : PageSizes.A4;
                  const margin = 24;
                  const maxW = pageW - margin * 2;
                  const maxH = pageH - margin * 2;
                  const scale = Math.min(
                    maxW / embedded.width,
                    maxH / embedded.height,
                  );
                  const drawW = embedded.width * scale;
                  const drawH = embedded.height * scale;
                  const page = doc.addPage([pageW, pageH]);
                  page.drawImage(embedded, {
                    x: (pageW - drawW) / 2,
                    y: (pageH - drawH) / 2,
                    width: drawW,
                    height: drawH,
                  });
                },
                catch: (cause) =>
                  new PdfEngineError({
                    operation: "imagesToPdf",
                    message: `Failed to embed image ${uri} into PDF`,
                    cause,
                  }),
              });
            }

            const outBytes = yield* Effect.tryPromise({
              try: () => doc.save(),
              catch: (cause) =>
                new PdfEngineError({
                  operation: "imagesToPdf",
                  message: "Failed to serialize images PDF",
                  cause,
                }),
            });

            return yield* writePdfBytes(
              outBytes,
              options?.outputName ?? "images.pdf",
              "imagesToPdf",
              doc.getPageCount(),
            );
          }),

        pdfToImages: (uri, options) =>
          Effect.gen(function* () {
            const format = options?.format ?? "jpeg";
            const bytes = yield* fs
              .readBytes(uri)
              .pipe(Effect.mapError((e) => mapFsToPdfError("pdfToImages", e)));
            const pageCount = yield* Effect.tryPromise({
              try: async () => {
                const doc = await PDFDocument.load(bytes, {
                  ignoreEncryption: true,
                });
                return doc.getPageCount();
              },
              catch: (cause) =>
                new PdfEngineError({
                  operation: "pdfToImages",
                  message: `Failed to load PDF ${uri}`,
                  cause,
                }),
            });

            const fileKey = computePdfFileKey(uri, bytes.byteLength);
            const localUri = yield* ensureLocalReadablePdfUri(
              uri,
              fileKey,
              bytes,
            ).pipe(
              Effect.provideService(FileSystemService, fs),
              Effect.mapError(
                (cause) =>
                  new PdfEngineError({
                    operation: "pdfToImages",
                    message: cause.message,
                    cause,
                  }),
              ),
            );

            const targetWidth = Math.max(200, Math.round(options?.maxWidth ?? 1240));
            const outputs: EngineOutput[] = [];
            for (let i = 0; i < pageCount; i += 1) {
              const thumb = yield* Effect.tryPromise({
                try: () =>
                  UkitPdfRenderer.renderPageAsync(localUri, i, targetWidth),
                catch: (cause) =>
                  new PdfEngineError({
                    operation: "pdfToImages",
                    message: `Failed to render PDF page ${i + 1} for ${uri}: ${formatCauseMessage(cause)}`,
                    cause,
                  }),
              });
              const normalizedUri = normalizeFileUri(thumb.uri);

              if (format === "png") {
                const converted = yield* manipulateImageImpl(normalizedUri, {
                  format: "png",
                  quality: 100,
                  outputName: `page-${i + 1}.png`,
                });
                outputs.push(converted);
              } else {
                const fileName = `page-${i + 1}.jpg`;
                const targetUri = yield* fs
                  .createTempFileUri(fileName)
                  .pipe(
                    Effect.mapError((e) => mapFsToPdfError("pdfToImages", e)),
                  );
                const copiedUri = yield* fs
                  .copyFile(normalizedUri, targetUri)
                  .pipe(
                    Effect.mapError((e) => mapFsToPdfError("pdfToImages", e)),
                  );
                const size = yield* fs
                  .getFileSize(copiedUri)
                  .pipe(
                    Effect.mapError((e) => mapFsToPdfError("pdfToImages", e)),
                  );
                outputs.push({
                  uri: copiedUri,
                  name: fileName,
                  size,
                  mimeType: "image/jpeg",
                  width: thumb.width,
                  height: thumb.height,
                });
              }
            }

            return outputs;
          }),

        getPdfPageThumbnails: (uri, options) =>
          Effect.gen(function* () {
            const bytes = yield* fs
              .readBytes(uri)
              .pipe(
                Effect.mapError((e) =>
                  mapFsToPdfError("getPdfPageThumbnails", e),
                ),
              );
            const pageCount = yield* Effect.tryPromise({
              try: async () => {
                const doc = await PDFDocument.load(bytes, {
                  ignoreEncryption: true,
                });
                return doc.getPageCount();
              },
              catch: (cause) =>
                new PdfEngineError({
                  operation: "getPdfPageThumbnails",
                  message: `Failed to load PDF ${uri}`,
                  cause,
                }),
            });

            const fileKey = computePdfFileKey(uri, bytes.byteLength);
            const localUri = yield* ensureLocalReadablePdfUri(
              uri,
              fileKey,
              bytes,
            ).pipe(
              Effect.provideService(FileSystemService, fs),
              Effect.mapError(
                (cause) =>
                  new PdfEngineError({
                    operation: "getPdfPageThumbnails",
                    message: cause.message,
                    cause,
                  }),
              ),
            );

            const targetWidth = Math.max(64, Math.round(options?.maxWidth ?? 540));
            const indices = Array.from({ length: pageCount }, (_, i) => i);
            return yield* Effect.forEach(
              indices,
              (index) =>
                Effect.tryPromise({
                  try: () =>
                    UkitPdfRenderer.renderPageAsync(
                      localUri,
                      index,
                      targetWidth,
                    ),
                  catch: (cause) =>
                    new PdfEngineError({
                      operation: "getPdfPageThumbnails",
                      message: `Failed to render page ${index + 1} for ${uri}: ${formatCauseMessage(cause)}`,
                      cause,
                    }),
                }).pipe(
                  Effect.map((thumb) => ({
                    pageNumber: index + 1,
                    uri: normalizeFileUri(thumb.uri),
                    width: thumb.width,
                    height: thumb.height,
                  })),
                ),
              { concurrency: 3 },
            );
          }),

        manipulateImage: manipulateImageImpl,

        enhanceDocumentImage: (uri, preset, cropRect) =>
          Effect.gen(function* () {
            const presetConfig = (() => {
              switch (preset) {
                case "original":
                  return {
                    format: "jpeg" as const,
                    quality: 94,
                    prefix: "scan-original",
                    ext: "jpg",
                  };
                case "magic-color":
                  return {
                    format: "png" as const,
                    quality: 100,
                    prefix: "scan-magic",
                    ext: "png",
                  };
                case "bw-document":
                  return {
                    format: "jpeg" as const,
                    quality: 68,
                    prefix: "scan-bw",
                    ext: "jpg",
                  };
                case "grayscale":
                  return {
                    format: "jpeg" as const,
                    quality: 80,
                    prefix: "scan-gray",
                    ext: "jpg",
                  };
              }
            })();

            return yield* manipulateImageImpl(uri, {
              ...(cropRect !== undefined ? { crop: cropRect } : {}),
              format: presetConfig.format,
              quality: presetConfig.quality,
              outputName: `${presetConfig.prefix}-${Date.now()}.${presetConfig.ext}`,
            });
          }),

        watermarkPdf: (uri, options) =>
          Effect.gen(function* () {
            const watermarkText = options.text.trim();
            if (watermarkText.length === 0) {
              return yield* new PdfEngineError({
                operation: "watermarkPdf",
                message: "Watermark text cannot be empty",
              });
            }

            const bytes = yield* fs
              .readBytes(uri)
              .pipe(Effect.mapError((e) => mapFsToPdfError("watermarkPdf", e)));

            const opacity = Math.min(
              0.9,
              Math.max(0.05, options.opacity ?? 0.25),
            );
            const position: WatermarkPosition =
              options.position ?? "center-diagonal";

            const { outBytes, pageCount } = yield* Effect.tryPromise({
              try: async () => {
                const doc = await PDFDocument.load(bytes, {
                  ignoreEncryption: true,
                });
                const font = await doc.embedFont(StandardFonts.HelveticaBold);
                const pages = doc.getPages();

                for (const page of pages) {
                  const { width, height } = page.getSize();
                  const fontSize =
                    options.fontSize ??
                    (position === "center-diagonal"
                      ? Math.max(24, Math.min(56, Math.round(width * 0.08)))
                      : 16);
                  const textWidth = font.widthOfTextAtSize(
                    watermarkText,
                    fontSize,
                  );

                  if (position === "bottom-right") {
                    page.drawText(watermarkText, {
                      x: Math.max(20, width - textWidth - 24),
                      y: 24,
                      size: fontSize,
                      font,
                      color: rgb(0.45, 0.45, 0.45),
                      opacity,
                    });
                  } else {
                    const angleRad = (35 * Math.PI) / 180;
                    const cos = Math.cos(angleRad);
                    const sin = Math.sin(angleRad);
                    const centerX = width / 2 - (textWidth * cos) / 2;
                    const centerY = height / 2 - (textWidth * sin) / 2;
                    page.drawText(watermarkText, {
                      x: Math.max(16, centerX),
                      y: Math.max(16, centerY),
                      size: fontSize,
                      font,
                      color: rgb(0.45, 0.45, 0.45),
                      opacity,
                      rotate: degrees(35),
                    });
                  }
                }

                return {
                  outBytes: await doc.save(),
                  pageCount: pages.length,
                };
              },
              catch: (cause) =>
                new PdfEngineError({
                  operation: "watermarkPdf",
                  message: `Failed to apply watermark to PDF ${uri}`,
                  cause,
                }),
            });

            return yield* writePdfBytes(
              outBytes,
              options.outputName ?? "watermarked.pdf",
              "watermarkPdf",
              pageCount,
            );
          }),

        inspectImageMetadata: (uri, fileName) =>
          Effect.gen(function* () {
            const bytes = yield* fs.readBytes(uri).pipe(
              Effect.mapError(
                (cause) =>
                  new ImageEngineError({
                    operation: "inspectImageMetadata",
                    message: cause.message,
                    cause,
                  }),
              ),
            );
            return inspectImageBytesMetadata(bytes, fileName ?? uri);
          }),

        stripExifMetadata: (uri, options) =>
          Effect.gen(function* () {
            const detectedExt = extractExtension(uri).toLowerCase();
            const resolvedFormat: ImageOutputFormat =
              options?.format ??
              (detectedExt === "png"
                ? "png"
                : detectedExt === "webp"
                  ? "webp"
                  : "jpeg");
            const ext = imageExtension(resolvedFormat);
            return yield* manipulateImageImpl(uri, {
              format: resolvedFormat,
              quality: 95,
              outputName: options?.outputName ?? `clean-${Date.now()}.${ext}`,
            });
          }),

        markupToPdf: (input) =>
          Effect.gen(function* () {
            const html =
              input.format === "markdown"
                ? markdownToHtml(input.content, input.title)
                : wrapPrintableHtml(input.content, input.title);

            const printed = yield* Effect.tryPromise({
              try: () => Print.printToFileAsync({ html }),
              catch: (cause) =>
                new MarkupEngineError({
                  operation: "markupToPdf",
                  message: "Failed to render HTML/Markdown into PDF",
                  cause,
                }),
            });

            const name = input.outputName ?? "document.pdf";
            const targetUri = yield* fs.createTempFileUri(name).pipe(
              Effect.mapError(
                (cause) =>
                  new MarkupEngineError({
                    operation: "markupToPdf",
                    message: cause.message,
                    cause,
                  }),
              ),
            );
            const copiedUri = yield* fs.copyFile(printed.uri, targetUri).pipe(
              Effect.mapError(
                (cause) =>
                  new MarkupEngineError({
                    operation: "markupToPdf",
                    message: cause.message,
                    cause,
                  }),
              ),
            );
            const size = yield* fs.getFileSize(copiedUri).pipe(
              Effect.mapError(
                (cause) =>
                  new MarkupEngineError({
                    operation: "markupToPdf",
                    message: cause.message,
                    cause,
                  }),
              ),
            );

            return {
              uri: copiedUri,
              name,
              size,
              mimeType: "application/pdf",
              pageCount: printed.numberOfPages,
            };
          }),

        createZipArchive: (entries, outputName) =>
          Effect.gen(function* () {
            if (entries.length === 0) {
              return yield* new ArchiveEngineError({
                operation: "createZipArchive",
                message: "Select at least one file to compress into a ZIP archive",
              });
            }

            const zip = new JSZip();
            const usedNames = new Set<string>();

            for (const entry of entries) {
              const bytes = yield* fs.readBytes(entry.uri).pipe(
                Effect.mapError(
                  (cause) =>
                    new ArchiveEngineError({
                      operation: "createZipArchive",
                      message: cause.message,
                      cause,
                    }),
                ),
              );
              const uniqueName = deduplicateArchiveName(entry.name, usedNames);
              zip.file(uniqueName, bytes);
            }

            const archiveBytes = yield* Effect.tryPromise({
              try: () =>
                zip.generateAsync({
                  type: "uint8array",
                  compression: "DEFLATE",
                  compressionOptions: { level: 6 },
                }),
              catch: (cause) =>
                new ArchiveEngineError({
                  operation: "createZipArchive",
                  message: "Failed to compress files into ZIP archive",
                  cause,
                }),
            });

            const name = outputName ?? `archive-${Date.now()}.zip`;
            const targetUri = yield* fs.createTempFileUri(name).pipe(
              Effect.mapError(
                (cause) =>
                  new ArchiveEngineError({
                    operation: "createZipArchive",
                    message: cause.message,
                    cause,
                  }),
              ),
            );
            const writtenUri = yield* fs.writeBytes(targetUri, archiveBytes).pipe(
              Effect.mapError(
                (cause) =>
                  new ArchiveEngineError({
                    operation: "createZipArchive",
                    message: cause.message,
                    cause,
                  }),
              ),
            );

            return {
              uri: writtenUri,
              name,
              size: archiveBytes.byteLength,
              mimeType: "application/zip",
            };
          }),

        inspectZipArchive: (uri) =>
          Effect.gen(function* () {
            const bytes = yield* fs.readBytes(uri).pipe(
              Effect.mapError(
                (cause) =>
                  new ArchiveEngineError({
                    operation: "inspectZipArchive",
                    message: cause.message,
                    cause,
                  }),
              ),
            );

            return yield* Effect.tryPromise({
              try: async (): Promise<ZipInspectionResult> => {
                const zip = await JSZip.loadAsync(bytes);
                const entries: ZipEntryInfo[] = [];
                let totalUncompressedSize = 0;

                for (const [entryPath, zipObj] of Object.entries(zip.files)) {
                  if (zipObj.dir) continue;
                  const internalData = (
                    zipObj as unknown as {
                      _data?: {
                        uncompressedSize?: number;
                        compressedSize?: number;
                      };
                    }
                  )._data;
                  const uncompressedSize =
                    typeof internalData?.uncompressedSize === "number"
                      ? internalData.uncompressedSize
                      : 0;
                  const compressedSize =
                    typeof internalData?.compressedSize === "number"
                      ? internalData.compressedSize
                      : 0;
                  totalUncompressedSize += uncompressedSize;
                  entries.push({
                    name: entryPath,
                    uncompressedSize,
                    compressedSize,
                  });
                }

                return {
                  totalFiles: entries.length,
                  totalUncompressedSize,
                  entries,
                };
              },
              catch: (cause) =>
                new ArchiveEngineError({
                  operation: "inspectZipArchive",
                  message: `Invalid or unreadable ZIP archive: ${uri}`,
                  cause,
                }),
            });
          }),

        extractZipArchive: (uri) =>
          Effect.gen(function* () {
            const bytes = yield* fs.readBytes(uri).pipe(
              Effect.mapError(
                (cause) =>
                  new ArchiveEngineError({
                    operation: "extractZipArchive",
                    message: cause.message,
                    cause,
                  }),
              ),
            );

            const zip = yield* Effect.tryPromise({
              try: () => JSZip.loadAsync(bytes),
              catch: (cause) =>
                new ArchiveEngineError({
                  operation: "extractZipArchive",
                  message: `Failed to open ZIP archive ${uri}`,
                  cause,
                }),
            });

            const outputs: EngineOutput[] = [];
            const usedNames = new Set<string>();

            for (const [entryPath, zipObj] of Object.entries(zip.files)) {
              if (zipObj.dir) continue;
              const safeName = sanitizeExtractedEntryName(entryPath, usedNames);
              if (!safeName) {
                return yield* new ArchiveEngineError({
                  operation: "extractZipArchive",
                  message: `Unsafe archive entry path rejected: ${entryPath}`,
                });
              }

              const extractedBytes = yield* Effect.tryPromise({
                try: () => zipObj.async("uint8array"),
                catch: (cause) =>
                  new ArchiveEngineError({
                    operation: "extractZipArchive",
                    message: `Failed to extract archive entry ${entryPath}`,
                    cause,
                  }),
              });

              const targetUri = yield* fs.createTempFileUri(safeName).pipe(
                Effect.mapError(
                  (cause) =>
                    new ArchiveEngineError({
                      operation: "extractZipArchive",
                      message: cause.message,
                      cause,
                    }),
                ),
              );
              const writtenUri = yield* fs.writeBytes(targetUri, extractedBytes).pipe(
                Effect.mapError(
                  (cause) =>
                    new ArchiveEngineError({
                      operation: "extractZipArchive",
                      message: cause.message,
                      cause,
                    }),
                ),
              );
              const detected = detectFileType({ name: safeName });
              outputs.push({
                uri: writtenUri,
                name: safeName,
                size: extractedBytes.byteLength,
                mimeType: detected.mimeType,
              });
            }

            if (outputs.length === 0) {
              return yield* new ArchiveEngineError({
                operation: "extractZipArchive",
                message: "ZIP archive does not contain any extractable files",
              });
            }

            return outputs;
          }),

        generateQrCode: (options) =>
          Effect.gen(function* () {
            const content = options.content.trim();
            if (content.length === 0) {
              return yield* new QrEngineError({
                operation: "generateQrCode",
                message: "Enter text or a URL to generate a QR code",
              });
            }

            const format: QrOutputFormat = options.format ?? "png";
            const size = Math.min(1024, Math.max(128, options.size ?? 512));
            const errorCorrectionLevel: QrErrorCorrectionLevel =
              options.errorCorrectionLevel ?? "M";

            if (format === "svg") {
              const svgMarkup = yield* Effect.tryPromise({
                try: () =>
                  QRCode.toString(content, {
                    type: "svg",
                    width: size,
                    margin: 2,
                    errorCorrectionLevel,
                  }),
                catch: (cause) =>
                  new QrEngineError({
                    operation: "generateQrCode",
                    message: "Failed to generate SVG QR code",
                    cause,
                  }),
              });

              const name = options.outputName ?? `qr-${Date.now()}.svg`;
              const targetUri = yield* fs.createTempFileUri(name).pipe(
                Effect.mapError(
                  (cause) =>
                    new QrEngineError({
                      operation: "generateQrCode",
                      message: cause.message,
                      cause,
                    }),
                ),
              );
              const writtenUri = yield* fs.writeText(targetUri, svgMarkup).pipe(
                Effect.mapError(
                  (cause) =>
                    new QrEngineError({
                      operation: "generateQrCode",
                      message: cause.message,
                      cause,
                    }),
                ),
              );
              const fileSize = yield* fs.getFileSize(writtenUri).pipe(
                Effect.mapError(
                  (cause) =>
                    new QrEngineError({
                      operation: "generateQrCode",
                      message: cause.message,
                      cause,
                    }),
                ),
              );

              return {
                uri: writtenUri,
                name,
                size: fileSize,
                mimeType: "image/svg+xml",
                width: size,
                height: size,
              };
            }

            const pngData = yield* Effect.try({
              try: () => {
                const qr = QRCode.create(content, { errorCorrectionLevel });
                return encodeQrMatrixToPng(qr.modules, size, 2);
              },
              catch: (cause) =>
                new QrEngineError({
                  operation: "generateQrCode",
                  message: "Failed to encode PNG QR code",
                  cause,
                }),
            });

            const name = options.outputName ?? `qr-${Date.now()}.png`;
            const targetUri = yield* fs.createTempFileUri(name).pipe(
              Effect.mapError(
                (cause) =>
                  new QrEngineError({
                    operation: "generateQrCode",
                    message: cause.message,
                    cause,
                  }),
              ),
            );
            const writtenUri = yield* fs.writeBytes(targetUri, pngData.bytes).pipe(
              Effect.mapError(
                (cause) =>
                  new QrEngineError({
                    operation: "generateQrCode",
                    message: cause.message,
                    cause,
                  }),
              ),
            );

            return {
              uri: writtenUri,
              name,
              size: pngData.bytes.byteLength,
              mimeType: "image/png",
              width: pngData.dimension,
              height: pngData.dimension,
            };
          }),
      };
    }),
  );
