import { Subscription } from "effect/ui";
import { SafeArea } from "@effect/ui-native/kit";
import { Stream } from "effect";
import {
  m3AnimatedDownloadButton,
  m3Button,
  m3Card,
  m3Chip,
  m3ErrorBanner,
  m3MorphingDeleteButton,
  ukitIcon,
} from "../../components/ui";
import { historyEntriesUpdatesStream } from "../../core/HistoryLayer";
import { themeChangesStream } from "../../core/SettingsLayer";
import {
  cacheSizeUpdatesStream,
  computeCacheUsageMetrics,
  historyFocusRefreshStream,
} from "../../core/storage/cacheMetrics";
import { getTheme, layout, makeTypography } from "../../theme/themes";
import { formatBytes, formatTimestamp } from "../../utils/formatters";
import {
  ClearCacheCommand,
  DeleteHistoryEntriesCommand,
  DeleteHistoryEntryCommand,
  LoadHistoryCommand,
  SaveHistoryEntryCommand,
  ShareHistoryEntriesCommand,
  ShareHistoryEntryCommand,
} from "./History.commands";
import { HistoryMessage } from "./History.schema";
import { HistoryDef, initHistory, updateHistory } from "./History.update";

const HistoryThemeSub = Subscription.make(
  "history/theme",
  themeChangesStream.pipe(
    Stream.map((themeId) => HistoryMessage.ThemeChanged({ themeId })),
  ),
);

const HistoryCacheSub = Subscription.make(
  "history/cacheMetrics",
  cacheSizeUpdatesStream.pipe(
    Stream.map((cacheSizeBytes) =>
      HistoryMessage.CacheMetricsUpdated({ cacheSizeBytes }),
    ),
  ),
);

const HistoryEntriesSub = Subscription.make(
  "history/entries",
  historyEntriesUpdatesStream.pipe(
    Stream.map((entries) => HistoryMessage.EntriesSynced({ entries })),
  ),
);

const HistoryFocusSub = Subscription.make(
  "history/focusRefresh",
  historyFocusRefreshStream.pipe(
    Stream.map(() => HistoryMessage.RequestedRefresh()),
  ),
);

export const HistoryComponent = HistoryDef.make({
  init: initHistory,
  update: updateHistory,
  subscriptions: () => [
    HistoryThemeSub,
    HistoryCacheSub,
    HistoryEntriesSub,
    HistoryFocusSub,
  ],
  view: (h, model) => {
    const theme = getTheme(model.themeId);
    const typo = makeTypography(theme);
    const isLoading = h.isRunning(LoadHistoryCommand);
    const isClearing = h.isRunning(ClearCacheCommand);
    const cacheMetrics = computeCacheUsageMetrics(model.cacheSizeBytes);

    return SafeArea(h)
      .style({ flex: 1, backgroundColor: theme.colors.bg.canvas })
      .children(
        h.view
          .style({ flex: 1, backgroundColor: theme.colors.bg.canvas })
          .children(
            // Header
            h.view
              .style({
                paddingHorizontal: layout.screenPaddingH,
                paddingVertical: 14,
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 8,
              })
              .children(
                h.text.style({ ...typo.screenTitle }).children("History"),
                h.view
                  .style({
                    width: 40,
                    height: 40,
                    borderRadius: layout.radiusPill,
                    overflow: "hidden",
                    backgroundColor: theme.colors.bg.surface,
                    borderWidth: 0,
                    alignItems: "center",
                    justifyContent: "center",
                  })
                  .prop("skipThemeTransition", true)
                  .prop("role", "button")
                  .prop("accessibilityLabel", "Refresh history")
                  .on("press", HistoryMessage.RequestedRefresh())
                  .children(
                    ukitIcon(h, {
                      name: "RefreshCw",
                      size: 17,
                      color: isLoading
                        ? theme.colors.accent.primary
                        : theme.colors.ink.primary,
                    }),
                  ),
              ),

            // Storage Meter Card
            h.view
              .style({
                marginHorizontal: layout.screenPaddingH,
                marginBottom: 12,
              })
              .children(
                m3Card(
                  h,
                  {
                    theme,
                    tone: "surface",
                    radius: 18,
                    padding: 16,
                    style: { gap: 14 },
                  },
                  h.view
                    .style({
                      flexDirection: "row",
                      alignItems: "center",
                      justifyContent: "space-between",
                      backgroundColor: "transparent",
                      borderWidth: 0,
                      gap: 8,
                    })
                    .children(
                      h.view
                        .style({
                          flexDirection: "row",
                          alignItems: "center",
                          gap: 8,
                          backgroundColor: "transparent",
                          borderWidth: 0,
                        })
                        .children(
                          ukitIcon(h, {
                            name: "HardDrive",
                            size: 18,
                            color: theme.colors.accent.primary,
                          }),
                          h.text
                            .style({ ...typo.tileLabel })
                            .children("Temporary Cache"),
                        ),
                      h.text
                        .style({
                          ...typo.monoMeta,
                          color: theme.colors.accent.primary,
                          fontWeight: "700",
                        })
                        .children(cacheMetrics.summaryLabel),
                    ),
                  h.view
                    .style({
                      width: "100%",
                      height: 8,
                      borderRadius: layout.radiusPill,
                      backgroundColor: theme.colors.bg.elevated,
                      overflow: "hidden",
                    })
                    .children(
                      cacheMetrics.barPercent > 0
                        ? h.view.style({
                            width: `${cacheMetrics.barPercent}%`,
                            height: "100%",
                            borderRadius: layout.radiusPill,
                            backgroundColor: theme.colors.accent.primary,
                          })
                        : null,
                    ),
                  m3Button(h, {
                    label: isClearing ? "Clearing..." : "Clear Cache",
                    variant: "danger",
                    icon: "Trash2",
                    fullWidth: true,
                    disabled:
                      isClearing ||
                      (model.cacheSizeBytes === 0 && model.entries.length === 0),
                    theme,
                    onPress: HistoryMessage.ClickedClearCache(),
                  }),
                ),
              ),

            // Banners
            m3ErrorBanner(h, {
              message: model.errorMessage,
              onDismiss: HistoryMessage.DismissedNotice(),
              theme,
              marginHorizontal: layout.screenPaddingH,
              marginBottom: 10,
            }),

            // Recent Files Header
            h.view
              .style({
                paddingHorizontal: layout.screenPaddingH,
                marginBottom: 8,
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "space-between",
              })
              .children(
                h.view
                  .style({ flexDirection: "row", alignItems: "center", gap: 8 })
                  .children(
                    h.text
                      .style({ ...typo.sectionTitle })
                      .children("Recent Files"),
                    h.text
                      .style({ ...typo.monoMeta })
                      .children(`${model.entries.length} items`),
                  ),
                model.entries.length > 0
                  ? model.selectionMode
                    ? m3Chip(h, {
                        label: "Done",
                        active: true,
                        compact: true,
                        theme,
                        onPress: HistoryMessage.ExitedSelectionMode(),
                      })
                    : m3Chip(h, {
                        label: "Select",
                        compact: true,
                        theme,
                        onPress: HistoryMessage.EnteredSelectionMode({}),
                      })
                  : null,
              ),

            // Multi-Select Action Bar
            model.selectionMode && model.entries.length > 0
              ? h.view
                  .style({
                    paddingHorizontal: layout.screenPaddingH,
                    marginBottom: 10,
                    gap: 8,
                  })
                  .children(
                    h.view
                      .style({
                        flexDirection: "row",
                        alignItems: "center",
                        justifyContent: "space-between",
                        paddingHorizontal: 12,
                        paddingVertical: 8,
                        borderRadius: 14,
                        backgroundColor: theme.colors.bg.surface,
                        borderWidth: layout.borderWidth,
                        borderColor: theme.colors.border.subtle,
                      })
                      .children(
                        h.view
                          .style({
                            flexDirection: "row",
                            alignItems: "center",
                            gap: 8,
                          })
                          .children(
                            m3Chip(h, {
                              label:
                                model.selectedIds.length ===
                                  model.entries.length &&
                                model.entries.length > 0
                                  ? "Deselect All"
                                  : "Select All",
                              active:
                                model.selectedIds.length ===
                                  model.entries.length &&
                                model.entries.length > 0,
                              compact: true,
                              theme,
                              onPress: HistoryMessage.ToggledSelectAll(),
                            }),
                            h.text
                              .style({
                                ...typo.monoMeta,
                                fontSize: 11.5,
                                color: theme.colors.ink.secondary,
                              })
                              .children(
                                `${model.selectedIds.length} of ${model.entries.length} selected`,
                              ),
                          ),
                        m3Chip(h, {
                          label: "Cancel",
                          compact: true,
                          theme,
                          onPress: HistoryMessage.ExitedSelectionMode(),
                        }),
                      ),
                    model.selectedIds.length > 0
                      ? h.view
                          .style({
                            flexDirection: "row",
                            alignItems: "center",
                            justifyContent: "space-between",
                            gap: 8,
                          })
                          .children(
                            m3Button(h, {
                              label: `Share (${model.selectedIds.length})`,
                              variant: "tonal",
                              icon: "Share2",
                              disabled: h.isRunning(ShareHistoryEntriesCommand),
                              theme,
                              style: { height: 42, paddingHorizontal: 14 },
                              onPress: HistoryMessage.ClickedShareSelected(),
                            }),
                            m3MorphingDeleteButton(h, {
                              confirming: model.confirmingBatchDelete,
                              idleLabel: `Delete (${model.selectedIds.length})`,
                              confirmLabel: `Confirm Delete (${model.selectedIds.length})`,
                              disabled: h.isRunning(
                                DeleteHistoryEntriesCommand,
                              ),
                              accessibilityLabel: `Delete ${model.selectedIds.length} selected items`,
                              theme,
                              onRequestConfirm:
                                HistoryMessage.RequestedConfirmBatchDelete(),
                              onConfirmDelete:
                                HistoryMessage.ConfirmedBatchDelete(),
                              onCancelConfirm:
                                HistoryMessage.CancelledConfirmBatchDelete(),
                            }),
                          )
                      : null,
                  )
              : null,

            // Recent Files Scroll List
            h.scroll
              .style({ flex: 1 })
              .prop("contentContainerStyle", {
                paddingHorizontal: layout.screenPaddingH,
                paddingBottom: 28,
                gap: 10,
              })
              .children(
                model.entries.length === 0
                  ? m3Card(
                      h,
                      {
                        theme,
                        tone: "surface",
                        padding: 28,
                        style: { alignItems: "center", gap: 8 },
                      },
                      ukitIcon(h, {
                        name: "History",
                        size: 28,
                        color: theme.colors.ink.secondary,
                      }),
                      h.text
                        .style({ ...typo.tileLabel })
                        .children("No Recent Conversions"),
                      h.text
                        .style({ ...typo.bodyMuted, textAlign: "center" })
                        .children(
                          "Files converted on this device will appear here.",
                        ),
                    )
                  : h.view
                      .style({ gap: 10 })
                      .children(
                        ...model.entries.map((entry) => {
                          const isSharing = h.isRunning(ShareHistoryEntryCommand);
                          const isSaving = h.isRunning(SaveHistoryEntryCommand);
                          const isDeleting =
                            h.isRunning(DeleteHistoryEntryCommand) ||
                            h.isRunning(DeleteHistoryEntriesCommand);
                          const isSaved = model.savedEntryIds.includes(entry.id);
                          const isSavingThis =
                            isSaving && model.savingEntryId === entry.id;
                          const isErrorThis = model.errorEntryId === entry.id;
                          const isSelected = model.selectedIds.includes(
                            entry.id,
                          );
                          const isConfirmingThis =
                            model.confirmingDeleteId === entry.id;

                          let rowCard = h.view
                            .style({
                              padding: 12,
                              borderRadius: layout.radiusLg,
                              backgroundColor: isSelected
                                ? theme.colors.bg.tonal
                                : theme.colors.bg.surface,
                              borderWidth: isSelected ? 1.5 : layout.borderWidth,
                              borderColor: isSelected
                                ? theme.colors.accent.primary
                                : theme.colors.border.subtle,
                              flexDirection: "row",
                              alignItems: "center",
                              gap: 10,
                            })
                            .prop("role", "button")
                            .prop(
                              "accessibilityLabel",
                              model.selectionMode
                                ? `Toggle selection for ${entry.name}`
                                : `History item ${entry.name}`,
                            );

                          if (model.selectionMode) {
                            rowCard = rowCard.on(
                              "press",
                              HistoryMessage.ToggledSelectEntry({
                                id: entry.id,
                              }),
                            );
                          } else {
                            rowCard = rowCard.on(
                              "longPress" as never,
                              HistoryMessage.EnteredSelectionMode({
                                initialId: entry.id,
                              }) as never,
                            );
                          }

                          return h.view
                            .key(entry.id)
                            .children(
                              rowCard.children(
                                model.selectionMode
                                  ? h.view
                                      .style({
                                        width: 22,
                                        height: 22,
                                        borderRadius: 7,
                                        alignItems: "center",
                                        justifyContent: "center",
                                        backgroundColor: isSelected
                                          ? theme.colors.accent.primary
                                          : "transparent",
                                        borderWidth: isSelected ? 0 : 1.5,
                                        borderColor: theme.colors.border.focus,
                                      })
                                      .children(
                                        isSelected
                                          ? ukitIcon(h, {
                                              name: "Check",
                                              size: 14,
                                              color: theme.colors.accent.ink,
                                              strokeWidth: 2.6,
                                            })
                                          : null,
                                      )
                                  : null,
                                h.view
                                  .style({
                                    paddingHorizontal: 8,
                                    paddingVertical: 5,
                                    borderRadius: 8,
                                    backgroundColor: theme.colors.bg.tonal,
                                  })
                                  .children(
                                    h.text
                                      .style({
                                        ...typo.monoMeta,
                                        fontSize: 10,
                                        fontWeight: "700",
                                        color: theme.colors.accent.primary,
                                      })
                                      .children(entry.extension),
                                  ),
                                h.view
                                  .style({ flex: 1, gap: 3 })
                                  .children(
                                    h.text
                                      .style({ ...typo.bodyFileName })
                                      .prop("numberOfLines", 1)
                                      .prop("ellipsizeMode", "middle")
                                      .children(entry.name),
                                    h.text
                                      .style({ ...typo.monoMeta })
                                      .children(
                                        `${formatBytes(entry.size)} · ${formatTimestamp(entry.createdAt)}`,
                                      ),
                                  ),
                                !model.selectionMode
                                  ? m3AnimatedDownloadButton(h, {
                                      status: isSavingThis
                                        ? "downloading"
                                        : isSaved
                                          ? "completed"
                                          : isErrorThis
                                            ? "error"
                                            : "idle",
                                      progress: isSavingThis
                                        ? 0
                                        : isSaved
                                          ? 1
                                          : 0,
                                      idleLabel: "Save",
                                      downloadingLabel: "Saving",
                                      completedLabel: "Saved",
                                      errorLabel: "Retry",
                                      compact: true,
                                      disabled: isSaving && !isSavingThis,
                                      theme,
                                      onPress: HistoryMessage.ClickedSaveEntry({
                                        id: entry.id,
                                        uri: entry.uri,
                                        name: entry.name,
                                        mimeType: entry.mimeType,
                                      }),
                                    })
                                  : null,
                                !model.selectionMode
                                  ? h.view
                                      .style({
                                        width: 38,
                                        height: 38,
                                        borderRadius: 10,
                                        backgroundColor:
                                          theme.colors.accent.soft,
                                        alignItems: "center",
                                        justifyContent: "center",
                                        opacity: isSharing ? 0.45 : 1,
                                      })
                                      .prop("role", "button")
                                      .prop(
                                        "accessibilityLabel",
                                        `Share ${entry.name}`,
                                      )
                                      .on(
                                        "press",
                                        HistoryMessage.ClickedShareEntry({
                                          uri: entry.uri,
                                          mimeType: entry.mimeType,
                                        }),
                                      )
                                      .children(
                                        ukitIcon(h, {
                                          name: "Share2",
                                          size: 16,
                                          color: theme.colors.accent.primary,
                                        }),
                                      )
                                  : null,
                                !model.selectionMode
                                  ? m3MorphingDeleteButton(h, {
                                      confirming: isConfirmingThis,
                                      idleLabel: "Delete",
                                      confirmLabel: "Confirm",
                                      compact: true,
                                      iconOnlyIdle: true,
                                      disabled: isDeleting,
                                      accessibilityLabel: `Delete ${entry.name}`,
                                      theme,
                                      onRequestConfirm:
                                        HistoryMessage.RequestedConfirmDeleteEntry(
                                          { id: entry.id },
                                        ),
                                      onConfirmDelete:
                                        HistoryMessage.ClickedDeleteEntry({
                                          id: entry.id,
                                        }),
                                      onCancelConfirm:
                                        HistoryMessage.CancelledConfirmDeleteEntry(),
                                    })
                                  : null,
                              ),
                            );
                        }),
                      ),
              ),
          ),
      );
  },
});
