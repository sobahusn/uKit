import { Native } from "@effect/ui-native";
import { Schema } from "effect";
import { formatBytes } from "../../theme/tokens";
import {
  ClearCacheCommand,
  DeleteHistoryEntryCommand,
  LoadHistoryCommand,
  ShareHistoryEntryCommand,
} from "./History.commands";
import {
  HistoryMessage,
  HistoryModel,
  type HistoryModelType,
} from "./History.schema";

const initialHistoryModel: HistoryModelType = {
  entries: [],
  cacheSizeBytes: 0,
  errorMessage: null,
  noticeMessage: null,
};

export const HistoryDef = Native.component({
  name: "History",
  props: Schema.Struct({}),
  model: HistoryModel,
  message: HistoryMessage,
});

export const initHistory = HistoryDef.init(($) =>
  $.set(initialHistoryModel).run(LoadHistoryCommand.make()),
);

export const updateHistory = HistoryDef.update(($, message) =>
  HistoryMessage.match(message, {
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

    ClickedDeleteEntry: ({ id }) =>
      $.evolve({ errorMessage: null, noticeMessage: null }).run(
        DeleteHistoryEntryCommand.make({ id }),
      ),

    SucceededDeleteEntry: ({ entries, cacheSizeBytes }) =>
      $.evolve({
        entries: [...entries],
        cacheSizeBytes,
        noticeMessage: "Removed entry from local history.",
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
            ? `Cache cleared (${formatBytes(freedBytes)} freed).`
            : "Temporary cache is already empty.",
      }),

    DismissedNotice: () =>
      $.evolve({ errorMessage: null, noticeMessage: null }),
  }),
);
