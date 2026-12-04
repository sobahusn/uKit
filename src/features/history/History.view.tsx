import { Subscription } from "effect/ui";
import { SafeArea } from "@effect/ui-native/kit";
import { Stream } from "effect";
import {
  m3AnimatedDownloadButton,
  m3Button,
  m3Card,
  m3Chip,
  m3ConfirmDeleteDialog,
  m3ErrorBanner,
  ukitIcon,
} from "../../components/ui";
import {
  formatHistorySortLabel,
  historyEntriesUpdatesStream,
  sortHistoryEntries,
} from "../../core/HistoryLayer";
import { themeChangesStream } from "../../core/SettingsLayer";
import { historyFocusRefreshStream } from "../../core/storage/cacheMetrics";
import { getTheme, layout, makeTypography } from "../../theme/themes";
import { formatBytes, formatTimestamp } from "../../utils/formatters";
import {
  DeleteHistoryEntriesCommand,
  DeleteHistoryEntryCommand,
  LoadHistoryCommand,
  SaveHistoryEntryCommand,
  ShareHistoryEntriesCommand,
  ShareHistoryEntryCommand,
} from "./History.commands";
import { type HistoryEntry, HistoryMessage } from "./History.schema";
import { HistoryDef, initHistory, updateHistory } from "./History.update";

const HistoryThemeSub = Subscription.make(
  "history/theme",
  themeChangesStream.pipe(
    Stream.map((themeId) => HistoryMessage.ThemeChanged({ themeId })),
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

function chunkIntoPairs<T>(items: readonly T[]): readonly (readonly [T, T | undefined])[] {
  const pairs: [T, T | undefined][] = [];
  for (let i = 0; i < items.length; i += 2) {
    const first = items[i];
    if (first !== undefined) {
      pairs.push([first, items[i + 1]]);
    }
  }
  return pairs;
}

export const HistoryComponent = HistoryDef.make({
  init: initHistory,
  update: updateHistory,
  subscriptions: () => [HistoryThemeSub, HistoryEntriesSub, HistoryFocusSub],
  view: (h, model) => {
    const theme = getTheme(model.themeId);
    const typo = makeTypography(theme);
    const isLoading = h.isRunning(LoadHistoryCommand);
    const isSharing =
      h.isRunning(ShareHistoryEntryCommand) ||
      h.isRunning(ShareHistoryEntriesCommand);
    const isSaving = h.isRunning(SaveHistoryEntryCommand);
    const isDeleting =
      h.isRunning(DeleteHistoryEntryCommand) ||
      h.isRunning(DeleteHistoryEntriesCommand);

    const sortedEntries = sortHistoryEntries(model.entries, model.sortOrder);

    const renderCheckbox = (isSelected: boolean) =>
      h.view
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
        );

    const renderListRow = (entry: HistoryEntry) => {
      const isSaved = model.savedEntryIds.includes(entry.id);
      const isSavingThis = isSaving && model.savingEntryId === entry.id;
      const isErrorThis = model.errorEntryId === entry.id;
      const isSelected = model.selectedIds.includes(entry.id);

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
          HistoryMessage.ToggledSelectEntry({ id: entry.id }),
        );
      } else {
        rowCard = rowCard.on(
          "longPress" as never,
          HistoryMessage.EnteredSelectionMode({
            initialId: entry.id,
          }) as never,
        );
      }

      return h.view.key(entry.id).children(
        rowCard.children(
          model.selectionMode ? renderCheckbox(isSelected) : null,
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
                progress: isSavingThis ? 0 : isSaved ? 1 : 0,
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
                  backgroundColor: theme.colors.accent.soft,
                  alignItems: "center",
                  justifyContent: "center",
                  opacity: isSharing ? 0.45 : 1,
                })
                .prop("role", "button")
                .prop("accessibilityLabel", `Share ${entry.name}`)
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
            ? h.view
                .style({
                  width: 38,
                  height: 38,
                  borderRadius: 10,
                  backgroundColor: theme.colors.status.dangerSoft,
                  alignItems: "center",
                  justifyContent: "center",
                  opacity: isDeleting ? 0.45 : 1,
                })
                .prop("role", "button")
                .prop("accessibilityLabel", `Delete ${entry.name}`)
                .on(
                  "press",
                  HistoryMessage.RequestedDeleteEntry({
                    id: entry.id,
                    name: entry.name,
                  }),
                )
                .children(
                  ukitIcon(h, {
                    name: "Trash2",
                    size: 16,
                    color: theme.colors.status.danger,
                  }),
                )
            : null,
        ),
      );
    };

    const renderGridCard = (entry: HistoryEntry) => {
      const isSaved = model.savedEntryIds.includes(entry.id);
      const isSavingThis = isSaving && model.savingEntryId === entry.id;
      const isSelected = model.selectedIds.includes(entry.id);

      let gridCard = h.view
        .style({
          flex: 1,
          padding: 12,
          borderRadius: layout.radiusLg,
          backgroundColor: isSelected
            ? theme.colors.bg.tonal
            : theme.colors.bg.surface,
          borderWidth: isSelected ? 1.5 : layout.borderWidth,
          borderColor: isSelected
            ? theme.colors.accent.primary
            : theme.colors.border.subtle,
          gap: 10,
        })
        .prop("role", "button")
        .prop(
          "accessibilityLabel",
          model.selectionMode
            ? `Toggle selection for ${entry.name}`
            : `History grid item ${entry.name}`,
        );

      if (model.selectionMode) {
        gridCard = gridCard.on(
          "press",
          HistoryMessage.ToggledSelectEntry({ id: entry.id }),
        );
      } else {
        gridCard = gridCard.on(
          "longPress" as never,
          HistoryMessage.EnteredSelectionMode({
            initialId: entry.id,
          }) as never,
        );
      }

      return h.view
        .key(entry.id)
        .style({ flex: 1 })
        .children(
          gridCard.children(
            h.view
              .style({
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "space-between",
              })
              .children(
                h.view
                  .style({
                    paddingHorizontal: 8,
                    paddingVertical: 4,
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
                model.selectionMode ? renderCheckbox(isSelected) : null,
              ),
            h.view
              .style({ gap: 3 })
              .children(
                h.text
                  .style({ ...typo.bodyFileName, fontSize: 13.5 })
                  .prop("numberOfLines", 2)
                  .prop("ellipsizeMode", "middle")
                  .children(entry.name),
                h.text
                  .style({ ...typo.monoMeta, fontSize: 11 })
                  .children(formatBytes(entry.size)),
              ),
            !model.selectionMode
              ? h.view
                  .style({
                    flexDirection: "row",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: 6,
                    marginTop: 2,
                  })
                  .children(
                    h.view
                      .style({
                        flex: 1,
                        height: 32,
                        borderRadius: 9,
                        backgroundColor: isSaved
                          ? theme.colors.status.successSoft
                          : theme.colors.bg.tonal,
                        alignItems: "center",
                        justifyContent: "center",
                        opacity: isSaving && !isSavingThis ? 0.45 : 1,
                      })
                      .prop("role", "button")
                      .prop("accessibilityLabel", `Save ${entry.name}`)
                      .on(
                        "press",
                        HistoryMessage.ClickedSaveEntry({
                          id: entry.id,
                          uri: entry.uri,
                          name: entry.name,
                          mimeType: entry.mimeType,
                        }),
                      )
                      .children(
                        ukitIcon(h, {
                          name: isSaved ? "Check" : "Download",
                          size: 15,
                          color: isSaved
                            ? theme.colors.status.success
                            : theme.colors.accent.primary,
                        }),
                      ),
                    h.view
                      .style({
                        width: 32,
                        height: 32,
                        borderRadius: 9,
                        backgroundColor: theme.colors.accent.soft,
                        alignItems: "center",
                        justifyContent: "center",
                        opacity: isSharing ? 0.45 : 1,
                      })
                      .prop("role", "button")
                      .prop("accessibilityLabel", `Share ${entry.name}`)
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
                          size: 15,
                          color: theme.colors.accent.primary,
                        }),
                      ),
                    h.view
                      .style({
                        width: 32,
                        height: 32,
                        borderRadius: 9,
                        backgroundColor: theme.colors.status.dangerSoft,
                        alignItems: "center",
                        justifyContent: "center",
                        opacity: isDeleting ? 0.45 : 1,
                      })
                      .prop("role", "button")
                      .prop("accessibilityLabel", `Delete ${entry.name}`)
                      .on(
                        "press",
                        HistoryMessage.RequestedDeleteEntry({
                          id: entry.id,
                          name: entry.name,
                        }),
                      )
                      .children(
                        ukitIcon(h, {
                          name: "Trash2",
                          size: 15,
                          color: theme.colors.status.danger,
                        }),
                      ),
                  )
              : null,
          ),
        );
    };

    const dialogTitle =
      model.pendingDeleteTarget?.kind === "single"
        ? "Delete File?"
        : model.pendingDeleteTarget?.kind === "batch"
          ? `Delete ${model.pendingDeleteTarget.count} Files?`
          : "Delete File?";

    return SafeArea(h)
      .prop("edges", ["top", "left", "right"])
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
              })
              .children(
                h.view
                  .style({ gap: 2 })
                  .children(
                    h.text.style({ ...typo.screenTitle }).children("History"),
                    h.text
                      .style({ ...typo.bodyMuted })
                      .children("Recent converted files"),
                  ),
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

            // View Switcher (List / Grid) & Sort Toolbar
            model.entries.length > 0
              ? h.view
                  .style({
                    paddingHorizontal: layout.screenPaddingH,
                    marginBottom: 10,
                    flexDirection: "row",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: 8,
                  })
                  .children(
                    h.view
                      .style({
                        flexDirection: "row",
                        alignItems: "center",
                        gap: 6,
                        padding: 3,
                        borderRadius: 12,
                        backgroundColor: theme.colors.bg.surface,
                        borderWidth: layout.borderWidth,
                        borderColor: theme.colors.border.subtle,
                      })
                      .children(
                        h.view
                          .style({
                            width: 34,
                            height: 28,
                            borderRadius: 9,
                            alignItems: "center",
                            justifyContent: "center",
                            backgroundColor:
                              model.viewMode === "list"
                                ? theme.colors.accent.soft
                                : "transparent",
                          })
                          .prop("role", "button")
                          .prop("accessibilityLabel", "List view")
                          .on(
                            "press",
                            HistoryMessage.SetViewMode({ viewMode: "list" }),
                          )
                          .children(
                            ukitIcon(h, {
                              name: "List",
                              size: 15,
                              color:
                                model.viewMode === "list"
                                  ? theme.colors.accent.primary
                                  : theme.colors.ink.secondary,
                            }),
                          ),
                        h.view
                          .style({
                            width: 34,
                            height: 28,
                            borderRadius: 9,
                            alignItems: "center",
                            justifyContent: "center",
                            backgroundColor:
                              model.viewMode === "grid"
                                ? theme.colors.accent.soft
                                : "transparent",
                          })
                          .prop("role", "button")
                          .prop("accessibilityLabel", "Grid view")
                          .on(
                            "press",
                            HistoryMessage.SetViewMode({ viewMode: "grid" }),
                          )
                          .children(
                            ukitIcon(h, {
                              name: "LayoutGrid",
                              size: 15,
                              color:
                                model.viewMode === "grid"
                                  ? theme.colors.accent.primary
                                  : theme.colors.ink.secondary,
                            }),
                          ),
                      ),
                    m3Chip(h, {
                      label: formatHistorySortLabel(model.sortOrder),
                      icon: "ArrowUpDown",
                      compact: true,
                      theme,
                      onPress: HistoryMessage.CycledSortOrder(),
                    }),
                  )
              : null,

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
                              disabled: isSharing,
                              theme,
                              style: { flex: 1, height: 42, paddingHorizontal: 14 },
                              onPress: HistoryMessage.ClickedShareSelected(),
                            }),
                            m3Button(h, {
                              label: `Delete (${model.selectedIds.length})`,
                              variant: "danger",
                              icon: "Trash2",
                              disabled: isDeleting,
                              theme,
                              style: { flex: 1, height: 42, paddingHorizontal: 14 },
                              onPress: HistoryMessage.RequestedDeleteSelected(),
                            }),
                          )
                      : null,
                  )
              : null,

            // Recent Files Scroll List / Grid
            h.scroll
              .style({ flex: 1 })
              .prop("removeClippedSubviews", true)
              .prop("contentContainerStyle", {
                paddingHorizontal: layout.screenPaddingH,
                paddingBottom: 28,
                gap: 10,
              })
              .children(
                sortedEntries.length === 0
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
                  : model.viewMode === "grid"
                    ? h.view
                        .style({ gap: 10 })
                        .children(
                          ...chunkIntoPairs(sortedEntries).map((pair, idx) =>
                            h.view
                              .key(`grid-row-${idx}`)
                              .style({
                                flexDirection: "row",
                                gap: 10,
                              })
                              .children(
                                renderGridCard(pair[0]),
                                pair[1] !== undefined
                                  ? renderGridCard(pair[1])
                                  : h.view.style({ flex: 1 }),
                              ),
                          ),
                        )
                    : h.view
                        .style({ gap: 10 })
                        .children(...sortedEntries.map(renderListRow)),
              ),

            m3ConfirmDeleteDialog(h, {
              visible: model.pendingDeleteTarget !== null,
              title: dialogTitle,
              message: "This action cannot be undone.",
              confirmLabel: "Yes",
              cancelLabel: "Cancel",
              theme,
              onConfirm: HistoryMessage.ConfirmedDeleteDialog(),
              onCancel: HistoryMessage.CancelledDeleteDialog(),
            }),
          ),
      );
  },
});
