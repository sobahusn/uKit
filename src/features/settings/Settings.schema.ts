import { UiSchema } from "effect/ui";
import { Schema } from "effect";
import { AuthUserSchema } from "../../core/AuthLayer";
import { ThemeIdSchema } from "../../theme/themes";
import { PdfPageSizeSchema } from "../workspace/Workspace.schema";

export const MaxImageResolutionSchema = Schema.Literals([
  "original",
  "2048",
  "1080",
]);
export type MaxImageResolutionType = typeof MaxImageResolutionSchema.Type;

export const FilenamePatternSchema = Schema.Literals([
  "original",
  "ukit",
  "date",
]);
export type FilenamePatternType = typeof FilenamePatternSchema.Type;

export const SettingsExpandableSectionSchema = Schema.Literals([
  "theme",
  "quality",
  "resolution",
  "paper",
  "filename",
]);
export type SettingsExpandableSectionType =
  typeof SettingsExpandableSectionSchema.Type;

export const SettingsModel = Schema.Struct({
  themeId: ThemeIdSchema,
  authUser: Schema.NullOr(AuthUserSchema),
  displayName: Schema.String,
  workspaceLabel: Schema.String,
  defaultCompressQuality: Schema.Number,
  defaultPdfPageSize: PdfPageSizeSchema,
  autoDeleteTempAfterShare: Schema.Boolean,
  hapticsEnabled: Schema.Boolean,
  defaultMaxImageResolution: MaxImageResolutionSchema,
  filenamePattern: FilenamePatternSchema,
  tempCacheBytes: Schema.Number,
  savedOutputsBytes: Schema.Number,
  guestDisplayName: Schema.String,
  confirmClearCacheVisible: Schema.Boolean,
  saveDirectoryUri: Schema.NullOr(Schema.String),
  saveDirectoryLabel: Schema.NullOr(Schema.String),
  exportDirectoryUri: Schema.String,
  expandedSection: Schema.NullOr(SettingsExpandableSectionSchema),
  savedRevision: Schema.Number,
  errorMessage: Schema.NullOr(Schema.String),
  noticeMessage: Schema.NullOr(Schema.String),
  noticeRevision: Schema.Number,
});
export type SettingsModelType = typeof SettingsModel.Type;

export const SettingsMessage = UiSchema.TaggedEnum({
  ThemeChanged: { themeId: ThemeIdSchema },
  AuthChanged: { authUser: Schema.NullOr(AuthUserSchema) },
  GuestProfileChanged: { displayName: Schema.String },
  CacheMetricsUpdated: { tempCacheBytes: Schema.Number },
  LoadedSettings: {
    themeId: ThemeIdSchema,
    authUser: Schema.NullOr(AuthUserSchema),
    displayName: Schema.String,
    workspaceLabel: Schema.String,
    defaultCompressQuality: Schema.Number,
    defaultPdfPageSize: PdfPageSizeSchema,
    autoDeleteTempAfterShare: Schema.Boolean,
    hapticsEnabled: Schema.optional(Schema.Boolean),
    defaultMaxImageResolution: Schema.optional(MaxImageResolutionSchema),
    filenamePattern: Schema.optional(FilenamePatternSchema),
    tempCacheBytes: Schema.optional(Schema.Number),
    savedOutputsBytes: Schema.optional(Schema.Number),
    saveDirectoryUri: Schema.NullOr(Schema.String),
    saveDirectoryLabel: Schema.NullOr(Schema.String),
    exportDirectoryUri: Schema.String,
  },
  SelectedTheme: { themeId: ThemeIdSchema },
  UpdatedDisplayName: { value: Schema.String },
  UpdatedWorkspaceLabel: { value: Schema.String },
  SelectedDefaultQuality: { quality: Schema.Number },
  SelectedDefaultPageSize: { pageSize: PdfPageSizeSchema },
  SelectedMaxImageResolution: { resolution: MaxImageResolutionSchema },
  SelectedFilenamePattern: { pattern: FilenamePatternSchema },
  ToggledAutoDeleteTemp: { checked: Schema.Boolean },
  ToggledHaptics: { checked: Schema.Boolean },
  ToggledSettingsSection: { section: SettingsExpandableSectionSchema },
  ClickedRefreshStorage: {},
  RequestedClearCacheConfirm: {},
  CancelledClearCacheConfirm: {},
  ClickedClearTempCache: {},
  SucceededClearTempCache: { freedBytes: Schema.Number },
  ClickedClearSavedOutputs: {},
  SucceededClearSavedOutputs: { freedBytes: Schema.Number },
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
  ClickedEditProfile: {},
  ClickedOpenSupportUrl: { url: Schema.String },
  ClickedReplayWelcome: {},
  DismissedNotice: {},
});
export type SettingsMessageType = typeof SettingsMessage.Type;
