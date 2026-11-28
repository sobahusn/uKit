import { UiSchema } from "@effect/ui";
import { Schema } from "effect";

export const FileCategorySchema = Schema.Literals([
  "pdf",
  "image",
  "markup",
  "unsupported",
]);

export const ActionIdSchema = Schema.Literals([
  "pdf-merge",
  "pdf-split",
  "pdf-rotate",
  "pdf-to-images",
  "images-to-pdf",
  "image-compress",
  "image-convert",
  "image-resize-crop",
  "markup-to-pdf",
]);

export const ImageFormatSchema = Schema.Literals(["jpeg", "png", "webp"]);
export const PdfImageFormatSchema = Schema.Literals(["jpeg", "png"]);
export const RotateAngleSchema = Schema.Literals([90, 180, 270]);
export const PdfPageSizeSchema = Schema.Literals(["Fit", "A4", "Letter"]);
export const CropAspectSchema = Schema.Literals(["free", "1:1", "4:3", "16:9"]);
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

export const ActionParamsSchema = Schema.Struct({
  compressQuality: Schema.Number,
  convertFormat: ImageFormatSchema,
  splitPageRange: Schema.String,
  rotateAngle: RotateAngleSchema,
  pdfPageSize: PdfPageSizeSchema,
  pdfToImagesFormat: PdfImageFormatSchema,
  cropAspect: CropAspectSchema,
  resizeWidth: Schema.String,
  markupTitle: Schema.String,
});
export type ActionParams = typeof ActionParamsSchema.Type;

export const WorkspacePropsSchema = Schema.Struct({
  initialFiles: Schema.optional(Schema.Array(WorkspaceFileSchema)),
  preselectedAction: Schema.optional(Schema.NullOr(ActionIdSchema)),
  defaultQuality: Schema.optional(Schema.Number),
  defaultPageSize: Schema.optional(PdfPageSizeSchema),
});
export type WorkspacePropsType = typeof WorkspacePropsSchema.Type;

export const WorkspaceModel = Schema.Struct({
  status: WorkspaceStatusSchema,
  files: Schema.Array(WorkspaceFileSchema),
  availableActions: Schema.Array(ActionIdSchema),
  selectedAction: Schema.NullOr(ActionIdSchema),
  lockedToolMode: Schema.Boolean,
  pdfPageCount: Schema.NullOr(Schema.Number),
  params: ActionParamsSchema,
  activeFileName: Schema.String,
  totalInputBytes: Schema.Number,
  outputs: Schema.Array(OutputFileSchema),
  totalOutputBytes: Schema.Number,
  errorMessage: Schema.NullOr(Schema.String),
  statusNotice: Schema.NullOr(Schema.String),
});
export type WorkspaceModelType = typeof WorkspaceModel.Type;

export const WorkspaceMessage = UiSchema.TaggedEnum({
  ClickedPickDocuments: { append: Schema.Boolean },
  ClickedPickImages: { append: Schema.Boolean },
  SucceededPickFiles: {
    files: Schema.Array(WorkspaceFileSchema),
    append: Schema.Boolean,
  },
  CanceledPickFiles: {},
  FailedPickFiles: { reason: Schema.String },
  LoadedPdfPageCount: { pageCount: Schema.NullOr(Schema.Number) },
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
  UpdatedResizeWidth: { width: Schema.String },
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
  },
  SucceededSaveOutput: { id: Schema.String, savedUri: Schema.String },
  FailedSaveOutput: { reason: Schema.String },
  ClickedReset: {},
  ClickedClose: {},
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
  pdfToImagesFormat: "jpeg",
  cropAspect: "free",
  resizeWidth: "",
  markupTitle: "uKit Document",
};
