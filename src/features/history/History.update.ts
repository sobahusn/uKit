import { Native } from "@effect/ui-native";
import { Schema } from "effect";
import { triggerMediumHaptic } from "../../core/Haptics";
import {
  nextHistorySortOrder,
  setHistorySortOrderAtom,
  setHistoryViewModeAtom,
} from "../../core/HistoryLayer";
import { getCurrentThemeId } from "../../core/SettingsLayer";
import { formatBytes } from "../../utils/formatters";
import {
  ClearCacheCommand,
  DeleteHistoryEntriesCommand,
  DeleteHistoryEntryCommand,
  LoadHistoryCommand,
  SaveHistoryEntryCommand,
  ShareHistoryEntriesCommand,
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
    viewMode: "list",
    sortOrder: "newest",
    selectionMode: false,
    selectedIds: [],
    pendingDeleteTarget: null,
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

    EntriesSynced: ({ entries }) => {
      const validIds = new Set(entries.map((entry) => entry.id));
      const nextSelected = $.model.selectedIds.filter((id) => validIds.has(id));
      return $.evolve({
        entries: [...entries],
        selectedIds: nextSelected,
        selectionMode: entries.length === 0 ? false : $.model.selectionMode,
        pendingDeleteTarget: null,
      });
    },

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

    SetViewMode: ({ viewMode }) => {
      setHistoryViewModeAtom(viewMode);
      return $.evolve({ viewMode });
    },

    SetSortOrder: ({ sortOrder }) => {
      setHistorySortOrderAtom(sortOrder);
      return $.evolve({ sortOrder });
    },

    CycledSortOrder: () => {
      const next = nextHistorySortOrder($.model.sortOrder);
      setHistorySortOrderAtom(next);
      return $.evolve({ sortOrder: next });
    },

    RequestedDeleteEntry: ({ id, name }) =>
      $.evolve({
        pendingDeleteTarget: { kind: "single", id, name },
      }),

    RequestedDeleteSelected: () =>
      $.model.selectedIds.length === 0
        ? $.model
        : $.evolve({
            pendingDeleteTarget: {
              kind: "batch",
              count: $.model.selectedIds.length,
            },
          }),

    CancelledDeleteDialog: () =>
      $.evolve({
        pendingDeleteTarget: null,
      }),

    ConfirmedDeleteDialog: () => {
      const target = $.model.pendingDeleteTarget;
      if (target === null) {
        return $.model;
      }
      if (target.kind === "single") {
        return $.evolve({
          pendingDeleteTarget: null,
          errorMessage: null,
          noticeMessage: null,
        }).run(DeleteHistoryEntryCommand.make({ id: target.id }));
      }
      if ($.model.selectedIds.length === 0) {
        return $.evolve({ pendingDeleteTarget: null });
      }
      return $.evolve({
        pendingDeleteTarget: null,
        errorMessage: null,
        noticeMessage: null,
      }).run(
        DeleteHistoryEntriesCommand.make({ ids: [...$.model.selectedIds] }),
      );
    },

    ClickedDeleteEntry: ({ id }) =>
      $.evolve({
        pendingDeleteTarget: null,
        errorMessage: null,
        noticeMessage: null,
      }).run(DeleteHistoryEntryCommand.make({ id })),

    EnteredSelectionMode: ({ initialId }) => {
      if (initialId !== undefined) {
        void triggerMediumHaptic();
      }
      const nextSelected =
        initialId !== undefined &&
        $.model.entries.some((entry) => entry.id === initialId)
          ? [initialId]
          : [];
      return $.evolve({
        selectionMode: true,
        selectedIds: nextSelected,
        pendingDeleteTarget: null,
        errorMessage: null,
      });
    },

    ExitedSelectionMode: () =>
      $.evolve({
        selectionMode: false,
        selectedIds: [],
        pendingDeleteTarget: null,
      }),

    ToggledSelectEntry: ({ id }) => {
      const exists = $.model.selectedIds.includes(id);
      const nextSelected = exists
        ? $.model.selectedIds.filter((item) => item !== id)
        : [...$.model.selectedIds, id];
      return $.evolve({
        selectedIds: nextSelected,
        pendingDeleteTarget: null,
      });
    },

    ToggledSelectAll: () => {
      const allSelected =
        $.model.entries.length > 0 &&
        $.model.selectedIds.length === $.model.entries.length;
      return $.evolve({
        selectedIds: allSelected
          ? []
          : $.model.entries.map((entry) => entry.id),
        pendingDeleteTarget: null,
      });
    },

    ClickedShareSelected: () => {
      if ($.model.selectedIds.length === 0) {
        return $.model;
      }
      const selectedSet = new Set($.model.selectedIds);
      const items = $.model.entries
        .filter((entry) => selectedSet.has(entry.id))
        .map((entry) => ({ uri: entry.uri, mimeType: entry.mimeType }));
      if (items.length === 0) {
        return $.model;
      }
      return $.evolve({ errorMessage: null }).run(
        ShareHistoryEntriesCommand.make({ items }),
      );
    },

    SucceededDeleteEntry: ({ entries, cacheSizeBytes }) =>
      $.evolve({
        entries: [...entries],
        cacheSizeBytes,
        selectionMode: false,
        selectedIds: [],
        pendingDeleteTarget: null,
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
        selectionMode: false,
        selectedIds: [],
        pendingDeleteTarget: null,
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
