import { Native } from "@effect/ui-native";
import { Schema } from "effect";
import { getCurrentThemeId } from "../../core/SettingsLayer";
import { formatBytes } from "../../utils/formatters";
import {
  ClearCacheCommand,
  DeleteHistoryEntryCommand,
  LoadHistoryCommand,
  SaveHistoryEntryCommand,
  ShareHistoryEntryCommand,
} from "./History.commands";
import {
  HistoryMessage,
  HistoryModel,
  type HistoryModelType,
} from "./History.schema";

function makeInitialHistoryModel(): HistoryModelType {
  return {
    themeId: getCurrentThemeId(),
    entries: [],
    cacheSizeBytes: 0,
    savingEntryId: null,
    savedEntryIds: [],
    errorEntryId: null,
    errorMessage: null,
    noticeMessage: null,
    noticeRevision: 0,
  };
}

export const HistoryDef = Native.component({
  name: "History",
  props: Schema.Struct({}),
  model: HistoryModel,
  message: HistoryMessage,
});

export const initHistory = HistoryDef.init(($) =>
  $.set(makeInitialHistoryModel()).run(LoadHistoryCommand.make()),
);

export const updateHistory = HistoryDef.update(($, message) =>
  HistoryMessage.match(message, {
    ThemeChanged: ({ themeId }) => $.evolve({ themeId }),

    CacheMetricsUpdated: ({ cacheSizeBytes }) =>
      $.evolve({ cacheSizeBytes }),

    EntriesSynced: ({ entries }) =>
      $.evolve({ entries: [...entries] }),

    RequestedRefresh: () =>
      $.evolve({ errorMessage: null }).run(LoadHistoryCommand.make()),

    LoadedHistory: ({ entries, cacheSizeBytes }) =>
      $.evolve({
        entries: [...entries],
        cacheSizeBytes,
        errorMessage: null,
      }),

    FailedHistory: ({ reason }) =>
      $.evolve({
        errorMessage: reason,
      }),

    ClickedShareEntry: ({ uri, mimeType }) =>
      $.evolve({ errorMessage: null }).run(
        ShareHistoryEntryCommand.make({ uri, mimeType }),
      ),

    SucceededShareEntry: () => $.model,

    ClickedSaveEntry: ({ id, uri, name, mimeType }) =>
      $.evolve({
        savingEntryId: id,
        errorEntryId: null,
        errorMessage: null,
        noticeMessage: null,
      }).run(SaveHistoryEntryCommand.make({ id, uri, name, mimeType })),

    SucceededSaveEntry: ({ id, savedLabel }) =>
      $.evolve({
        savingEntryId: null,
        errorEntryId: null,
        savedEntryIds: $.model.savedEntryIds.includes(id)
          ? [...$.model.savedEntryIds]
          : [...$.model.savedEntryIds, id],
        noticeMessage:
          savedLabel !== null ? `Saved · ${savedLabel}` : "Saved to Downloads",
        noticeRevision: $.model.noticeRevision + 1,
      }),

    FailedSaveEntry: ({ id, reason }) =>
      $.evolve({
        savingEntryId: null,
        errorEntryId: id,
        errorMessage: reason,
      }),

    ClickedDeleteEntry: ({ id }) =>
      $.evolve({ errorMessage: null, noticeMessage: null }).run(
        DeleteHistoryEntryCommand.make({ id }),
      ),

    SucceededDeleteEntry: ({ entries, cacheSizeBytes }) =>
      $.evolve({
        entries: [...entries],
        cacheSizeBytes,
        noticeMessage: "Entry removed",
        noticeRevision: $.model.noticeRevision + 1,
      }),

    ClickedClearCache: () =>
      $.evolve({
        errorMessage: null,
        noticeMessage: null,
      }).run(ClearCacheCommand.make()),

    SucceededClearCache: ({ freedBytes }) =>
      $.evolve({
        entries: [],
        cacheSizeBytes: 0,
        noticeMessage:
          freedBytes > 0
            ? `Cache Cleared · ${formatBytes(freedBytes)} freed`
            : "Cache Cleared",
        noticeRevision: $.model.noticeRevision + 1,
      }),

    DismissedNotice: () =>
      $.evolve({ errorMessage: null, noticeMessage: null }),
  }),
);
