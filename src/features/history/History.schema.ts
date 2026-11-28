import { UiSchema } from "@effect/ui";
import { Schema } from "effect";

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
  entries: Schema.Array(HistoryEntrySchema),
  cacheSizeBytes: Schema.Number,
  isLoading: Schema.Boolean,
  errorMessage: Schema.NullOr(Schema.String),
  noticeMessage: Schema.NullOr(Schema.String),
});
export type HistoryModelType = typeof HistoryModel.Type;

export const HistoryMessage = UiSchema.TaggedEnum({
  RequestedRefresh: {},
  LoadedHistory: {
    entries: Schema.Array(HistoryEntrySchema),
    cacheSizeBytes: Schema.Number,
  },
  FailedHistory: { reason: Schema.String },
  ClickedShareEntry: { uri: Schema.String, mimeType: Schema.String },
  SucceededShareEntry: {},
  ClickedDeleteEntry: { id: Schema.String },
  SucceededDeleteEntry: {
    entries: Schema.Array(HistoryEntrySchema),
    cacheSizeBytes: Schema.Number,
  },
  ClickedClearCache: {},
  SucceededClearCache: { freedBytes: Schema.Number },
  DismissedNotice: {},
});
export type HistoryMessageType = typeof HistoryMessage.Type;
