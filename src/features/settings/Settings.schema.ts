import { UiSchema } from "@effect/ui";
import { Schema } from "effect";
import { AuthUserSchema } from "../../core/AuthLayer";
import { ThemeIdSchema } from "../../theme/themes";
import { PdfPageSizeSchema } from "../workspace/Workspace.schema";

export const SettingsModel = Schema.Struct({
  themeId: ThemeIdSchema,
  authUser: Schema.NullOr(AuthUserSchema),
  displayName: Schema.String,
  workspaceLabel: Schema.String,
  defaultCompressQuality: Schema.Number,
  defaultPdfPageSize: PdfPageSizeSchema,
  autoDeleteTempAfterShare: Schema.Boolean,
  saveDirectoryUri: Schema.NullOr(Schema.String),
  saveDirectoryLabel: Schema.NullOr(Schema.String),
  exportDirectoryUri: Schema.String,
  savedRevision: Schema.Number,
  errorMessage: Schema.NullOr(Schema.String),
  noticeMessage: Schema.NullOr(Schema.String),
  noticeRevision: Schema.Number,
});
export type SettingsModelType = typeof SettingsModel.Type;

export const SettingsMessage = UiSchema.TaggedEnum({
  ThemeChanged: { themeId: ThemeIdSchema },
  AuthChanged: { authUser: Schema.NullOr(AuthUserSchema) },
  LoadedSettings: {
    themeId: ThemeIdSchema,
    authUser: Schema.NullOr(AuthUserSchema),
    displayName: Schema.String,
    workspaceLabel: Schema.String,
    defaultCompressQuality: Schema.Number,
    defaultPdfPageSize: PdfPageSizeSchema,
    autoDeleteTempAfterShare: Schema.Boolean,
    saveDirectoryUri: Schema.NullOr(Schema.String),
    saveDirectoryLabel: Schema.NullOr(Schema.String),
    exportDirectoryUri: Schema.String,
  },
  SelectedTheme: { themeId: ThemeIdSchema },
  UpdatedDisplayName: { value: Schema.String },
  UpdatedWorkspaceLabel: { value: Schema.String },
  SelectedDefaultQuality: { quality: Schema.Number },
  SelectedDefaultPageSize: { pageSize: PdfPageSizeSchema },
  ToggledAutoDeleteTemp: { checked: Schema.Boolean },
  ClickedPickSaveDirectory: {},
  ClickedResetSaveDirectory: {},
  SucceededUpdateSaveDirectory: {
    saveDirectoryUri: Schema.NullOr(Schema.String),
    saveDirectoryLabel: Schema.NullOr(Schema.String),
    exportDirectoryUri: Schema.String,
  },
  SucceededSaveSettings: {},
  ClickedSignInGoogle: {},
  ClickedSignInGithub: {},
  ClickedSignOut: {},
  SucceededSignIn: { user: AuthUserSchema },
  SucceededSignOut: {},
  FailedSettings: { reason: Schema.String },
  ClickedPurgeAll: {},
  SucceededPurgeAll: { freedBytes: Schema.Number },
  DismissedNotice: {},
});
export type SettingsMessageType = typeof SettingsMessage.Type;
