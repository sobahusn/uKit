import { Subscription } from "@effect/ui";
import { SafeArea } from "@effect/ui-native/kit";
import { Stream } from "effect";
import {
  m3Button,
  m3Card,
  m3ProgressBar,
  ukitIcon,
} from "../../components/ui";
import { themeChangesStream } from "../../core/SettingsLayer";
import {
  formatBytes,
  getTheme,
  layout,
  makeTypography,
} from "../../theme/themes";
import {
  ClearCacheCommand,
  DeleteHistoryEntryCommand,
  LoadHistoryCommand,
  ShareHistoryEntryCommand,
} from "./History.commands";
import { HistoryMessage } from "./History.schema";
import { HistoryDef, initHistory, updateHistory } from "./History.update";

const CACHE_SOFT_CAP_BYTES = 100 * 1024 * 1024;

const HistoryThemeSub = Subscription.make(
  "history/theme",
  themeChangesStream.pipe(
    Stream.map((themeId) => HistoryMessage.ThemeChanged({ themeId })),
  ),
);

function formatTimestamp(ms: number): string {
  const date = new Date(ms);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${pad(date.getHours())}:${pad(date.getMinutes())} · ${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export const HistoryComponent = HistoryDef.make({
  init: initHistory,
  update: updateHistory,
  subscriptions: () => [HistoryThemeSub],
  view: (h, model) => {
    const theme = getTheme(model.themeId);
    const typo = makeTypography(theme);
    const isLoading = h.isRunning(LoadHistoryCommand);
    const isClearing = h.isRunning(ClearCacheCommand);
    const storagePercent = Math.min(
      100,
      Math.round((model.cacheSizeBytes / CACHE_SOFT_CAP_BYTES) * 100),
    );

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
                    backgroundColor: theme.colors.bg.surface,
                    borderWidth: layout.borderWidth,
                    borderColor: theme.colors.border.subtle,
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
                  { theme, tone: "surface", padding: 16, style: { gap: 14 } },
                  h.view
                    .style({
                      flexDirection: "row",
                      alignItems: "center",
                      justifyContent: "space-between",
                    })
                    .children(
                      h.view
                        .style({
                          flexDirection: "row",
                          alignItems: "center",
                          gap: 8,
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
                        .children(`${formatBytes(model.cacheSizeBytes)} / 100 MB`),
                    ),
                  m3ProgressBar(h, {
                    progress: storagePercent,
                    label: "ukit_temp/",
                    theme,
                  }),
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
            model.errorMessage !== null
              ? h.view
                  .style({
                    marginHorizontal: layout.screenPaddingH,
                    marginBottom: 10,
                    paddingHorizontal: 14,
                    paddingVertical: 10,
                    borderRadius: layout.radiusMd,
                    backgroundColor: theme.colors.status.dangerSoft,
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
                        color: theme.colors.status.danger,
                      })
                      .children(model.errorMessage),
                    h.view
                      .style({
                        width: 28,
                        height: 28,
                        alignItems: "center",
                        justifyContent: "center",
                      })
                      .prop("role", "button")
                      .on("press", HistoryMessage.DismissedNotice())
                      .children(
                        ukitIcon(h, {
                          name: "X",
                          size: 16,
                          color: theme.colors.status.danger,
                        }),
                      ),
                  )
              : null,

            model.noticeMessage !== null
              ? h.view
                  .style({
                    marginHorizontal: layout.screenPaddingH,
                    marginBottom: 10,
                    paddingHorizontal: 14,
                    paddingVertical: 10,
                    borderRadius: layout.radiusMd,
                    backgroundColor: theme.colors.status.successSoft,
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
                        color: theme.colors.status.success,
                        fontWeight: "600",
                      })
                      .children(model.noticeMessage),
                    h.view
                      .style({
                        width: 28,
                        height: 28,
                        alignItems: "center",
                        justifyContent: "center",
                      })
                      .prop("role", "button")
                      .on("press", HistoryMessage.DismissedNotice())
                      .children(
                        ukitIcon(h, {
                          name: "X",
                          size: 16,
                          color: theme.colors.status.success,
                        }),
                      ),
                  )
              : null,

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
                h.text.style({ ...typo.sectionTitle }).children("Recent Files"),
                h.text
                  .style({ ...typo.monoMeta })
                  .children(`${model.entries.length} items`),
              ),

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
                          const isDeleting = h.isRunning(
                            DeleteHistoryEntryCommand,
                          );
                          return h.view
                            .key(entry.id)
                            .children(
                              m3Card(
                                h,
                                {
                                  theme,
                                  tone: "surface",
                                  padding: 12,
                                  style: {
                                    flexDirection: "row",
                                    alignItems: "center",
                                    gap: 10,
                                  },
                                },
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
                                h.view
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
                                  ),
                                h.view
                                  .style({
                                    width: 38,
                                    height: 38,
                                    borderRadius: 10,
                                    backgroundColor:
                                      theme.colors.status.dangerSoft,
                                    alignItems: "center",
                                    justifyContent: "center",
                                    opacity: isDeleting ? 0.45 : 1,
                                  })
                                  .prop("role", "button")
                                  .prop(
                                    "accessibilityLabel",
                                    `Delete ${entry.name}`,
                                  )
                                  .on(
                                    "press",
                                    HistoryMessage.ClickedDeleteEntry({
                                      id: entry.id,
                                    }),
                                  )
                                  .children(
                                    ukitIcon(h, {
                                      name: "Trash2",
                                      size: 16,
                                      color: theme.colors.status.danger,
                                    }),
                                  ),
                              ),
                            );
                        }),
                      ),
              ),
          ),
      );
  },
});
