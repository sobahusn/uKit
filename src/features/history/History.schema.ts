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

export const HistoryModel = Schema.Struct({
  themeId: ThemeIdSchema,
  entries: Schema.Array(HistoryEntrySchema),
  cacheSizeBytes: Schema.Number,
  savingEntryId: Schema.NullOr(Schema.String),
  savedEntryIds: Schema.Array(Schema.String),
  selectionMode: Schema.Boolean,
  selectedIds: Schema.Array(Schema.String),
  confirmingDeleteId: Schema.NullOr(Schema.String),
  confirmingBatchDelete: Schema.Boolean,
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
  ClickedDeleteEntry: { id: Schema.String },
  RequestedConfirmDeleteEntry: { id: Schema.String },
  CancelledConfirmDeleteEntry: {},
  EnteredSelectionMode: { initialId: Schema.optional(Schema.String) },
  ExitedSelectionMode: {},
  ToggledSelectEntry: { id: Schema.String },
  ToggledSelectAll: {},
  RequestedConfirmBatchDelete: {},
  CancelledConfirmBatchDelete: {},
  ConfirmedBatchDelete: {},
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
