import { UiSchema } from "@effect/ui";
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
  errorMessage: Schema.NullOr(Schema.String),
  noticeMessage: Schema.NullOr(Schema.String),
  noticeRevision: Schema.Number,
});
export type HistoryModelType = typeof HistoryModel.Type;

export const HistoryMessage = UiSchema.TaggedEnum({
  ThemeChanged: { themeId: ThemeIdSchema },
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
