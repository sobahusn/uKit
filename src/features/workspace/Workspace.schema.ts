import { UiSchema } from "effect/ui";
import { Schema } from "effect";
import {
  type PdfAnnotation,
} from "../../core/pdf/annotatePdf";
import {
  type RedactionBox,
} from "../../core/pdf/ghostRedact";
import {
  type PdfCompressionLevel,
  estimateCompressedPdfSize,
} from "../../core/pdf/compressPdf";
import { ThemeIdSchema } from "../../theme/themes";
import { formatBytes } from "../../utils/formatters";
import {
  extractExtension,
  type UkitActionId,
} from "../../utils/mimeDetector";

export const FileCategorySchema = Schema.Literals([
  "pdf",
  "image",
  "markup",
  "archive",
  "unsupported",
]);

export const ActionIdSchema = Schema.Literals([
  "pdf-merge",
  "pdf-split",
  "organize-pdf",
  "compress-pdf",
  "protect-pdf",
  "edit-pdf",
  "ghost-redact",
  "proof-seal",
  "pdf-rotate",
  "pdf-watermark",
  "pdf-to-images",
  "images-to-pdf",
  "image-compress",
  "image-convert",
  "image-resize-crop",
  "image-strip-exif",
  "markup-to-pdf",
  "zip-compress",
  "zip-extract",
  "qr-generate",
]);

export const ImageFormatSchema = Schema.Literals(["jpeg", "png", "webp"]);
export const PdfImageFormatSchema = Schema.Literals(["jpeg", "png"]);
export const RotateAngleSchema = Schema.Literals([90, 180, 270]);
export const PdfPageSizeSchema = Schema.Literals(["Fit", "A4", "Letter"]);
export const PdfCompressionLevelSchema = Schema.Literals([
  "light",
  "recommended",
  "extreme",
]);
export const PdfEditorToolSchema = Schema.Literals([
  "text",
  "highlight",
  "draw",
  "shape",
  "image",
]);
export const PdfEditorShapeKindSchema = Schema.Literals(["rect", "arrow"]);
export const PdfAnnotationSchema = Schema.declare(
  (input: unknown): input is PdfAnnotation =>
    typeof input === "object" && input !== null && "type" in input,
);
export const RedactionBoxSchema = Schema.declare(
  (input: unknown): input is RedactionBox =>
    typeof input === "object" && input !== null && "pageIndex" in input,
);
export const GhostRedactReportSchema = Schema.Struct({
  redactedRegionCount: Schema.Number,
  burnedPageCount: Schema.Number,
  strippedMetadataCount: Schema.Number,
});
export const ProofSealModeSchema = Schema.Literals(["seal", "verify"]);
export const ProofSealCornerSchema = Schema.Literals([
  "bottom-right",
  "bottom-left",
  "top-right",
]);
export const ProofSealVerificationSchema = Schema.Struct({
  status: Schema.Literals(["authentic", "tampered", "unsealed"]),
  recordedHash: Schema.NullOr(Schema.String),
  computedHash: Schema.NullOr(Schema.String),
  timestamp: Schema.NullOr(Schema.String),
  issuerName: Schema.NullOr(Schema.String),
  pageCount: Schema.Number,
});
export const CropAspectSchema = Schema.Literals(["free", "1:1", "4:3", "16:9"]);
export const WatermarkPositionSchema = Schema.Literals([
  "center-diagonal",
  "bottom-right",
]);
export const QrFormatSchema = Schema.Literals(["png", "svg"]);
export const WorkspaceStatusSchema = Schema.Literals([
  "idle",
  "configuring",
  "completed",
]);

export const WorkspaceFileSchema = Schema.Struct({
  id: Schema.String,
  uri: Schema.String,
  name: Schema.String,
  size: Schema.Number,
  mimeType: Schema.NullOr(Schema.String),
  category: FileCategorySchema,
  width: Schema.optional(Schema.Number),
  height: Schema.optional(Schema.Number),
});
export type WorkspaceFile = typeof WorkspaceFileSchema.Type;

export const OutputFileSchema = Schema.Struct({
  id: Schema.String,
  uri: Schema.String,
  name: Schema.String,
  size: Schema.Number,
  mimeType: Schema.String,
  savedUri: Schema.NullOr(Schema.String),
});
export type OutputFile = typeof OutputFileSchema.Type;

export const ExifTagSchema = Schema.Struct({
  key: Schema.String,
  value: Schema.String,
});

export const ExifSummarySchema = Schema.Struct({
  hasMetadata: Schema.Boolean,
  hasGps: Schema.Boolean,
  formatLabel: Schema.String,
  tags: Schema.Array(ExifTagSchema),
});
export type ExifSummary = typeof ExifSummarySchema.Type;

export const ZipEntrySchema = Schema.Struct({
  name: Schema.String,
  uncompressedSize: Schema.Number,
});

export const ZipSummarySchema = Schema.Struct({
  totalFiles: Schema.Number,
  totalUncompressedSize: Schema.Number,
  entries: Schema.Array(ZipEntrySchema),
});
export type ZipSummary = typeof ZipSummarySchema.Type;

export const PdfThumbnailItemSchema = Schema.Struct({
  pageNumber: Schema.Number,
  uri: Schema.NullOr(Schema.String),
  width: Schema.Number,
  height: Schema.Number,
  loading: Schema.optional(Schema.Boolean),
  renderError: Schema.optional(Schema.NullOr(Schema.String)),
  sourceName: Schema.optional(Schema.String),
  sourcePageNumber: Schema.optional(Schema.Number),
});
export type PdfThumbnailItem = typeof PdfThumbnailItemSchema.Type;

export const OrganizePageItemSchema = Schema.Struct({
  pageIndex: Schema.Number,
  pageNumber: Schema.Number,
  uri: Schema.NullOr(Schema.String),
  width: Schema.Number,
  height: Schema.Number,
  loading: Schema.optional(Schema.Boolean),
  renderError: Schema.optional(Schema.NullOr(Schema.String)),
  kept: Schema.Boolean,
});
export type OrganizePageItem = typeof OrganizePageItemSchema.Type;

export const ImageCropRectSchema = Schema.Struct({
  originX: Schema.Number,
  originY: Schema.Number,
  width: Schema.Number,
  height: Schema.Number,
});
export type ImageCropRectType = typeof ImageCropRectSchema.Type;

export const ActionParamsSchema = Schema.Struct({
  compressQuality: Schema.Number,
  convertFormat: ImageFormatSchema,
  splitPageRange: Schema.String,
  rotateAngle: RotateAngleSchema,
  pdfPageSize: PdfPageSizeSchema,
  pdfCompressionLevel: PdfCompressionLevelSchema,
  pdfToImagesFormat: PdfImageFormatSchema,
  cropAspect: CropAspectSchema,
  customCropRect: Schema.NullOr(ImageCropRectSchema),
  cropSourceWidth: Schema.NullOr(Schema.Number),
  cropSourceHeight: Schema.NullOr(Schema.Number),
  resizeWidth: Schema.String,
  markupTitle: Schema.String,
  watermarkText: Schema.String,
  watermarkOpacity: Schema.Number,
  watermarkPosition: WatermarkPositionSchema,
  protectPassword: Schema.String,
  protectConfirmPassword: Schema.String,
  showProtectPassword: Schema.Boolean,
  showProtectConfirmPassword: Schema.Boolean,
  pdfEditorPageIndex: Schema.Number,
  pdfEditorTool: PdfEditorToolSchema,
  pdfEditorShapeKind: PdfEditorShapeKindSchema,
  pdfEditorColor: Schema.String,
  pdfEditorStrokeWidth: Schema.Number,
  pdfEditorFontSize: Schema.Number,
  pdfEditorPendingText: Schema.String,
  pdfAnnotations: Schema.Array(PdfAnnotationSchema),
  ghostRedactPageIndex: Schema.Number,
  ghostRedactRegions: Schema.Array(RedactionBoxSchema),
  ghostRedactStripMetadata: Schema.Boolean,
  ghostRedactReport: Schema.NullOr(GhostRedactReportSchema),
  proofSealMode: ProofSealModeSchema,
  proofSealIssuer: Schema.String,
  proofSealCorner: ProofSealCornerSchema,
  proofSealStampAllPages: Schema.Boolean,
  proofSealVerification: Schema.NullOr(ProofSealVerificationSchema),
  qrContent: Schema.String,
  qrFormat: QrFormatSchema,
  outputFileName: Schema.String,
});
export type ActionParams = typeof ActionParamsSchema.Type;

/**
 * Resolves the locked output extension (without leading dot) for a tool and its parameters.
 * Returns null for multi-file archive extraction where entries keep their original extensions.
 */
export function resolveLockedOutputExtension(
  action: UkitActionId | null,
  files: readonly WorkspaceFile[],
  params: Pick<
    ActionParams,
    "convertFormat" | "pdfToImagesFormat" | "qrFormat"
  >,
): string | null {
  const first = files[0];
  const srcExt = first ? extractExtension(first.name) : "";
  const preservedImgExt =
    srcExt === "png" || srcExt === "webp" ? srcExt : "jpg";

  switch (action) {
    case "pdf-merge":
    case "pdf-split":
    case "organize-pdf":
    case "compress-pdf":
    case "protect-pdf":
    case "edit-pdf":
    case "ghost-redact":
    case "proof-seal":
    case "pdf-rotate":
    case "pdf-watermark":
    case "images-to-pdf":
    case "markup-to-pdf":
      return "pdf";
    case "pdf-to-images":
      return params.pdfToImagesFormat === "png" ? "png" : "jpg";
    case "image-compress":
    case "image-strip-exif":
      return preservedImgExt;
    case "image-convert":
      return params.convertFormat === "png"
        ? "png"
        : params.convertFormat === "webp"
          ? "webp"
          : "jpg";
    case "image-resize-crop":
      return "jpg";
    case "zip-compress":
      return "zip";
    case "zip-extract":
      return null;
    case "qr-generate":
      return params.qrFormat === "svg" ? "svg" : "png";
    case null:
      return null;
  }
}

/**
 * Computes a live estimated or calculated output byte size summary from
 * queued input files and the active tool's compression/merge parameters.
 */
export function estimateOutputSizeSummary(
  action: UkitActionId | null,
  files: readonly WorkspaceFile[],
  params: ActionParams,
  pdfPageCount: number | null,
  zipSummary: ZipSummary | null,
  defaultMaxImageResolution: "original" | "2048" | "1080" = "original",
  organizeKeptCount?: number,
): { readonly bytes: number; readonly label: string; readonly isExact: boolean } {
  const totalInputBytes = files.reduce(
    (sum, file) => sum + Math.max(0, file.size),
    0,
  );

  if (action === "markup-to-pdf") {
    const est =
      totalInputBytes > 0
        ? Math.max(4096, Math.round(totalInputBytes * 1.8))
        : Math.max(4096, params.markupTitle.trim().length * 256);
    return { bytes: est, label: `~${formatBytes(est)} (Est.)`, isExact: false };
  }

  if (action === "qr-generate") {
    const est = params.qrFormat === "svg" ? 2458 : 18432;
    return { bytes: est, label: `~${formatBytes(est)} (Est.)`, isExact: false };
  }

  if (files.length === 0 || totalInputBytes === 0) {
    return { bytes: 0, label: "0 B", isExact: true };
  }

  switch (action) {
    case "pdf-merge":
      return {
        bytes: totalInputBytes,
        label: formatBytes(totalInputBytes),
        isExact: true,
      };
    case "organize-pdf": {
      const totalPages = pdfPageCount ?? 0;
      const keptCount = organizeKeptCount ?? totalPages;
      if (totalPages > 0) {
        const ratio = Math.min(1, Math.max(0, keptCount) / totalPages);
        const est =
          keptCount <= 0 ? 0 : Math.max(1024, Math.round(totalInputBytes * ratio));
        return {
          bytes: est,
          label: keptCount <= 0 ? "0 B" : `~${formatBytes(est)} (Est.)`,
          isExact: false,
        };
      }
      return {
        bytes: totalInputBytes,
        label: `~${formatBytes(totalInputBytes)} (Est.)`,
        isExact: false,
      };
    }
    case "pdf-split": {
      const totalPages = pdfPageCount ?? 0;
      let ratio = 0.5;
      if (totalPages > 0 && params.splitPageRange.trim().length > 0) {
        const parts = params.splitPageRange
          .split(",")
          .map((s) => s.trim())
          .filter((s) => s.length > 0);
        if (parts.length > 0) {
          ratio = Math.max(0.1, Math.min(1, parts.length / totalPages));
        }
      }
      const est = Math.max(1024, Math.round(totalInputBytes * ratio));
      return { bytes: est, label: `~${formatBytes(est)} (Est.)`, isExact: false };
    }
    case "compress-pdf": {
      const { estimatedBytes, reductionPercent } = estimateCompressedPdfSize(
        totalInputBytes,
        params.pdfCompressionLevel as PdfCompressionLevel,
      );
      return {
        bytes: estimatedBytes,
        label: `~${formatBytes(estimatedBytes)} (-${reductionPercent}%)`,
        isExact: false,
      };
    }
    case "pdf-rotate":
    case "pdf-watermark":
    case "protect-pdf":
    case "edit-pdf":
    case "ghost-redact":
    case "proof-seal":
    case "image-strip-exif":
      return {
        bytes: totalInputBytes,
        label: `~${formatBytes(totalInputBytes)} (Est.)`,
        isExact: false,
      };
    case "pdf-to-images": {
      const est = Math.round(totalInputBytes * 1.35);
      return { bytes: est, label: `~${formatBytes(est)} (Est.)`, isExact: false };
    }
    case "images-to-pdf": {
      const clampedQuality = Math.max(10, Math.min(100, params.compressQuality));
      const factor = 0.35 + 0.65 * (clampedQuality / 100);
      const est = Math.max(2048, Math.round(totalInputBytes * factor));
      return { bytes: est, label: `~${formatBytes(est)} (Est.)`, isExact: false };
    }
    case "image-compress": {
      const clampedQuality = Math.max(10, Math.min(100, params.compressQuality));
      const qualityFactor = Math.max(0.15, (clampedQuality / 100) * 0.85);
      const resFactor = defaultMaxImageResolution === "original" ? 1 : 0.72;
      const est = Math.max(
        1024,
        Math.round(totalInputBytes * qualityFactor * resFactor),
      );
      return { bytes: est, label: `~${formatBytes(est)} (Est.)`, isExact: false };
    }
    case "image-convert": {
      const clampedQuality = Math.max(10, Math.min(100, params.compressQuality));
      const factor =
        params.convertFormat === "png"
          ? 1.55
          : params.convertFormat === "webp"
            ? 0.62
            : Math.max(0.2, (clampedQuality / 100) * 0.85);
      const est = Math.max(1024, Math.round(totalInputBytes * factor));
      return { bytes: est, label: `~${formatBytes(est)} (Est.)`, isExact: false };
    }
    case "image-resize-crop": {
      let areaRatio = 0.65;
      const crop = params.customCropRect;
      const srcW = params.cropSourceWidth ?? 0;
      const srcH = params.cropSourceHeight ?? 0;
      if (crop && srcW > 0 && srcH > 0) {
        areaRatio = Math.max(
          0.05,
          Math.min(1, (crop.width * crop.height) / (srcW * srcH)),
        );
      }
      const qualityFactor = Math.max(0.25, params.compressQuality / 100);
      const est = Math.max(
        1024,
        Math.round(totalInputBytes * areaRatio * qualityFactor),
      );
      return { bytes: est, label: `~${formatBytes(est)} (Est.)`, isExact: false };
    }
    case "zip-compress": {
      const est = Math.max(512, Math.round(totalInputBytes * 0.65));
      return { bytes: est, label: `~${formatBytes(est)} (Est.)`, isExact: false };
    }
    case "zip-extract": {
      const uncompressed = zipSummary?.totalUncompressedSize ?? 0;
      if (uncompressed > 0) {
        return {
          bytes: uncompressed,
          label: formatBytes(uncompressed),
          isExact: true,
        };
      }
      const est = Math.round(totalInputBytes * 1.5);
      return { bytes: est, label: `~${formatBytes(est)} (Est.)`, isExact: false };
    }
    case null:
      return { bytes: 0, label: "0 B", isExact: true };
  }
}

export const WorkspacePropsSchema = Schema.Struct({
  initialFiles: Schema.optional(Schema.Array(WorkspaceFileSchema)),
  preselectedAction: Schema.optional(Schema.NullOr(ActionIdSchema)),
  defaultQuality: Schema.optional(Schema.Number),
  defaultPageSize: Schema.optional(PdfPageSizeSchema),
  defaultMaxImageResolution: Schema.optional(
    Schema.Literals(["original", "2048", "1080"]),
  ),
  defaultFilenamePattern: Schema.optional(
    Schema.Literals(["original", "ukit", "date"]),
  ),
  defaultSaveDirectoryUri: Schema.optional(Schema.NullOr(Schema.String)),
  defaultSaveDirectoryLabel: Schema.optional(Schema.NullOr(Schema.String)),
  themeId: Schema.optional(ThemeIdSchema),
});
export type WorkspacePropsType = typeof WorkspacePropsSchema.Type;

export const WorkspaceModel = Schema.Struct({
  themeId: ThemeIdSchema,
  status: WorkspaceStatusSchema,
  files: Schema.Array(WorkspaceFileSchema),
  availableActions: Schema.Array(ActionIdSchema),
  selectedAction: Schema.NullOr(ActionIdSchema),
  lockedToolMode: Schema.Boolean,
  defaultMaxImageResolution: Schema.Literals(["original", "2048", "1080"]),
  defaultFilenamePattern: Schema.Literals(["original", "ukit", "date"]),
  pdfPageCount: Schema.NullOr(Schema.Number),
  pdfThumbnails: Schema.Array(PdfThumbnailItemSchema),
  organizePages: Schema.Array(OrganizePageItemSchema),
  inspectedPdfPage: Schema.NullOr(Schema.Number),
  inspectedImageIndex: Schema.NullOr(Schema.Number),
  exifSummary: Schema.NullOr(ExifSummarySchema),
  zipSummary: Schema.NullOr(ZipSummarySchema),
  params: ActionParamsSchema,
  hasCustomOutputName: Schema.Boolean,
  saveDirectoryUri: Schema.NullOr(Schema.String),
  saveDirectoryLabel: Schema.NullOr(Schema.String),
  activeFileName: Schema.String,
  totalInputBytes: Schema.Number,
  outputs: Schema.Array(OutputFileSchema),
  totalOutputBytes: Schema.Number,
  savingOutputId: Schema.NullOr(Schema.String),
  saveErrorId: Schema.NullOr(Schema.String),
  saveProgress: Schema.Number,
  processProgress: Schema.Number,
  isProcessing: Schema.Boolean,
  isBackgroundMinimized: Schema.Boolean,
  errorMessage: Schema.NullOr(Schema.String),
  statusNotice: Schema.NullOr(Schema.String),
  statusRevision: Schema.Number,
  isDrawerFullscreen: Schema.Boolean,
  isOrganizeFullscreen: Schema.Boolean,
});
export type WorkspaceModelType = typeof WorkspaceModel.Type;

export const WorkspaceMessage = UiSchema.TaggedEnum({
  ThemeChanged: { themeId: ThemeIdSchema },
  ClickedPickDocuments: { append: Schema.Boolean },
  ClickedPickImages: { append: Schema.Boolean },
  SucceededPickFiles: {
    files: Schema.Array(WorkspaceFileSchema),
    append: Schema.Boolean,
  },
  CanceledPickFiles: {},
  FailedPickFiles: { reason: Schema.String },
  LoadedPdfPageCount: { pageCount: Schema.NullOr(Schema.Number) },
  LoadedPdfPreview: {
    pageCount: Schema.NullOr(Schema.Number),
    thumbnails: Schema.Array(PdfThumbnailItemSchema),
  },
  UpdatedPdfThumbnailsBatch: {
    updates: Schema.Array(
      Schema.Struct({
        pageNumber: Schema.Number,
        uri: Schema.NullOr(Schema.String),
        width: Schema.Number,
        height: Schema.Number,
        failed: Schema.optional(Schema.Boolean),
        error: Schema.optional(Schema.NullOr(Schema.String)),
      }),
    ),
  },
  InspectedPdfPage: { pageNumber: Schema.NullOr(Schema.Number) },
  InspectedImage: { index: Schema.NullOr(Schema.Number) },
  ToggledPreviewPage: { pageNumber: Schema.Number },
  ClickedSelectAllPages: {},
  ClickedClearPageSelection: {},
  ReorderedOrganizePages: {
    fromIndex: Schema.Number,
    toIndex: Schema.Number,
  },
  ToggledOrganizePage: { pageIndex: Schema.Number },
  ClickedOrganizeSelectAll: {},
  ClickedOrganizeResetOrder: {},
  ClickedOrganizeDeleteSelected: {},
  ToggledOrganizeFullscreen: {},
  LoadedExifSummary: { summary: Schema.NullOr(ExifSummarySchema) },
  LoadedZipSummary: { summary: Schema.NullOr(ZipSummarySchema) },
  RemovedFile: { id: Schema.String },
  ReorderedFiles: { fromIndex: Schema.Number, toIndex: Schema.Number },
  SelectedAction: { action: ActionIdSchema },
  UpdatedCompressQuality: { quality: Schema.Number },
  SelectedConvertFormat: { format: ImageFormatSchema },
  UpdatedSplitPageRange: { range: Schema.String },
  SelectedRotateAngle: { angle: RotateAngleSchema },
  SelectedPdfPageSize: { pageSize: PdfPageSizeSchema },
  SelectedPdfCompressionLevel: { level: PdfCompressionLevelSchema },
  SelectedPdfToImagesFormat: { format: PdfImageFormatSchema },
  SelectedCropAspect: { aspect: CropAspectSchema },
  UpdatedCropRect: {
    rect: Schema.NullOr(ImageCropRectSchema),
    sourceWidth: Schema.optional(Schema.Number),
    sourceHeight: Schema.optional(Schema.Number),
  },
  ClickedResetCropRect: {},
  UpdatedResizeWidth: { width: Schema.String },
  UpdatedWatermarkText: { text: Schema.String },
  UpdatedWatermarkOpacity: { opacity: Schema.Number },
  SelectedWatermarkPosition: { position: WatermarkPositionSchema },
  UpdatedProtectPassword: { password: Schema.String },
  UpdatedProtectConfirmPassword: { password: Schema.String },
  ToggledShowProtectPassword: {},
  ToggledShowProtectConfirmPassword: {},
  ChangedPdfEditorPage: { pageIndex: Schema.Number },
  SelectedPdfEditorTool: { tool: PdfEditorToolSchema },
  SelectedPdfEditorShapeKind: { kind: PdfEditorShapeKindSchema },
  SelectedPdfEditorColor: { color: Schema.String },
  SelectedPdfEditorSize: {
    strokeWidth: Schema.Number,
    fontSize: Schema.Number,
  },
  UpdatedPdfEditorPendingText: { text: Schema.String },
  AddedPdfAnnotation: { annotation: PdfAnnotationSchema },
  MovedPdfAnnotation: {
    id: Schema.String,
    x: Schema.Number,
    y: Schema.Number,
  },
  ClickedPickPdfStampImage: {},
  UndidPdfAnnotation: {},
  ClearedPdfPageAnnotations: {},
  ChangedGhostRedactPage: { pageIndex: Schema.Number },
  AddedGhostRedactRegion: { region: RedactionBoxSchema },
  RemovedGhostRedactRegion: { id: Schema.String },
  ClearedGhostRedactPage: {},
  ToggledGhostRedactStripMetadata: { enabled: Schema.Boolean },
  SelectedProofSealMode: { mode: ProofSealModeSchema },
  UpdatedProofSealIssuer: { issuer: Schema.String },
  SelectedProofSealCorner: { corner: ProofSealCornerSchema },
  ToggledProofSealStampAllPages: { enabled: Schema.Boolean },
  LoadedProofSealVerification: {
    result: Schema.NullOr(ProofSealVerificationSchema),
  },
  UpdatedQrContent: { content: Schema.String },
  SelectedQrFormat: { format: QrFormatSchema },
  UpdatedOutputFileName: { name: Schema.String },
  ClickedPickSaveDirectory: {},
  ClickedResetSaveDirectory: {},
  SucceededUpdateSaveDirectory: {
    uri: Schema.NullOr(Schema.String),
    label: Schema.NullOr(Schema.String),
  },
  FailedPickSaveDirectory: { reason: Schema.String },
  ClickedProcess: {},
  UpdatedProcessProgress: { progress: Schema.Number },
  ClickedCancelProcessing: {},
  SucceededProcess: {
    outputs: Schema.Array(OutputFileSchema),
    totalOutputBytes: Schema.Number,
    ghostRedactReport: Schema.optional(Schema.NullOr(GhostRedactReportSchema)),
  },
  FailedProcess: { reason: Schema.String },
  ClickedShareOutput: { uri: Schema.String, mimeType: Schema.String },
  SucceededShareOutput: {},
  FailedShareOutput: { reason: Schema.String },
  ClickedSaveOutput: {
    id: Schema.String,
    uri: Schema.String,
    name: Schema.String,
    mimeType: Schema.optional(Schema.String),
    targetDirUri: Schema.optional(Schema.NullOr(Schema.String)),
  },
  SucceededSaveOutput: { id: Schema.String, savedUri: Schema.String },
  FailedSaveOutput: { id: Schema.optional(Schema.String), reason: Schema.String },
    ClickedReset: {},
  ClickedClose: {},
  ClosedDrawer: {},
  RestoredFromBackground: {},
  DismissedBackgroundPill: {},
  ToggledDrawerFullscreen: { fullscreen: Schema.optional(Schema.Boolean) },
  DismissedError: {},
});
export type WorkspaceMessageType = typeof WorkspaceMessage.Type;

export const WorkspaceEvents = UiSchema.TaggedEnum({
  Closed: {},
});
export type WorkspaceEventsType = typeof WorkspaceEvents.Type;

export const DEFAULT_ACTION_PARAMS: ActionParams = {
  compressQuality: 70,
  convertFormat: "jpeg",
  splitPageRange: "1",
  rotateAngle: 90,
  pdfPageSize: "A4",
  pdfCompressionLevel: "recommended",
  pdfToImagesFormat: "jpeg",
  cropAspect: "free",
  customCropRect: null,
  cropSourceWidth: null,
  cropSourceHeight: null,
  resizeWidth: "",
  markupTitle: "uKit Document",
  watermarkText: "CONFIDENTIAL",
  watermarkOpacity: 25,
  watermarkPosition: "center-diagonal",
  protectPassword: "",
  protectConfirmPassword: "",
  showProtectPassword: false,
  showProtectConfirmPassword: false,
  pdfEditorPageIndex: 0,
  pdfEditorTool: "draw",
  pdfEditorShapeKind: "rect",
  pdfEditorColor: "#EF4444",
  pdfEditorStrokeWidth: 4.5,
  pdfEditorFontSize: 20,
  pdfEditorPendingText: "",
  pdfAnnotations: [],
  ghostRedactPageIndex: 0,
  ghostRedactRegions: [],
  ghostRedactStripMetadata: true,
  ghostRedactReport: null,
  proofSealMode: "seal",
  proofSealIssuer: "uKit Verified User",
  proofSealCorner: "bottom-right",
  proofSealStampAllPages: false,
  proofSealVerification: null,
  qrContent: "",
  qrFormat: "png",
  outputFileName: "",
};
