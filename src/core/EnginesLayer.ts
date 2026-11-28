import { Context, Data, Effect, Layer } from "effect";
import { FlipType, ImageManipulator, SaveFormat } from "expo-image-manipulator";
import * as Print from "expo-print";
import { PDFDocument, PageSizes, degrees } from "pdf-lib";
import PdfThumbnail from "react-native-pdf-thumbnail";
import { extractExtension } from "../utils/mimeDetector";
import { FileSystemError, FileSystemService } from "./FileSystemLayer";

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
export type PdfPagePreset = "A4" | "Letter" | "Fit";
export type RotationDegrees = 90 | 180 | 270;

export interface ImageCropRect {
  readonly originX: number;
  readonly originY: number;
  readonly width: number;
  readonly height: number;
}

export interface ImageResizeOptions {
  readonly width?: number | undefined;
  readonly height?: number | undefined;
}

export interface ImageManipulationOptions {
  readonly quality?: number | undefined;
  readonly format?: ImageOutputFormat | undefined;
  readonly resize?: ImageResizeOptions | undefined;
  readonly crop?: ImageCropRect | undefined;
  readonly rotate?: number | undefined;
  readonly flip?: "horizontal" | "vertical" | undefined;
  readonly outputName?: string | undefined;
}

export interface ImagesToPdfOptions {
  readonly pageSize?: PdfPagePreset | undefined;
  readonly outputName?: string | undefined;
}

export interface PdfToImagesOptions {
  readonly format?: "jpeg" | "png" | undefined;
  readonly quality?: number | undefined;
  readonly maxWidth?: number | undefined;
  readonly maxHeight?: number | undefined;
}

export interface MarkupToPdfInput {
  readonly content: string;
  readonly format: "markdown" | "html";
  readonly title?: string | undefined;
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

  readonly rotatePdf: (
    uri: string,
    angle: RotationDegrees,
    pageIndices?: readonly number[] | undefined,
    outputName?: string | undefined,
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

  readonly manipulateImage: (
    uri: string,
    options: ImageManipulationOptions,
  ) => Effect.Effect<EngineOutput, ImageEngineError>;

  readonly markupToPdf: (
    input: MarkupToPdfInput,
  ) => Effect.Effect<EngineOutput, MarkupEngineError>;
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
              const context = ImageManipulator.manipulate(uri);
              if (options.crop) {
                context.crop(options.crop);
              }
              if (options.resize) {
                context.resize({
                  ...(options.resize.width !== undefined
                    ? { width: options.resize.width }
                    : {}),
                  ...(options.resize.height !== undefined
                    ? { height: options.resize.height }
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
              return await imageRef.saveAsync({
                format: toSaveFormat(format),
                compress,
              });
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
                  const srcDoc = await PDFDocument.load(bytes);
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
                    message: `Failed to merge PDF ${uri}`,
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
              try: () => PDFDocument.load(bytes),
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

        rotatePdf: (uri, angle, pageIndices, outputName) =>
          Effect.gen(function* () {
            const bytes = yield* fs
              .readBytes(uri)
              .pipe(Effect.mapError((e) => mapFsToPdfError("rotatePdf", e)));

            const { outBytes, pageCount } = yield* Effect.tryPromise({
              try: async () => {
                const doc = await PDFDocument.load(bytes);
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

              if (ext !== "jpg" && ext !== "jpeg" && ext !== "png") {
                const converted = yield* manipulateImageImpl(uri, {
                  format: "jpeg",
                  quality: 95,
                });
                sourceUri = converted.uri;
                isPng = false;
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
            const rawQuality = options?.quality ?? 90;
            const thumbQuality =
              rawQuality <= 1 ? Math.round(rawQuality * 100) : rawQuality;

            const thumbnails = yield* Effect.tryPromise({
              try: () =>
                PdfThumbnail.generateAllPages(uri, {
                  quality: Math.min(100, Math.max(0, Math.round(thumbQuality))),
                  ...(options?.maxWidth !== undefined
                    ? { maxWidth: options.maxWidth }
                    : {}),
                  ...(options?.maxHeight !== undefined
                    ? { maxHeight: options.maxHeight }
                    : {}),
                }),
              catch: (cause) =>
                new PdfEngineError({
                  operation: "pdfToImages",
                  message: `Failed to render PDF pages to images for ${uri}`,
                  cause,
                }),
            });

            const outputs: EngineOutput[] = [];
            for (let i = 0; i < thumbnails.length; i += 1) {
              const thumb = thumbnails[i];
              if (!thumb) continue;

              if (format === "png") {
                const converted = yield* manipulateImageImpl(thumb.uri, {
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
                  .copyFile(thumb.uri, targetUri)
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

        manipulateImage: manipulateImageImpl,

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
      };
    }),
  );
