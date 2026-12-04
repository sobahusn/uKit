import { UiSchema } from "effect/ui";
import { Schema } from "effect";
import { AuthUserSchema } from "../../core/AuthLayer";
import { ThemeIdSchema } from "../../theme/themes";
import {
  ActionIdSchema,
  PdfPageSizeSchema,
  WorkspaceFileSchema,
} from "../workspace/Workspace.schema";

export const HomeCategorySchema = Schema.Literals([
  "ALL",
  "PDF",
  "IMAGE",
  "ARCHIVE_UTILS",
]);
export type HomeCategory = typeof HomeCategorySchema.Type;

export const WorkspaceSessionSchema = Schema.Struct({
  id: Schema.String,
  files: Schema.Array(WorkspaceFileSchema),
  preselectedAction: Schema.NullOr(ActionIdSchema),
});
export type WorkspaceSession = typeof WorkspaceSessionSchema.Type;

export const HomeModel = Schema.Struct({
  themeId: ThemeIdSchema,
  authUser: Schema.NullOr(AuthUserSchema),
  guestDisplayName: Schema.String,
  activeCategory: HomeCategorySchema,
  defaultQuality: Schema.Number,
  defaultPageSize: PdfPageSizeSchema,
  defaultMaxImageResolution: Schema.Literals(["original", "2048", "1080"]),
  filenamePattern: Schema.Literals(["original", "ukit", "date"]),
  saveDirectoryUri: Schema.NullOr(Schema.String),
  saveDirectoryLabel: Schema.NullOr(Schema.String),
  workspaceSession: Schema.NullOr(WorkspaceSessionSchema),
  errorMessage: Schema.NullOr(Schema.String),
  noticeMessage: Schema.NullOr(Schema.String),
});
export type HomeModelType = typeof HomeModel.Type;

export const HomeMessage = UiSchema.TaggedEnum({
  ThemeChanged: { themeId: ThemeIdSchema },
  AuthChanged: { authUser: Schema.NullOr(AuthUserSchema) },
  GuestProfileChanged: { displayName: Schema.String },
  SelectedCategory: { category: HomeCategorySchema },
  LoadedHomeDefaults: {
    themeId: ThemeIdSchema,
    authUser: Schema.NullOr(AuthUserSchema),
    defaultQuality: Schema.Number,
    defaultPageSize: PdfPageSizeSchema,
    defaultMaxImageResolution: Schema.optional(
      Schema.Literals(["original", "2048", "1080"]),
    ),
    filenamePattern: Schema.optional(
      Schema.Literals(["original", "ukit", "date"]),
    ),
    saveDirectoryUri: Schema.NullOr(Schema.String),
    saveDirectoryLabel: Schema.NullOr(Schema.String),
  },
  ClickedProfileChip: {},
  ClickedDropzoneDocuments: {},
  ClickedDropzoneGallery: {},
  ClickedScannerCta: {},
  ClickedTool: { action: ActionIdSchema },
  SucceededPickForHome: {
    files: Schema.Array(WorkspaceFileSchema),
    preselectedAction: Schema.NullOr(ActionIdSchema),
  },
  ReceivedWorkspaceHandoff: {
    id: Schema.String,
    files: Schema.Array(WorkspaceFileSchema),
    preselectedAction: Schema.NullOr(ActionIdSchema),
  },
  CanceledPickForHome: {},
  FailedPickForHome: { reason: Schema.String },
  ClosedWorkspace: {},
  DismissedNotice: {},
});
export type HomeMessageType = typeof HomeMessage.Type;

export const HomeEvents = UiSchema.TaggedEnum({
  RequestedOpenSettings: {},
  RequestedOpenScanner: {},
});
export type HomeEventsType = typeof HomeEvents.Type;
