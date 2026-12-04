import { UiSchema } from "effect/ui";
import { Schema } from "effect";
import { ThemeIdSchema } from "../../theme/themes";

export const HistoryEntrySchema = Schema.Struct({
  id: Schema.String,
  name: Schema.String,
  uri: Schema.String,
  size: Schema.Number,
  mimeType: Schema.String,
  extension: Schema.String,
  actionId: Schema.String,
  createdAt: Schema.Number,
});
export type HistoryEntry = typeof HistoryEntrySchema.Type;

export const HistoryViewModeSchema = Schema.Literals(["list", "grid"]);
export const HistorySortOrderSchema = Schema.Literals([
  "newest",
  "oldest",
  "name-asc",
  "size-desc",
]);

export const PendingDeleteTargetSchema = Schema.Union([
  Schema.Struct({
    kind: Schema.Literal("single"),
    id: Schema.String,
    name: Schema.String,
  }),
  Schema.Struct({
    kind: Schema.Literal("batch"),
    count: Schema.Number,
  }),
]);

export const HistoryModel = Schema.Struct({
  themeId: ThemeIdSchema,
  entries: Schema.Array(HistoryEntrySchema),
  cacheSizeBytes: Schema.Number,
  savingEntryId: Schema.NullOr(Schema.String),
  savedEntryIds: Schema.Array(Schema.String),
  viewMode: HistoryViewModeSchema,
  sortOrder: HistorySortOrderSchema,
  selectionMode: Schema.Boolean,
  selectedIds: Schema.Array(Schema.String),
  pendingDeleteTarget: Schema.NullOr(PendingDeleteTargetSchema),
  errorEntryId: Schema.NullOr(Schema.String),
  errorMessage: Schema.NullOr(Schema.String),
  noticeMessage: Schema.NullOr(Schema.String),
  noticeRevision: Schema.Number,
});
export type HistoryModelType = typeof HistoryModel.Type;

export const HistoryMessage = UiSchema.TaggedEnum({
  ThemeChanged: { themeId: ThemeIdSchema },
  CacheMetricsUpdated: { cacheSizeBytes: Schema.Number },
  EntriesSynced: { entries: Schema.Array(HistoryEntrySchema) },
  RequestedRefresh: {},
  LoadedHistory: {
    entries: Schema.Array(HistoryEntrySchema),
    cacheSizeBytes: Schema.Number,
  },
  FailedHistory: { reason: Schema.String },
  ClickedShareEntry: { uri: Schema.String, mimeType: Schema.String },
  SucceededShareEntry: {},
  ClickedSaveEntry: {
    id: Schema.String,
    uri: Schema.String,
    name: Schema.String,
    mimeType: Schema.String,
  },
  SucceededSaveEntry: { id: Schema.String, savedLabel: Schema.NullOr(Schema.String) },
  FailedSaveEntry: { id: Schema.String, reason: Schema.String },
  SetViewMode: { viewMode: HistoryViewModeSchema },
  SetSortOrder: { sortOrder: HistorySortOrderSchema },
  CycledSortOrder: {},
  RequestedDeleteEntry: { id: Schema.String, name: Schema.String },
  RequestedDeleteSelected: {},
  CancelledDeleteDialog: {},
  ConfirmedDeleteDialog: {},
  ClickedDeleteEntry: { id: Schema.String },
  EnteredSelectionMode: { initialId: Schema.optional(Schema.String) },
  ExitedSelectionMode: {},
  ToggledSelectEntry: { id: Schema.String },
  ToggledSelectAll: {},
  ClickedShareSelected: {},
  SucceededDeleteEntry: {
    entries: Schema.Array(HistoryEntrySchema),
    cacheSizeBytes: Schema.Number,
  },
  ClickedClearCache: {},
  SucceededClearCache: { freedBytes: Schema.Number },
  DismissedNotice: {},
});
export type HistoryMessageType = typeof HistoryMessage.Type;
