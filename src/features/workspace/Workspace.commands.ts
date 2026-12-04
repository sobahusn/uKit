import { Command } from "effect/ui";
import { Effect, Schema } from "effect";
import { PDFDocument } from "pdf-lib";
import { setDownloadButtonState } from "../../components/ui/AnimatedDownloadButtonView";
import {
  computeAspectCropRect,
  type EngineOutput,
  EnginesService,
  sanitizeCropRect,
} from "../../core/EnginesLayer";
import {
  FileSystemService,
  resolveOutputFileName,
} from "../../core/FileSystemLayer";
import { triggerSuccessHaptic } from "../../core/Haptics";
import { HistoryService } from "../../core/HistoryLayer";
import { applyPdfAnnotations } from "../../core/pdf/annotatePdf";
import { compressPdf } from "../../core/pdf/compressPdf";
import {
  type GhostRedactReport,
  ghostRedactPdf,
} from "../../core/pdf/ghostRedact";
import {
  applyProofSeal,
  verifyProofSeal,
} from "../../core/pdf/proofSeal";
import { protectPdf } from "../../core/pdf/protectPdf";
import {
  computePdfFileKey,
  getCachedPdfThumbnail,
  registerActivePdfTargets,
  requestVisiblePdfThumbnails,
} from "../../core/pdf/pdfThumbnails";
import {
  publishWorkspaceProgress,
  resetWorkspaceProgress,
} from "../../core/ProgressBus";
import { refreshTempCacheMetrics } from "../../core/storage/cacheMetrics";
import { recordSuccessfulConversion } from "../../core/storage/supportMilestone";
import { type PickedFile, PickerService } from "../../core/PickerLayer";
import {
  DEFAULT_LOCAL_SETTINGS,
  resolveMaxDimensionPixels,
  resolveTargetSaveDirectory,
  SettingsService,
} from "../../core/SettingsLayer";
import { formatCauseMessage } from "../../utils/formatters";
import { detectFileType, extractExtension } from "../../utils/mimeDetector";
import {
  ActionIdSchema,
  ActionParamsSchema,
  type OutputFile,
  type PdfThumbnailItem,
  resolveLockedOutputExtension,
  type WorkspaceFile,
  WorkspaceFileSchema,
  WorkspaceMessage,
} from "./Workspace.schema";

export function mapPickedToWorkspaceFiles(
  picked: readonly PickedFile[],
): readonly WorkspaceFile[] {
  return picked.map((item, idx) => {
    const detected = detectFileType({
      name: item.name,
      uri: item.uri,
      mimeType: item.mimeType,
    });
    return {
      id: `${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 7)}`,
      uri: item.uri,
      name: item.name,
      size: item.size,
      mimeType: item.mimeType ?? detected.mimeType,
      category: detected.category,
      ...(item.width !== undefined ? { width: item.width } : {}),
      ...(item.height !== undefined ? { height: item.height } : {}),
    };
  });
}

function buildOutputName(
  sourceName: string,
  suffix: string,
  nextExt?: string,
): string {
  const dot = sourceName.lastIndexOf(".");
  const base = dot > 0 ? sourceName.slice(0, dot) : sourceName;
  const ext = nextExt ?? (dot > 0 ? sourceName.slice(dot + 1) : "bin");
  return `${base}-${suffix}.${ext}`;
}

export class PickDocumentsCommand extends Command.Service<PickDocumentsCommand>()(
  "workspace/PickDocuments",
  {
    args: { append: Schema.Boolean },
    success: WorkspaceMessage,
  },
) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const picker = yield* PickerService;
      return ({ append }) =>
        picker.pickDocuments({ multiple: true }).pipe(
          Effect.match({
            onSuccess: (picked) =>
              WorkspaceMessage.SucceededPickFiles({
                files: mapPickedToWorkspaceFiles(picked),
                append,
              }),
            onFailure: (error) =>
              error._tag === "PickerCanceledError"
                ? WorkspaceMessage.CanceledPickFiles()
                : WorkspaceMessage.FailedPickFiles({ reason: error.message }),
          }),
        );
    }),
  );
}

export class PickImagesCommand extends Command.Service<PickImagesCommand>()(
  "workspace/PickImages",
  {
    args: { append: Schema.Boolean },
    success: WorkspaceMessage,
  },
) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const picker = yield* PickerService;
      return ({ append }) =>
        picker.pickImages({ multiple: true, quality: 1 }).pipe(
          Effect.match({
            onSuccess: (picked) =>
              WorkspaceMessage.SucceededPickFiles({
                files: mapPickedToWorkspaceFiles(picked),
                append,
              }),
            onFailure: (error) =>
              error._tag === "PickerCanceledError"
                ? WorkspaceMessage.CanceledPickFiles()
                : WorkspaceMessage.FailedPickFiles({ reason: error.message }),
          }),
        );
    }),
  );
}

export class PickPdfStampImageCommand extends Command.Service<PickPdfStampImageCommand>()(
  "workspace/PickPdfStampImage",
  {
    args: { pageIndex: Schema.Number },
    success: WorkspaceMessage,
  },
) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const picker = yield* PickerService;
      return ({ pageIndex }) =>
        picker.pickImages({ multiple: false, quality: 0.9 }).pipe(
          Effect.match({
            onSuccess: (picked) => {
              const first = picked[0];
              if (!first) {
                return WorkspaceMessage.CanceledPickFiles();
              }
              const ratio =
                first.width && first.height && first.width > 0
                  ? Math.min(0.45, Math.max(0.12, 0.34 * (first.height / first.width)))
                  : 0.22;
              return WorkspaceMessage.AddedPdfAnnotation({
                annotation: {
                  id: `ann-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                  type: "image",
                  pageIndex,
                  x: 0.28,
                  y: 0.3,
                  width: 0.34,
                  height: ratio,
                  uri: first.uri,
                },
              });
            },
            onFailure: (error) =>
              error._tag === "PickerCanceledError"
                ? WorkspaceMessage.CanceledPickFiles()
                : WorkspaceMessage.FailedPickFiles({ reason: error.message }),
          }),
        );
    }),
  );
}

export class VerifyProofSealCommand extends Command.Service<VerifyProofSealCommand>()(
  "workspace/VerifyProofSeal",
  {
    args: { uri: Schema.String },
    success: WorkspaceMessage,
    mode: "switch",
  },
) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const fs = yield* FileSystemService;
      return ({ uri }) =>
        verifyProofSeal(uri).pipe(
          Effect.provideService(FileSystemService, fs),
          Effect.match({
            onSuccess: (result) =>
              WorkspaceMessage.LoadedProofSealVerification({ result }),
            onFailure: () =>
              WorkspaceMessage.LoadedProofSealVerification({ result: null }),
          }),
        );
    }),
  );
}

export class InspectPdfPagesCommand extends Command.Service<InspectPdfPagesCommand>()(
  "workspace/InspectPdfPages",
  {
    args: {
      uri: Schema.String,
      sources: Schema.optional(
        Schema.Array(
          Schema.Struct({
            uri: Schema.String,
            name: Schema.String,
          }),
        ),
      ),
    },
    success: WorkspaceMessage,
    mode: "switch",
  },
) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const fs = yield* FileSystemService;
      return ({ uri, sources }) =>
        Effect.gen(function* () {
          const targets =
            sources !== undefined && sources.length > 0
              ? sources
              : [{ uri, name: "" }];

          const combinedThumbnails: PdfThumbnailItem[] = [];
          const progressiveTargets: {
            readonly fileKey: string;
            readonly pdfBytes: Uint8Array;
            readonly pageCount: number;
            readonly pageOffset: number;
          }[] = [];
          let totalPages = 0;

          for (const target of targets) {
            const bytesOpt = yield* fs
              .readBytes(target.uri)
              .pipe(Effect.option);
            if (bytesOpt._tag === "None") {
              continue;
            }
            const bytes = bytesOpt.value;
            const fileKey = computePdfFileKey(target.uri, bytes.byteLength);

            const docPageCount = yield* Effect.tryPromise({
              try: async () => {
                const doc = await PDFDocument.load(bytes, {
                  ignoreEncryption: true,
                });
                return doc.getPageCount();
              },
              catch: () => 0,
            }).pipe(Effect.catch(() => Effect.succeed(0)));

            if (docPageCount <= 0) {
              continue;
            }

            const pageOffset = totalPages;

            for (let idx = 0; idx < docPageCount; idx += 1) {
              totalPages += 1;
              const cached = getCachedPdfThumbnail(fileKey, idx);
              combinedThumbnails.push({
                pageNumber: totalPages,
                uri: cached?.uri ?? null,
                width: cached?.width ?? 540,
                height: cached?.height ?? 720,
                loading: cached === undefined,
                ...(target.name.length > 0
                  ? {
                      sourceName: target.name,
                      sourcePageNumber: idx + 1,
                    }
                  : {}),
              });
            }

            progressiveTargets.push({
              fileKey,
              pdfBytes: bytes,
              pageCount: docPageCount,
              pageOffset,
            });
          }

          if (progressiveTargets.length > 0) {
            const inspectionId = `pdf-insp-${Date.now().toString(36)}`;
            registerActivePdfTargets(inspectionId, progressiveTargets);
            const initialVisible = Array.from(
              { length: Math.min(9, totalPages) },
              (_, i) => i + 1,
            );
            requestVisiblePdfThumbnails(initialVisible, 280);
          }

          return WorkspaceMessage.LoadedPdfPreview({
            pageCount: totalPages > 0 ? totalPages : null,
            thumbnails: combinedThumbnails,
          });
        });
    }),
  );
}

export class InspectExifCommand extends Command.Service<InspectExifCommand>()(
  "workspace/InspectExif",
  {
    args: { uri: Schema.String, fileName: Schema.String },
    success: WorkspaceMessage,
    mode: "switch",
  },
) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const engines = yield* EnginesService;
      return ({ uri, fileName }) =>
        engines.inspectImageMetadata(uri, fileName).pipe(
          Effect.match({
            onSuccess: (summary) =>
              WorkspaceMessage.LoadedExifSummary({
                summary: {
                  hasMetadata: summary.hasMetadata,
                  hasGps: summary.hasGps,
                  formatLabel: summary.formatLabel,
                  tags: [...summary.tags],
                },
              }),
            onFailure: () =>
              WorkspaceMessage.LoadedExifSummary({ summary: null }),
          }),
        );
    }),
  );
}

export class InspectZipCommand extends Command.Service<InspectZipCommand>()(
  "workspace/InspectZip",
  {
    args: { uri: Schema.String },
    success: WorkspaceMessage,
    mode: "switch",
  },
) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const engines = yield* EnginesService;
      return ({ uri }) =>
        engines.inspectZipArchive(uri).pipe(
          Effect.match({
            onSuccess: (summary) =>
              WorkspaceMessage.LoadedZipSummary({
                summary: {
                  totalFiles: summary.totalFiles,
                  totalUncompressedSize: summary.totalUncompressedSize,
                  entries: summary.entries.slice(0, 12).map((entry) => ({
                    name: entry.name,
                    uncompressedSize: entry.uncompressedSize,
                  })),
                },
              }),
            onFailure: () =>
              WorkspaceMessage.LoadedZipSummary({ summary: null }),
          }),
        );
    }),
  );
}

export class ProcessFilesCommand extends Command.Service<ProcessFilesCommand>()(
  "workspace/ProcessFiles",
  {
    args: {
      action: ActionIdSchema,
      files: Schema.Array(WorkspaceFileSchema),
      params: ActionParamsSchema,
      maxResolution: Schema.optional(
        Schema.Literals(["original", "2048", "1080"]),
      ),
      organizePageIndices: Schema.optional(Schema.Array(Schema.Number)),
    },
    success: WorkspaceMessage,
    mode: "switch",
  },
) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const engines = yield* EnginesService;
      const fs = yield* FileSystemService;
      const history = yield* HistoryService;

      return ({ action, files, params, maxResolution, organizePageIndices }) =>
        Effect.gen(function* () {
          resetWorkspaceProgress();
          publishWorkspaceProgress(0.05);
          const maxDimension = resolveMaxDimensionPixels(maxResolution);
          let rawOutputs: readonly EngineOutput[] = [];
          let ghostRedactReport: GhostRedactReport | null = null;
          const first = files[0];

          if (action === "qr-generate") {
            const out = yield* engines.generateQrCode({
              content: params.qrContent,
              format: params.qrFormat,
              size: 512,
              errorCorrectionLevel: "M",
            });
            rawOutputs = [out];
          } else {
            if (!first) {
              return yield* Effect.fail("No files selected for conversion.");
            }

            switch (action) {
              case "pdf-merge": {
                const out = yield* engines.mergePdfs(
                  files.map((f) => f.uri),
                  "ukit-merged.pdf",
                );
                rawOutputs = [out];
                break;
              }
              case "pdf-split": {
                const out = yield* engines.splitPdf(
                  first.uri,
                  params.splitPageRange,
                  buildOutputName(first.name, "split", "pdf"),
                );
                rawOutputs = [out];
                break;
              }
              case "organize-pdf": {
                const indices =
                  organizePageIndices && organizePageIndices.length > 0
                    ? organizePageIndices
                    : [0];
                const out = yield* engines.organizePdf(
                  first.uri,
                  indices,
                  buildOutputName(first.name, "organized", "pdf"),
                );
                rawOutputs = [out];
                break;
              }
              case "compress-pdf": {
                const outFileName = buildOutputName(
                  first.name,
                  "compressed",
                  "pdf",
                );
                const outputUri = yield* fs.createTempFileUri(outFileName);
                const out = yield* compressPdf(
                  first.uri,
                  params.pdfCompressionLevel,
                  outputUri,
                  (progress) => {
                    publishWorkspaceProgress(
                      Math.max(0.05, Math.min(0.96, progress)),
                    );
                  },
                ).pipe(Effect.provideService(FileSystemService, fs));
                rawOutputs = [out];
                break;
              }
              case "protect-pdf": {
                const outFileName = buildOutputName(
                  first.name,
                  "protected",
                  "pdf",
                );
                const outputUri = yield* fs.createTempFileUri(outFileName);
                const out = yield* protectPdf(
                  first.uri,
                  params.protectPassword,
                  outputUri,
                  (progress) => {
                    publishWorkspaceProgress(
                      Math.max(0.05, Math.min(0.96, progress)),
                    );
                  },
                ).pipe(Effect.provideService(FileSystemService, fs));
                rawOutputs = [out];
                break;
              }
              case "edit-pdf": {
                const outFileName = buildOutputName(
                  first.name,
                  "annotated",
                  "pdf",
                );
                const outputUri = yield* fs.createTempFileUri(outFileName);
                const out = yield* applyPdfAnnotations(
                  first.uri,
                  params.pdfAnnotations,
                  outputUri,
                  (progress) => {
                    publishWorkspaceProgress(
                      Math.max(0.05, Math.min(0.96, progress)),
                    );
                  },
                ).pipe(Effect.provideService(FileSystemService, fs));
                rawOutputs = [out];
                break;
              }
              case "ghost-redact": {
                const outFileName = buildOutputName(
                  first.name,
                  "redacted",
                  "pdf",
                );
                const outputUri = yield* fs.createTempFileUri(outFileName);
                const out = yield* ghostRedactPdf(
                  first.uri,
                  params.ghostRedactRegions,
                  {
                    stripMetadata: params.ghostRedactStripMetadata,
                    burnPagesMode: "redacted-only",
                  },
                  outputUri,
                  (progress) => {
                    publishWorkspaceProgress(
                      Math.max(0.05, Math.min(0.96, progress)),
                    );
                  },
                ).pipe(Effect.provideService(FileSystemService, fs));
                ghostRedactReport = out.report;
                rawOutputs = [out];
                break;
              }
              case "proof-seal": {
                const outFileName = buildOutputName(
                  first.name,
                  "sealed",
                  "pdf",
                );
                const outputUri = yield* fs.createTempFileUri(outFileName);
                const out = yield* applyProofSeal(
                  first.uri,
                  {
                    issuerName: params.proofSealIssuer,
                    corner: params.proofSealCorner,
                    stampAllPages: params.proofSealStampAllPages,
                  },
                  outputUri,
                  (progress) => {
                    publishWorkspaceProgress(
                      Math.max(0.05, Math.min(0.96, progress)),
                    );
                  },
                ).pipe(Effect.provideService(FileSystemService, fs));
                rawOutputs = [out];
                break;
              }
              case "pdf-rotate": {
                const out = yield* engines.rotatePdf(
                  first.uri,
                  params.rotateAngle,
                  undefined,
                  buildOutputName(first.name, `rot${params.rotateAngle}`, "pdf"),
                );
                rawOutputs = [out];
                break;
              }
              case "pdf-watermark": {
                const out = yield* engines.watermarkPdf(first.uri, {
                  text: params.watermarkText,
                  opacity: params.watermarkOpacity / 100,
                  position: params.watermarkPosition,
                  outputName: buildOutputName(first.name, "watermarked", "pdf"),
                });
                rawOutputs = [out];
                break;
              }
              case "pdf-to-images": {
                rawOutputs = yield* engines.pdfToImages(first.uri, {
                  format: params.pdfToImagesFormat,
                  quality: 90,
                });
                break;
              }
              case "images-to-pdf": {
                const out = yield* engines.imagesToPdf(
                  files.map((f) => f.uri),
                  {
                    pageSize: params.pdfPageSize,
                    ...(maxDimension !== undefined ? { maxDimension } : {}),
                    outputName: "ukit-images.pdf",
                  },
                );
                rawOutputs = [out];
                break;
              }
              case "image-compress": {
                const results: EngineOutput[] = [];
                for (let i = 0; i < files.length; i += 1) {
                  const file = files[i];
                  if (!file) continue;
                  const ext = extractExtension(file.name);
                  const format =
                    ext === "png" ? "png" : ext === "webp" ? "webp" : "jpeg";
                  const out = yield* engines.manipulateImage(file.uri, {
                    format,
                    quality: params.compressQuality,
                    ...(maxDimension !== undefined ? { maxDimension } : {}),
                    outputName: buildOutputName(
                      file.name,
                      `q${params.compressQuality}`,
                      format === "jpeg" ? "jpg" : format,
                    ),
                  });
                  results.push(out);
                  publishWorkspaceProgress(0.15 + 0.7 * ((i + 1) / files.length));
                }
                rawOutputs = results;
                break;
              }
              case "image-convert": {
                const results: EngineOutput[] = [];
                const ext =
                  params.convertFormat === "jpeg" ? "jpg" : params.convertFormat;
                for (let i = 0; i < files.length; i += 1) {
                  const file = files[i];
                  if (!file) continue;
                  const out = yield* engines.manipulateImage(file.uri, {
                    format: params.convertFormat,
                    quality: 90,
                    ...(maxDimension !== undefined ? { maxDimension } : {}),
                    outputName: buildOutputName(file.name, "converted", ext),
                  });
                  results.push(out);
                  publishWorkspaceProgress(0.15 + 0.7 * ((i + 1) / files.length));
                }
                rawOutputs = results;
                break;
              }
              case "image-resize-crop": {
                const parsedWidth = Number(params.resizeWidth.trim());
                const resize =
                  Number.isFinite(parsedWidth) && parsedWidth > 0
                    ? { width: Math.round(parsedWidth) }
                    : undefined;
                const srcWidth = params.cropSourceWidth ?? first.width;
                const srcHeight = params.cropSourceHeight ?? first.height;
                const customCrop =
                  params.customCropRect !== null
                    ? sanitizeCropRect(
                        params.customCropRect,
                        srcWidth,
                        srcHeight,
                      )
                    : undefined;
                const crop =
                  customCrop ??
                  computeAspectCropRect(
                    srcWidth,
                    srcHeight,
                    params.cropAspect,
                  );
                const out = yield* engines.manipulateImage(first.uri, {
                  format: "jpeg",
                  quality: 90,
                  ...(crop !== undefined ? { crop } : {}),
                  ...(srcWidth !== undefined ? { sourceWidth: srcWidth } : {}),
                  ...(srcHeight !== undefined
                    ? { sourceHeight: srcHeight }
                    : {}),
                  ...(resize !== undefined ? { resize } : {}),
                  outputName: buildOutputName(first.name, "edited", "jpg"),
                });
                rawOutputs = [out];
                break;
              }
              case "image-strip-exif": {
                const ext = extractExtension(first.name);
                const format =
                  ext === "png" ? "png" : ext === "webp" ? "webp" : "jpeg";
                const out = yield* engines.stripExifMetadata(first.uri, {
                  format,
                  outputName: buildOutputName(
                    first.name,
                    "no-exif",
                    format === "jpeg" ? "jpg" : format,
                  ),
                });
                rawOutputs = [out];
                break;
              }
              case "markup-to-pdf": {
                const text = yield* fs.readText(first.uri);
                const ext = extractExtension(first.name);
                const format =
                  ext === "html" || ext === "htm" ? "html" : "markdown";
                const out = yield* engines.markupToPdf({
                  content: text,
                  format,
                  title: first.name,
                  outputName: buildOutputName(first.name, "pdf", "pdf"),
                });
                rawOutputs = [out];
                break;
              }
              case "zip-compress": {
                const archiveName = resolveOutputFileName(
                  params.outputFileName,
                  "ukit-archive.zip",
                  "zip",
                );
                const out = yield* engines.createZipArchive(
                  files.map((f) => ({ uri: f.uri, name: f.name })),
                  archiveName,
                );
                rawOutputs = [out];
                break;
              }
              case "zip-extract": {
                rawOutputs = yield* engines.extractZipArchive(first.uri);
                break;
              }
            }
          }

          publishWorkspaceProgress(0.92);
          const lockedExt = resolveLockedOutputExtension(action, files, params);
          const mappedOutputs: readonly OutputFile[] = rawOutputs.map(
            (out, idx) => {
              const resolvedName =
                rawOutputs.length === 1 && params.outputFileName.trim().length > 0
                  ? resolveOutputFileName(
                      params.outputFileName,
                      out.name,
                      lockedExt,
                    )
                  : out.name;
              return {
                id: `${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 7)}`,
                uri: out.uri,
                name: resolvedName,
                size: out.size,
                mimeType: out.mimeType,
                savedUri: null,
              };
            },
          );

          const totalOutputBytes = mappedOutputs.reduce(
            (acc, item) => acc + item.size,
            0,
          );

          const now = Date.now();
          yield* history
            .addEntries(
              mappedOutputs.map((out) => ({
                id: out.id,
                name: out.name,
                uri: out.uri,
                size: out.size,
                mimeType: out.mimeType,
                extension:
                  extractExtension(out.name).toUpperCase() || "FILE",
                actionId: action,
                createdAt: now,
              })),
            )
            .pipe(Effect.ignore);

          yield* Effect.sync(() => {
            refreshTempCacheMetrics();
            recordSuccessfulConversion();
            void triggerSuccessHaptic();
          });

          return {
            outputs: mappedOutputs,
            totalOutputBytes,
            ghostRedactReport,
          };
        }).pipe(
          Effect.match({
            onSuccess: ({ outputs, totalOutputBytes, ghostRedactReport }) =>
              WorkspaceMessage.SucceededProcess({
                outputs,
                totalOutputBytes,
                ghostRedactReport,
              }),
            onFailure: (error) =>
              WorkspaceMessage.FailedProcess({
                reason: formatCauseMessage(
                  error,
                  "Conversion failed on device.",
                ),
              }),
          }),
        );
    }),
  );
}

export class ShareOutputCommand extends Command.Service<ShareOutputCommand>()(
  "workspace/ShareOutput",
  {
    args: { uri: Schema.String, mimeType: Schema.String },
    success: WorkspaceMessage,
  },
) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const fs = yield* FileSystemService;
      const settings = yield* SettingsService;
      return ({ uri, mimeType }) =>
        Effect.gen(function* () {
          yield* fs.shareFile(uri, {
            mimeType,
            dialogTitle: "Share uKit output",
          });
          const prefs = yield* settings.loadSettings.pipe(Effect.option);
          if (
            prefs._tag === "Some" &&
            prefs.value.autoDeleteTempAfterShare
          ) {
            yield* fs.deleteFile(uri).pipe(Effect.ignore);
          }
        }).pipe(
          Effect.match({
            onSuccess: () => WorkspaceMessage.SucceededShareOutput(),
            onFailure: (error) =>
              WorkspaceMessage.FailedShareOutput({ reason: error.message }),
          }),
        );
    }),
  );
}

export class SaveOutputCommand extends Command.Service<SaveOutputCommand>()(
  "workspace/SaveOutput",
  {
    args: {
      id: Schema.String,
      uri: Schema.String,
      name: Schema.String,
      mimeType: Schema.optional(Schema.String),
      targetDirUri: Schema.optional(Schema.NullOr(Schema.String)),
    },
    success: WorkspaceMessage,
  },
) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const fs = yield* FileSystemService;
      const settings = yield* SettingsService;
      return ({ id, uri, name, mimeType, targetDirUri }) =>
        Effect.sync(() => {
          setDownloadButtonState(id, { status: "downloading", progress: 0 });
        }).pipe(
          Effect.andThen(resolveTargetSaveDirectory(fs, settings, targetDirUri)),
          Effect.andThen((target) =>
            fs.saveToDevice(uri, name, target.uri, mimeType),
          ),
          Effect.match({
            onSuccess: (saved) => {
              setDownloadButtonState(id, { status: "completed", progress: 1 });
              return WorkspaceMessage.SucceededSaveOutput({
                id,
                savedUri: saved.uri,
              });
            },
            onFailure: (error) => {
              setDownloadButtonState(id, { status: "error", progress: 0 });
              return WorkspaceMessage.FailedSaveOutput({
                id,
                reason: error.message,
              });
            },
          }),
        );
    }),
  );
}

export class PickWorkspaceSaveDirectoryCommand extends Command.Service<PickWorkspaceSaveDirectoryCommand>()(
  "workspace/PickSaveDirectory",
  {
    success: WorkspaceMessage,
  },
) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const fs = yield* FileSystemService;
      const settings = yield* SettingsService;
      return () =>
        Effect.gen(function* () {
          const picked = yield* fs.pickDownloadDirectory;
          if (picked === null) {
            const current = yield* settings.loadSettings.pipe(
              Effect.orElseSucceed(() => DEFAULT_LOCAL_SETTINGS),
            );
            return WorkspaceMessage.SucceededUpdateSaveDirectory({
              uri: current.saveDirectoryUri,
              label: current.saveDirectoryLabel,
            });
          }
          const updated = yield* settings.setSaveDirectory(
            picked.uri,
            picked.label,
          );
          return WorkspaceMessage.SucceededUpdateSaveDirectory({
            uri: updated.saveDirectoryUri,
            label: updated.saveDirectoryLabel,
          });
        }).pipe(
          Effect.catch((error) =>
            Effect.succeed(
              WorkspaceMessage.FailedPickSaveDirectory({
                reason: error.message,
              }),
            ),
          ),
        );
    }),
  );
}

export class ResetWorkspaceSaveDirectoryCommand extends Command.Service<ResetWorkspaceSaveDirectoryCommand>()(
  "workspace/ResetSaveDirectory",
  {
    success: WorkspaceMessage,
  },
) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const settings = yield* SettingsService;
      return () =>
        settings.setSaveDirectory(null, null).pipe(
          Effect.match({
            onSuccess: (updated) =>
              WorkspaceMessage.SucceededUpdateSaveDirectory({
                uri: updated.saveDirectoryUri,
                label: updated.saveDirectoryLabel,
              }),
            onFailure: (error) =>
              WorkspaceMessage.FailedPickSaveDirectory({
                reason: error.message,
              }),
          }),
        );
    }),
  );
}
