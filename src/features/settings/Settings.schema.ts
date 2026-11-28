import { UiSchema } from "@effect/ui";
import { Schema } from "effect";
import { PdfPageSizeSchema } from "../workspace/Workspace.schema";

export const SettingsModel = Schema.Struct({
  displayName: Schema.String,
  workspaceLabel: Schema.String,
  defaultCompressQuality: Schema.Number,
  defaultPdfPageSize: PdfPageSizeSchema,
  autoDeleteTempAfterShare: Schema.Boolean,
  exportDirectoryUri: Schema.String,
  errorMessage: Schema.NullOr(Schema.String),
  noticeMessage: Schema.NullOr(Schema.String),
});
export type SettingsModelType = typeof SettingsModel.Type;

export const SettingsMessage = UiSchema.TaggedEnum({
  LoadedSettings: {
    displayName: Schema.String,
    workspaceLabel: Schema.String,
    defaultCompressQuality: Schema.Number,
    defaultPdfPageSize: PdfPageSizeSchema,
    autoDeleteTempAfterShare: Schema.Boolean,
    exportDirectoryUri: Schema.String,
  },
  UpdatedDisplayName: { value: Schema.String },
  UpdatedWorkspaceLabel: { value: Schema.String },
  SelectedDefaultQuality: { quality: Schema.Number },
  SelectedDefaultPageSize: { pageSize: PdfPageSizeSchema },
  ToggledAutoDeleteTemp: { checked: Schema.Boolean },
  ClickedSaveProfile: {},
  SucceededSaveSettings: {},
  FailedSettings: { reason: Schema.String },
  ClickedPurgeAll: {},
  SucceededPurgeAll: { freedBytes: Schema.Number },
  DismissedNotice: {},
});
export type SettingsMessageType = typeof SettingsMessage.Type;
