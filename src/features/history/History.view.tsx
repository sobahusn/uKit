import { SafeArea } from "@effect/ui-native/kit";
import {
  brutalistButton,
  brutalistProgressBar,
  ukitIcon,
} from "../../components/ui";
import {
  colors,
  formatBytes,
  hardShadow,
  layout,
  typography,
} from "../../theme/tokens";
import {
  ClearCacheCommand,
  LoadHistoryCommand,
} from "./History.commands";
import { HistoryMessage } from "./History.schema";
import { HistoryDef, initHistory, updateHistory } from "./History.update";

const CACHE_SOFT_CAP_BYTES = 100 * 1024 * 1024;

function formatTimestamp(ms: number): string {
  const date = new Date(ms);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${pad(date.getHours())}:${pad(date.getMinutes())} · ${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export const HistoryComponent = HistoryDef.make({
  init: initHistory,
  update: updateHistory,
  view: (h, model) => {
    const isLoading = h.isRunning(LoadHistoryCommand);
    const isClearing = h.isRunning(ClearCacheCommand);
    const storagePercent = Math.min(
      100,
      Math.round((model.cacheSizeBytes / CACHE_SOFT_CAP_BYTES) * 100),
    );

    return SafeArea(h)
      .style({ flex: 1, backgroundColor: colors.bg.canvas })
      .children(
        h.view
          .style({ flex: 1, backgroundColor: colors.bg.canvas })
          .children(
            // Header
            h.view
              .style({
                paddingHorizontal: layout.screenPaddingH,
                paddingVertical: 12,
                borderBottomWidth: layout.thickBorderWidth,
                borderBottomColor: colors.border.hard,
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 8,
              })
              .children(
                h.text
                  .style({ ...typography.screenTitle })
                  .children("LOCAL HISTORY"),
                h.view
                  .style({
                    width: layout.minTouchTarget,
                    height: layout.minTouchTarget,
                    borderRadius: layout.radiusSm,
                    borderWidth: layout.borderWidth,
                    borderColor: colors.border.hard,
                    backgroundColor: colors.bg.surface,
                    alignItems: "center",
                    justifyContent: "center",
                  })
                  .prop("role", "button")
                  .prop("accessibilityLabel", "Refresh history")
                  .on("press", HistoryMessage.RequestedRefresh())
                  .children(
                    ukitIcon(h, {
                      name: "RefreshCw",
                      size: 17,
                      color: isLoading
                        ? colors.accent.primary
                        : colors.ink.primary,
                    }),
                  ),
              ),

            // Storage Meter Card
            h.view
              .style({
                marginHorizontal: layout.screenPaddingH,
                marginTop: 16,
                backgroundColor: colors.bg.surface,
                borderWidth: layout.borderWidth,
                borderColor: colors.border.hard,
                borderRadius: layout.radiusMd,
                padding: 14,
                gap: 12,
                ...hardShadow,
              })
              .children(
                h.view
                  .style({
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
                        gap: 8,
                        flex: 1,
                      })
                      .children(
                        ukitIcon(h, {
                          name: "HardDrive",
                          size: 16,
                          color: colors.accent.primary,
                        }),
                        h.text
                          .style({
                            ...typography.monoMeta,
                            color: colors.ink.primary,
                            fontWeight: "700",
                          })
                          .children(
                            `USED: ${formatBytes(model.cacheSizeBytes)}`,
                          ),
                      ),
                    brutalistButton(h, {
                      label: isClearing ? "WIPING..." : "[ CLEAR CACHE ]",
                      variant: "danger",
                      icon: "Trash2",
                      shadow: false,
                      disabled: isClearing,
                      onPress: HistoryMessage.ClickedClearCache(),
                    }),
                  ),
                brutalistProgressBar(h, {
                  progress: storagePercent,
                  showPercentage: false,
                  height: 8,
                }),
                h.text
                  .style({ ...typography.monoMeta, fontSize: 11 })
                  .children("Directory: ukit_temp/ (100% local cache)"),
              ),

            // Error / Notice Banner
            model.errorMessage !== null
              ? h.view
                  .style({
                    marginHorizontal: layout.screenPaddingH,
                    marginTop: 12,
                    paddingHorizontal: 12,
                    paddingVertical: 10,
                    borderRadius: layout.radiusSm,
                    borderWidth: layout.borderWidth,
                    borderColor: colors.status.danger,
                    backgroundColor: colors.bg.surface,
                    flexDirection: "row",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: 8,
                  })
                  .children(
                    h.text
                      .style({
                        flex: 1,
                        fontSize: 13,
                        color: colors.status.danger,
                      })
                      .children(model.errorMessage),
                    h.view
                      .style({
                        width: 30,
                        height: 30,
                        alignItems: "center",
                        justifyContent: "center",
                      })
                      .prop("role", "button")
                      .on("press", HistoryMessage.DismissedNotice())
                      .children(
                        ukitIcon(h, {
                          name: "X",
                          size: 15,
                          color: colors.status.danger,
                        }),
                      ),
                  )
              : null,

            model.noticeMessage !== null
              ? h.view
                  .style({
                    marginHorizontal: layout.screenPaddingH,
                    marginTop: 12,
                    paddingHorizontal: 12,
                    paddingVertical: 10,
                    borderRadius: layout.radiusSm,
                    borderWidth: layout.borderWidth,
                    borderColor: colors.status.success,
                    backgroundColor: colors.bg.surface,
                    flexDirection: "row",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: 8,
                  })
                  .children(
                    h.text
                      .style({
                        flex: 1,
                        fontSize: 13,
                        color: colors.status.success,
                      })
                      .children(model.noticeMessage),
                    h.view
                      .style({
                        width: 30,
                        height: 30,
                        alignItems: "center",
                        justifyContent: "center",
                      })
                      .prop("role", "button")
                      .on("press", HistoryMessage.DismissedNotice())
                      .children(
                        ukitIcon(h, {
                          name: "X",
                          size: 15,
                          color: colors.status.success,
                        }),
                      ),
                  )
              : null,

            // Processed Files List
            h.scroll
              .style({ flex: 1, marginTop: 14 })
              .contentContainerStyle({
                paddingHorizontal: layout.screenPaddingH,
                paddingBottom: 24,
                gap: 8,
              })
              .children(
                model.entries.length === 0
                  ? h.view
                      .style({
                        backgroundColor: colors.bg.surface,
                        borderWidth: layout.borderWidth,
                        borderColor: colors.border.muted,
                        borderRadius: layout.radiusMd,
                        padding: 28,
                        alignItems: "center",
                        gap: 8,
                        marginTop: 12,
                      })
                      .children(
                        h.text
                          .style({ ...typography.tileLabel })
                          .children(
                            isLoading
                              ? "LOADING HISTORY..."
                              : "NO LOCAL HISTORY YET",
                          ),
                        h.text
                          .style({
                            ...typography.monoMeta,
                            textAlign: "center",
                            lineHeight: 18,
                          })
                          .children(
                            "Converted files processed on this device will appear here.",
                          ),
                      )
                  : model.entries.map((entry) =>
                      h.view
                        .key(entry.id)
                        .style({
                          backgroundColor: colors.bg.surface,
                          borderWidth: layout.borderWidth,
                          borderColor: colors.border.muted,
                          borderRadius: layout.radiusMd,
                          paddingHorizontal: 12,
                          paddingVertical: 10,
                          flexDirection: "row",
                          alignItems: "center",
                          gap: 10,
                        })
                        .children(
                          h.view
                            .style({
                              minWidth: 46,
                              paddingHorizontal: 6,
                              paddingVertical: 5,
                              borderRadius: layout.radiusSm,
                              borderWidth: 1,
                              borderColor: colors.border.hard,
                              backgroundColor: colors.bg.elevated,
                              alignItems: "center",
                              justifyContent: "center",
                            })
                            .children(
                              h.text
                                .style({
                                  ...typography.monoMeta,
                                  fontSize: 10,
                                  fontWeight: "700",
                                  color: colors.accent.primary,
                                })
                                .children(`[${entry.extension}]`),
                            ),
                          h.view
                            .style({ flex: 1, gap: 2 })
                            .children(
                              h.text
                                .style({ ...typography.bodyFileName })
                                .prop("numberOfLines", 1)
                                .prop("ellipsizeMode", "middle")
                                .children(entry.name),
                              h.text
                                .style({ ...typography.monoMeta })
                                .children(
                                  `${formatBytes(entry.size)} • ${formatTimestamp(entry.createdAt)}`,
                                ),
                            ),
                          h.view
                            .style({
                              width: layout.minTouchTarget,
                              height: layout.minTouchTarget,
                              alignItems: "center",
                              justifyContent: "center",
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
                                size: 17,
                                color: colors.accent.primary,
                              }),
                            ),
                          h.view
                            .style({
                              width: layout.minTouchTarget,
                              height: layout.minTouchTarget,
                              alignItems: "center",
                              justifyContent: "center",
                            })
                            .prop("role", "button")
                            .prop("accessibilityLabel", `Delete ${entry.name}`)
                            .on(
                              "press",
                              HistoryMessage.ClickedDeleteEntry({
                                id: entry.id,
                              }),
                            )
                            .children(
                              ukitIcon(h, {
                                name: "Trash2",
                                size: 17,
                                color: colors.status.danger,
                              }),
                            ),
                        ),
                    ),
              ),
          ),
      );
  },
});
