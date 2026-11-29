import { UiSchema } from "@effect/ui";
import { Schema } from "effect";
import { ThemeIdSchema } from "../../theme/themes";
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
  sourceName: Schema.optional(Schema.String),
  sourcePageNumber: Schema.optional(Schema.Number),
});
export type PdfThumbnailItem = typeof PdfThumbnailItemSchema.Type;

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
  errorMessage: Schema.NullOr(Schema.String),
  statusNotice: Schema.NullOr(Schema.String),
  statusRevision: Schema.Number,
  isDrawerFullscreen: Schema.Boolean,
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
  InspectedPdfPage: { pageNumber: Schema.NullOr(Schema.Number) },
  InspectedImage: { index: Schema.NullOr(Schema.Number) },
  ToggledPreviewPage: { pageNumber: Schema.Number },
  ClickedSelectAllPages: {},
  ClickedClearPageSelection: {},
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
  ClickedCancelProcessing: {},
  SucceededProcess: {
    outputs: Schema.Array(OutputFileSchema),
    totalOutputBytes: Schema.Number,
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
  FailedSaveOutput: { reason: Schema.String },
  ClickedSendViaUShare: {},
  SucceededSendViaUShare: {},
  ClickedReset: {},
  ClickedClose: {},
  ClosedDrawer: {},
  ToggledDrawerFullscreen: { fullscreen: Schema.optional(Schema.Boolean) },
  DismissedError: {},
});
export type WorkspaceMessageType = typeof WorkspaceMessage.Type;

export const WorkspaceEvents = UiSchema.TaggedEnum({
  Closed: {},
  RequestedOpenUShare: {},
});
export type WorkspaceEventsType = typeof WorkspaceEvents.Type;

export const DEFAULT_ACTION_PARAMS: ActionParams = {
  compressQuality: 70,
  convertFormat: "jpeg",
  splitPageRange: "1",
  rotateAngle: 90,
  pdfPageSize: "A4",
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
  qrContent: "",
  qrFormat: "png",
  outputFileName: "",
};
