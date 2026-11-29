import { UiSchema } from "@effect/ui";
import { Schema } from "effect";
import { ThemeIdSchema } from "../../theme/themes";
import { PdfPageSizeSchema } from "../workspace/Workspace.schema";

export const ScanPresetSchema = Schema.Literals([
  "original",
  "magic-color",
  "bw-document",
  "grayscale",
]);
export type ScanPreset = typeof ScanPresetSchema.Type;

export const ScanCropModeSchema = Schema.Literals(["full", "a4-crop"]);
export type ScanCropMode = typeof ScanCropModeSchema.Type;

export const ScannedPageSchema = Schema.Struct({
  id: Schema.String,
  originalUri: Schema.String,
  enhancedUri: Schema.String,
  name: Schema.String,
  size: Schema.Number,
  mimeType: Schema.String,
  preset: ScanPresetSchema,
  cropMode: ScanCropModeSchema,
  width: Schema.optional(Schema.Number),
  height: Schema.optional(Schema.Number),
});
export type ScannedPage = typeof ScannedPageSchema.Type;

export const ExportedScanPdfSchema = Schema.Struct({
  id: Schema.String,
  uri: Schema.String,
  name: Schema.String,
  size: Schema.Number,
  savedUri: Schema.NullOr(Schema.String),
});
export type ExportedScanPdf = typeof ExportedScanPdfSchema.Type;

export const UCamModel = Schema.Struct({
  themeId: ThemeIdSchema,
  pages: Schema.Array(ScannedPageSchema),
  activeIndex: Schema.Number,
  activePreset: ScanPresetSchema,
  pdfPageSize: PdfPageSizeSchema,
  outputFileName: Schema.String,
  saveDirectoryUri: Schema.NullOr(Schema.String),
  saveDirectoryLabel: Schema.NullOr(Schema.String),
  exportedPdf: Schema.NullOr(ExportedScanPdfSchema),
  errorMessage: Schema.NullOr(Schema.String),
  noticeMessage: Schema.NullOr(Schema.String),
  noticeRevision: Schema.Number,
});
export type UCamModelType = typeof UCamModel.Type;

export const UCamMessage = UiSchema.TaggedEnum({
  ThemeChanged: { themeId: ThemeIdSchema },
  LoadedDefaults: {
    themeId: ThemeIdSchema,
    pdfPageSize: PdfPageSizeSchema,
    saveDirectoryUri: Schema.NullOr(Schema.String),
    saveDirectoryLabel: Schema.NullOr(Schema.String),
  },
  ClickedScanCamera: { preset: ScanPresetSchema },
  ClickedImportPhotos: { preset: ScanPresetSchema },
  SucceededAddScannedPages: { pages: Schema.Array(ScannedPageSchema) },
  CanceledScanPick: {},
  FailedScanAction: { reason: Schema.String },
  SelectedPageIndex: { index: Schema.Number },
  SelectedPreset: { preset: ScanPresetSchema },
  ToggledCropMode: { pageId: Schema.String },
  ClickedApplyPresetToAll: {},
  SucceededEnhancePage: {
    pageId: Schema.String,
    enhancedUri: Schema.String,
    size: Schema.Number,
    mimeType: Schema.String,
    preset: ScanPresetSchema,
    cropMode: ScanCropModeSchema,
    width: Schema.optional(Schema.Number),
    height: Schema.optional(Schema.Number),
  },
  SucceededEnhanceBatch: {
    pages: Schema.Array(ScannedPageSchema),
    preset: ScanPresetSchema,
  },
  RemovedPage: { pageId: Schema.String },
  MovedPage: { fromIndex: Schema.Number, toIndex: Schema.Number },
  SelectedPdfPageSize: { pageSize: PdfPageSizeSchema },
  UpdatedOutputFileName: { name: Schema.String },
  ClickedPickSaveDirectory: {},
  ClickedResetSaveDirectory: {},
  SucceededUpdateSaveDirectory: {
    uri: Schema.NullOr(Schema.String),
    label: Schema.NullOr(Schema.String),
  },
  ClickedExportPdf: {},
  SucceededExportPdf: { pdf: ExportedScanPdfSchema },
  ClickedShareExportedPdf: { uri: Schema.String },
  SucceededShareExportedPdf: {},
  ClickedOpenInWorkspace: {},
  SucceededOpenInWorkspace: {},
  ClickedResetBatch: {},
  DismissedBanner: {},
});
export type UCamMessageType = typeof UCamMessage.Type;

export const UCamEvents = UiSchema.TaggedEnum({
  RequestedOpenWorkspace: {},
});
export type UCamEventsType = typeof UCamEvents.Type;
