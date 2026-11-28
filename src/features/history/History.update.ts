import { Component } from "@effect/ui";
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
  isLoading: true,
  errorMessage: null,
  noticeMessage: null,
};

export const HistoryDef = Component.define({
  name: "History",
  props: Schema.Struct({}),
  model: HistoryModel,
  message: HistoryMessage,
});

export const HistoryComponent = HistoryDef.make({
  init: ($) => $.set(initialHistoryModel).run(LoadHistoryCommand.make()),
  update: ($, message) =>
    HistoryMessage.match(message, {
      RequestedRefresh: () =>
        $.evolve({ isLoading: true, errorMessage: null }).run(
          LoadHistoryCommand.make(),
        ),

      LoadedHistory: ({ entries, cacheSizeBytes }) =>
        $.evolve({
          entries: [...entries],
          cacheSizeBytes,
          isLoading: false,
          errorMessage: null,
        }),

      FailedHistory: ({ reason }) =>
        $.evolve({
          isLoading: false,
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
          noticeMessage: "Berkas dihapus dari riwayat lokal.",
        }),

      ClickedClearCache: () =>
        $.evolve({
          isLoading: true,
          errorMessage: null,
          noticeMessage: null,
        }).run(ClearCacheCommand.make()),

      SucceededClearCache: ({ freedBytes }) =>
        $.evolve({
          entries: [],
          cacheSizeBytes: 0,
          isLoading: false,
          noticeMessage:
            freedBytes > 0
              ? `Cache dibersihkan (${formatBytes(freedBytes)} dibebaskan).`
              : "Cache sementara sudah bersih.",
        }),

      DismissedNotice: () =>
        $.evolve({ errorMessage: null, noticeMessage: null }),
    }),
  view: (h) => h.text(""),
});
