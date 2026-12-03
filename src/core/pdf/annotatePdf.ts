import { Effect } from "effect";
import {
  LineCapStyle,
  PDFDocument,
  StandardFonts,
  rgb,
} from "pdf-lib";
import { FileSystemService } from "../FileSystemLayer";

export interface NormalizedPoint {
  readonly x: number;
  readonly y: number;
}

export type PdfAnnotation =
  | {
      readonly id: string;
      readonly type: "text";
      readonly pageIndex: number;
      readonly x: number;
      readonly y: number;
      readonly text: string;
      readonly color: string;
      readonly fontSize: number;
    }
  | {
      readonly id: string;
      readonly type: "highlight";
      readonly pageIndex: number;
      readonly x: number;
      readonly y: number;
      readonly width: number;
      readonly height: number;
      readonly color: string;
    }
  | {
      readonly id: string;
      readonly type: "draw";
      readonly pageIndex: number;
      readonly points: readonly NormalizedPoint[];
      readonly color: string;
      readonly strokeWidth: number;
    }
  | {
      readonly id: string;
      readonly type: "shape";
      readonly pageIndex: number;
      readonly shapeKind: "rect" | "arrow";
      readonly x: number;
      readonly y: number;
      readonly width: number;
      readonly height: number;
      readonly color: string;
      readonly strokeWidth: number;
    }
  | {
      readonly id: string;
      readonly type: "image";
      readonly pageIndex: number;
      readonly x: number;
      readonly y: number;
      readonly width: number;
      readonly height: number;
      readonly uri: string;
    };

export interface AnnotatedPdfResult {
  readonly uri: string;
  readonly name: string;
  readonly size: number;
  readonly mimeType: "application/pdf";
  readonly pageCount: number;
}

function hexToPdfRgb(hex: string) {
  const clean = hex.replace("#", "").trim();
  const full =
    clean.length === 3
      ? clean
          .split("")
          .map((c) => `${c}${c}`)
          .join("")
      : clean.padEnd(6, "0").slice(0, 6);
  const r = Number.parseInt(full.slice(0, 2), 16) / 255;
  const g = Number.parseInt(full.slice(2, 4), 16) / 255;
  const b = Number.parseInt(full.slice(4, 6), 16) / 255;
  return rgb(
    Number.isFinite(r) ? r : 0,
    Number.isFinite(g) ? g : 0,
    Number.isFinite(b) ? b : 0,
  );
}

function isPngBytes(bytes: Uint8Array): boolean {
  return (
    bytes.length >= 4 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47
  );
}

/**
 * Pure `pdf-lib` burn-in helper that renders normalized (0..1) vector & raster
 * annotations onto their target PDF pages.
 */
export async function burnAnnotationsIntoPdfBytes(
  sourceBytes: Uint8Array,
  annotations: readonly PdfAnnotation[],
  resolveImageBytes?: (uri: string) => Promise<Uint8Array>,
  onProgress?: (progress: number) => void,
): Promise<{ readonly bytes: Uint8Array; readonly pageCount: number }> {
  onProgress?.(0.08);
  const pdfDoc = await PDFDocument.load(sourceBytes, {
    ignoreEncryption: true,
  });
  const pages = pdfDoc.getPages();
  const pageCount = pages.length;
  if (pageCount === 0) {
    throw new Error("Source PDF contains no pages.");
  }

  const font = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
  onProgress?.(0.2);

  const total = Math.max(1, annotations.length);
  for (let i = 0; i < annotations.length; i += 1) {
    const ann = annotations[i];
    if (!ann) continue;
    const page = pages[ann.pageIndex];
    if (!page) continue;

    const { width: w, height: h } = page.getSize();

    switch (ann.type) {
      case "text": {
        const trimmed = ann.text.trim();
        if (trimmed.length > 0) {
          const pdfFontSize = Math.max(8, Math.min(72, ann.fontSize));
          const pdfX = Math.max(0, Math.min(w - 12, ann.x * w));
          const pdfY = Math.max(8, Math.min(h - pdfFontSize, h - ann.y * h - pdfFontSize));
          page.drawText(trimmed, {
            x: pdfX,
            y: pdfY,
            size: pdfFontSize,
            font,
            color: hexToPdfRgb(ann.color),
          });
        }
        break;
      }

      case "highlight": {
        const rectW = Math.max(4, Math.abs(ann.width) * w);
        const rectH = Math.max(4, Math.abs(ann.height) * h);
        const startX = Math.min(ann.x, ann.x + ann.width) * w;
        const topY = Math.min(ann.y, ann.y + ann.height) * h;
        page.drawRectangle({
          x: startX,
          y: h - topY - rectH,
          width: rectW,
          height: rectH,
          color: hexToPdfRgb(ann.color),
          opacity: 0.35,
        });
        break;
      }

      case "draw": {
        if (ann.points.length >= 2) {
          const color = hexToPdfRgb(ann.color);
          const thickness = Math.max(1, Math.min(18, ann.strokeWidth));
          for (let p = 1; p < ann.points.length; p += 1) {
            const prev = ann.points[p - 1];
            const curr = ann.points[p];
            if (!prev || !curr) continue;
            page.drawLine({
              start: { x: prev.x * w, y: h - prev.y * h },
              end: { x: curr.x * w, y: h - curr.y * h },
              thickness,
              color,
              lineCap: LineCapStyle.Round,
            });
          }
        }
        break;
      }

      case "shape": {
        const color = hexToPdfRgb(ann.color);
        const borderWidth = Math.max(1.5, Math.min(14, ann.strokeWidth));
        if (ann.shapeKind === "rect") {
          const rectW = Math.max(6, Math.abs(ann.width) * w);
          const rectH = Math.max(6, Math.abs(ann.height) * h);
          const startX = Math.min(ann.x, ann.x + ann.width) * w;
          const topY = Math.min(ann.y, ann.y + ann.height) * h;
          page.drawRectangle({
            x: startX,
            y: h - topY - rectH,
            width: rectW,
            height: rectH,
            borderColor: color,
            borderWidth,
          });
        } else {
          const x1 = ann.x * w;
          const y1 = h - ann.y * h;
          const x2 = (ann.x + ann.width) * w;
          const y2 = h - (ann.y + ann.height) * h;
          page.drawLine({
            start: { x: x1, y: y1 },
            end: { x: x2, y: y2 },
            thickness: borderWidth,
            color,
            lineCap: LineCapStyle.Round,
          });
          const angle = Math.atan2(y2 - y1, x2 - x1);
          const headLen = Math.max(10, borderWidth * 3.5);
          const leftAngle = angle + Math.PI * 0.82;
          const rightAngle = angle - Math.PI * 0.82;
          page.drawLine({
            start: { x: x2, y: y2 },
            end: {
              x: x2 + Math.cos(leftAngle) * headLen,
              y: y2 + Math.sin(leftAngle) * headLen,
            },
            thickness: borderWidth,
            color,
            lineCap: LineCapStyle.Round,
          });
          page.drawLine({
            start: { x: x2, y: y2 },
            end: {
              x: x2 + Math.cos(rightAngle) * headLen,
              y: y2 + Math.sin(rightAngle) * headLen,
            },
            thickness: borderWidth,
            color,
            lineCap: LineCapStyle.Round,
          });
        }
        break;
      }

      case "image": {
        if (resolveImageBytes) {
          const imgBytes = await resolveImageBytes(ann.uri);
          const embedded = isPngBytes(imgBytes)
            ? await pdfDoc.embedPng(imgBytes)
            : await pdfDoc.embedJpg(imgBytes);
          const imgW = Math.max(16, ann.width * w);
          const imgH = Math.max(16, ann.height * h);
          page.drawImage(embedded, {
            x: ann.x * w,
            y: h - ann.y * h - imgH,
            width: imgW,
            height: imgH,
          });
        }
        break;
      }
    }

    onProgress?.(0.2 + ((i + 1) / total) * 0.68);
  }

  onProgress?.(0.92);
  const bytes = await pdfDoc.save();
  onProgress?.(0.98);
  return { bytes, pageCount };
}

/**
 * Reads `sourceUri`, burns all `annotations` onto their target pages using
 * `pdf-lib`, and writes the resulting PDF to `outputPath`.
 */
export function applyPdfAnnotations(
  sourceUri: string,
  annotations: readonly PdfAnnotation[],
  outputPath: string,
  onProgress?: (progress: number) => void,
): Effect.Effect<AnnotatedPdfResult, Error, FileSystemService> {
  return Effect.gen(function* () {
    const emit = (value: number) => {
      onProgress?.(Math.max(0, Math.min(1, value)));
    };

    emit(0.03);
    const fs = yield* FileSystemService;
    const sourceBytes = yield* fs
      .readBytes(sourceUri)
      .pipe(Effect.mapError((e) => new Error(e.message)));

    const { bytes: outBytes, pageCount } = yield* Effect.tryPromise({
      try: () =>
        burnAnnotationsIntoPdfBytes(
          sourceBytes,
          annotations,
          (uri) =>
            Effect.runPromise(
              fs
                .readBytes(uri)
                .pipe(Effect.mapError((e) => new Error(e.message))),
            ),
          emit,
        ),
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
      "annotated.pdf";

    return {
      uri: writtenUri,
      name: fileName,
      size,
      mimeType: "application/pdf",
      pageCount,
    };
  });
}
