import { UiSchema } from "@effect/ui";
import { Schema } from "effect";
import {
  ActionIdSchema,
  PdfPageSizeSchema,
  WorkspaceFileSchema,
} from "../workspace/Workspace.schema";

export const HomeCategorySchema = Schema.Literals([
  "ALL",
  "PDF",
  "IMAGE",
  "MARKUP",
]);
export type HomeCategory = typeof HomeCategorySchema.Type;

export const WorkspaceSessionSchema = Schema.Struct({
  id: Schema.String,
  files: Schema.Array(WorkspaceFileSchema),
  preselectedAction: Schema.NullOr(ActionIdSchema),
});
export type WorkspaceSession = typeof WorkspaceSessionSchema.Type;

export const HomeModel = Schema.Struct({
  drawerOpen: Schema.Boolean,
  aboutOpen: Schema.Boolean,
  activeCategory: HomeCategorySchema,
  defaultQuality: Schema.Number,
  defaultPageSize: PdfPageSizeSchema,
  workspaceSession: Schema.NullOr(WorkspaceSessionSchema),
  errorMessage: Schema.NullOr(Schema.String),
  noticeMessage: Schema.NullOr(Schema.String),
});
export type HomeModelType = typeof HomeModel.Type;

export const HomeMessage = UiSchema.TaggedEnum({
  OpenedDrawer: {},
  ClosedDrawer: {},
  OpenedAbout: {},
  ClosedAbout: {},
  SelectedCategory: { category: HomeCategorySchema },
  LoadedHomeDefaults: {
    defaultQuality: Schema.Number,
    defaultPageSize: PdfPageSizeSchema,
  },
  ClickedDropzoneDocuments: {},
  ClickedDropzoneGallery: {},
  ClickedTool: { action: ActionIdSchema },
  SucceededPickForHome: {
    files: Schema.Array(WorkspaceFileSchema),
    preselectedAction: Schema.NullOr(ActionIdSchema),
  },
  CanceledPickForHome: {},
  FailedPickForHome: { reason: Schema.String },
  ClosedWorkspace: {},
  ClickedClearTempCache: {},
  SucceededClearTempCache: { freedBytes: Schema.Number },
  FailedClearTempCache: { reason: Schema.String },
  DismissedNotice: {},
});
export type HomeMessageType = typeof HomeMessage.Type;
