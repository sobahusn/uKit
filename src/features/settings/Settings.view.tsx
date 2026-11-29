import { Subscription } from "@effect/ui";
import { SafeArea } from "@effect/ui-native/kit";
import { Stream } from "effect";
import {
  m3AnimatedSwitch,
  m3AnimatedThemeCard,
  m3Button,
  m3Card,
  m3Chip,
  m3SavedStatusPill,
  m3StatusToastPill,
  ukitIcon,
} from "../../components/ui";
import { authChangesStream } from "../../core/AuthLayer";
import { themeChangesStream } from "../../core/SettingsLayer";
import {
  formatBytes,
  getTheme,
  layout,
  m3Elevation,
  makeTypography,
  THEME_LIST,
} from "../../theme/themes";
import {
  ClearSavedOutputsCommand,
  ClearTempCacheCommand,
  LoadSettingsCommand,
  PickSaveDirectoryCommand,
  PurgeAllDataCommand,
  ResetSaveDirectoryCommand,
  SaveSettingsCommand,
  SetThemeCommand,
  SignInGithubCommand,
  SignInGoogleCommand,
  SignOutCommand,
} from "./Settings.commands";
import { SettingsMessage } from "./Settings.schema";
import {
  initSettings,
  SettingsDef,
  updateSettings,
} from "./Settings.update";

const SettingsThemeSub = Subscription.make(
  "settings/theme",
  themeChangesStream.pipe(
    Stream.map((themeId) => SettingsMessage.ThemeChanged({ themeId })),
  ),
);

const SettingsAuthSub = Subscription.make(
  "settings/auth",
  authChangesStream.pipe(
    Stream.map((authUser) => SettingsMessage.AuthChanged({ authUser })),
  ),
);

export const SettingsComponent = SettingsDef.make({
  init: initSettings,
  update: updateSettings,
  subscriptions: () => [SettingsThemeSub, SettingsAuthSub],
  view: (h, model) => {
    const theme = getTheme(model.themeId);
    const typo = makeTypography(theme);
    const isLoading = h.isRunning(LoadSettingsCommand);
    const isSaving =
      h.isRunning(SaveSettingsCommand) ||
      h.isRunning(SetThemeCommand) ||
      h.isRunning(PickSaveDirectoryCommand) ||
      h.isRunning(ResetSaveDirectoryCommand);
    const isPurging = h.isRunning(PurgeAllDataCommand);
    const isClearingTemp = h.isRunning(ClearTempCacheCommand);
    const isClearingOutputs = h.isRunning(ClearSavedOutputsCommand);
    const isAuthBusy =
      h.isRunning(SignInGoogleCommand) ||
      h.isRunning(SignInGithubCommand) ||
      h.isRunning(SignOutCommand);

    return SafeArea(h)
      .style({ flex: 1, backgroundColor: theme.colors.bg.canvas })
      .children(
        h.view
          .style({ flex: 1, backgroundColor: theme.colors.bg.canvas })
          .children(
            // Header with subtle inline animated Saved status pill
            h.view
              .style({
                paddingHorizontal: layout.screenPaddingH,
                paddingVertical: 14,
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 10,
              })
              .children(
                h.view
                  .style({ gap: 2 })
                  .children(
                    h.text.style({ ...typo.screenTitle }).children("Settings"),
                    h.text
                      .style({ ...typo.monoMeta, fontSize: 11 })
                      .children(isLoading ? "Loading..." : "Auto-save enabled"),
                  ),
                m3SavedStatusPill(h, {
                  savedRevision: model.savedRevision,
                  isSaving,
                  label: isSaving ? "Saving..." : "Saved",
                  theme,
                }),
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
                      .on("press", SettingsMessage.DismissedNotice())
                      .children(
                        ukitIcon(h, {
                          name: "X",
                          size: 16,
                          color: theme.colors.status.danger,
                        }),
                      ),
                  )
              : null,

            // Scroll Body
            h.scroll
              .style({ flex: 1 })
              .prop("contentContainerStyle", {
                paddingHorizontal: layout.screenPaddingH,
                paddingBottom: 32,
                gap: 16,
              })
              .children(
                // 1. Account & Authentication Card (Google & GitHub OAuth)
                m3Card(
                  h,
                  { theme, tone: "surface", padding: 16, style: { gap: 14 } },
                  h.view
                    .style({
                      flexDirection: "row",
                      alignItems: "center",
                      gap: 12,
                    })
                    .children(
                      h.view
                        .style({
                          width: 44,
                          height: 44,
                          borderRadius: layout.radiusMd,
                          backgroundColor: theme.colors.accent.soft,
                          alignItems: "center",
                          justifyContent: "center",
                        })
                        .children(
                          ukitIcon(h, {
                            name: "User",
                            size: 22,
                            color: theme.colors.accent.primary,
                          }),
                        ),
                      h.view
                        .style({ flex: 1, gap: 2 })
                        .children(
                          h.text
                            .style({ ...typo.tileLabel })
                            .children(
                              model.authUser !== null
                                ? model.authUser.displayName
                                : "Account & Preferences Sync",
                            ),
                          h.text
                            .style({ ...typo.bodyMuted })
                            .children(
                              model.authUser !== null
                                ? `${model.authUser.provider === "google" ? "Google" : "GitHub"}${model.authUser.email ? ` · ${model.authUser.email}` : ""}`
                                : "Optional sign-in",
                            ),
                        ),
                      model.authUser !== null
                        ? h.view
                            .style({
                              paddingHorizontal: 10,
                              paddingVertical: 4,
                              borderRadius: layout.radiusPill,
                              backgroundColor: theme.colors.status.successSoft,
                            })
                            .children(
                              h.text
                                .style({
                                  ...typo.monoMeta,
                                  color: theme.colors.status.success,
                                  fontWeight: "700",
                                })
                                .children(
                                  model.authUser.provider === "google"
                                    ? "GOOGLE"
                                    : "GITHUB",
                                ),
                            )
                        : null,
                    ),

                  model.authUser === null
                    ? h.view
                        .style({ gap: 10 })
                        .children(
                          h.text
                            .style({ ...typo.bodyMuted, lineHeight: 18 })
                            .children(
                              "Sign in to sync your preferences and unlock cloud backup in future updates. All file tools work 100% offline.",
                            ),
                          h.view
                            .style({ gap: 8 })
                            .children(
                              m3Button(h, {
                                label: isAuthBusy
                                  ? "Connecting..."
                                  : "Continue with Google",
                                variant: "tonal",
                                fullWidth: true,
                                disabled: isAuthBusy,
                                theme,
                                onPress: SettingsMessage.ClickedSignInGoogle(),
                              }),
                              m3Button(h, {
                                label: isAuthBusy
                                  ? "Connecting..."
                                  : "Continue with GitHub",
                                variant: "outlined",
                                fullWidth: true,
                                disabled: isAuthBusy,
                                theme,
                                onPress: SettingsMessage.ClickedSignInGithub(),
                              }),
                            ),
                        )
                    : m3Button(h, {
                        label: isAuthBusy ? "Signing out..." : "Sign Out",
                        icon: "LogOut",
                        variant: "danger",
                        fullWidth: true,
                        disabled: isAuthBusy,
                        theme,
                        onPress: SettingsMessage.ClickedSignOut(),
                      }),
                ),

                // 2. Appearance (5-Theme Switcher)
                m3Card(
                  h,
                  { theme, tone: "surface", padding: 16, style: { gap: 12 } },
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
                            name: "Palette",
                            size: 18,
                            color: theme.colors.accent.primary,
                          }),
                          h.text
                            .style({ ...typo.tileLabel })
                            .children("Appearance"),
                        ),
                      h.text
                        .style({ ...typo.monoMeta })
                        .children(theme.name),
                    ),

                  h.scroll
                    .prop("horizontal", true)
                    .prop("showsHorizontalScrollIndicator", false)
                    .prop("contentContainerStyle", { gap: 10 })
                    .children(
                      ...THEME_LIST.map((candidate) => {
                        const selected = model.themeId === candidate.id;
                        return m3AnimatedThemeCard(
                          h,
                          {
                            key: candidate.id,
                            selected,
                            borderColor: selected
                              ? theme.colors.accent.primary
                              : theme.colors.border.subtle,
                            backgroundColor: candidate.colors.bg.surface,
                            accessibilityLabel: `Switch theme to ${candidate.name}`,
                            style: {
                              width: 132,
                              borderRadius: layout.radiusLg,
                              borderWidth: selected ? 2 : layout.borderWidth,
                              padding: 10,
                              gap: 10,
                              ...m3Elevation(theme, 1),
                            },
                            onPress: SettingsMessage.SelectedTheme({
                              themeId: candidate.id,
                            }),
                          },
                          // Color Preview Bar
                          h.view
                            .prop("skipThemeTransition", true)
                            .style({
                              height: 34,
                              borderRadius: 10,
                              backgroundColor: candidate.colors.bg.canvas,
                              padding: 6,
                              flexDirection: "row",
                              alignItems: "center",
                              justifyContent: "space-between",
                              borderWidth: 1,
                              borderColor: candidate.colors.border.subtle,
                            })
                            .children(
                              h.view
                                .style({
                                  flexDirection: "row",
                                  alignItems: "center",
                                  gap: 5,
                                })
                                .children(
                                  h.view
                                    .prop("skipThemeTransition", true)
                                    .style({
                                      width: 14,
                                      height: 14,
                                      borderRadius: 99,
                                      backgroundColor:
                                        candidate.colors.accent.primary,
                                    }),
                                  h.view
                                    .prop("skipThemeTransition", true)
                                    .style({
                                      width: 14,
                                      height: 14,
                                      borderRadius: 99,
                                      backgroundColor:
                                        candidate.colors.ink.primary,
                                    }),
                                ),
                              selected
                                ? ukitIcon(h, {
                                    name: "CheckCircle2",
                                    size: 16,
                                    color: candidate.colors.accent.primary,
                                  })
                                : null,
                            ),
                          h.view
                            .style({ gap: 2 })
                            .children(
                              h.text
                                .prop("skipThemeTransition", true)
                                .style({
                                  fontSize: 13,
                                  fontWeight: "600",
                                  color: candidate.colors.ink.primary,
                                })
                                .prop("numberOfLines", 1)
                                .children(candidate.name),
                              h.text
                                .prop("skipThemeTransition", true)
                                .style({
                                  fontSize: 11,
                                  color: candidate.colors.ink.secondary,
                                })
                                .prop("numberOfLines", 1)
                                .children(candidate.subtitle),
                            ),
                        );
                      }),
                    ),

                  h.view
                    .style({
                      paddingTop: 12,
                      borderTopWidth: layout.borderWidth,
                      borderTopColor: theme.colors.border.subtle,
                      flexDirection: "row",
                      alignItems: "center",
                      justifyContent: "space-between",
                      gap: 12,
                    })
                    .children(
                      h.view
                        .style({ flex: 1, gap: 2 })
                        .children(
                          h.text
                            .style({ ...typo.tileLabel, fontSize: 14 })
                            .children("Haptic Feedback"),
                          h.text
                            .style({ ...typo.bodyMuted, fontSize: 12 })
                            .children(
                              "Subtle tactile feedback on buttons, drag snaps, and completion",
                            ),
                        ),
                      m3AnimatedSwitch(h, {
                        checked: model.hapticsEnabled,
                        theme,
                        accessibilityLabel: "Toggle haptic feedback",
                        onToggle: ({ checked }) =>
                          SettingsMessage.ToggledHaptics({ checked }),
                      }),
                    ),
                ),

                // 3. Conversion Defaults Card
                m3Card(
                  h,
                  { theme, tone: "surface", padding: 16, style: { gap: 14 } },
                  h.text
                    .style({ ...typo.tileLabel })
                    .children("Conversion Defaults"),

                  h.view
                    .style({ gap: 8 })
                    .children(
                      h.text
                        .style({ ...typo.bodyMuted, fontWeight: "600" })
                        .children("Default Image Compression"),
                      h.view
                        .style({
                          flexDirection: "row",
                          flexWrap: "wrap",
                          gap: 8,
                        })
                        .children(
                          ...(
                            [
                              { label: "Compact 40%", quality: 40 },
                              { label: "Balanced 70%", quality: 70 },
                              { label: "High 85%", quality: 85 },
                            ] as const
                          ).map((opt) =>
                            m3Chip(h, {
                              label: opt.label,
                              active:
                                model.defaultCompressQuality === opt.quality,
                              compact: true,
                              theme,
                              onPress: SettingsMessage.SelectedDefaultQuality({
                                quality: opt.quality,
                              }),
                            }),
                          ),
                        ),
                    ),

                  h.view
                    .style({ gap: 8 })
                    .children(
                      h.text
                        .style({ ...typo.bodyMuted, fontWeight: "600" })
                        .children("Default PDF Paper Size"),
                      h.view
                        .style({ flexDirection: "row", gap: 8 })
                        .children(
                          ...(
                            [
                              { id: "Fit", label: "Fit Image" },
                              { id: "A4", label: "A4" },
                              { id: "Letter", label: "Letter" },
                            ] as const
                          ).map((opt) =>
                            h.view.style({ flex: 1 }).children(
                              m3Chip(h, {
                                label: opt.label,
                                active: model.defaultPdfPageSize === opt.id,
                                compact: true,
                                theme,
                                onPress: SettingsMessage.SelectedDefaultPageSize({
                                  pageSize: opt.id,
                                }),
                              }),
                            ),
                          ),
                        ),
                    ),

                  h.view
                    .style({ gap: 8 })
                    .children(
                      h.text
                        .style({ ...typo.bodyMuted, fontWeight: "600" })
                        .children("Default Image Max Resolution"),
                      h.view
                        .style({ flexDirection: "row", gap: 8 })
                        .children(
                          ...(
                            [
                              { id: "original", label: "Original" },
                              { id: "2048", label: "2048px" },
                              { id: "1080", label: "1080px" },
                            ] as const
                          ).map((opt) =>
                            h.view.style({ flex: 1 }).children(
                              m3Chip(h, {
                                label: opt.label,
                                active:
                                  model.defaultMaxImageResolution === opt.id,
                                compact: true,
                                theme,
                                onPress:
                                  SettingsMessage.SelectedMaxImageResolution({
                                    resolution: opt.id,
                                  }),
                              }),
                            ),
                          ),
                        ),
                      h.text
                        .style({ ...typo.bodyMuted, fontSize: 11.5 })
                        .children(
                          "Downscales oversized camera photos during compression & PDF export.",
                        ),
                    ),

                  h.view
                    .style({ gap: 8 })
                    .children(
                      h.text
                        .style({ ...typo.bodyMuted, fontWeight: "600" })
                        .children("Default Filename Pattern"),
                      h.view
                        .style({ flexDirection: "row", gap: 8 })
                        .children(
                          ...(
                            [
                              { id: "ukit", label: "uKit_" },
                              { id: "date", label: "Date Prefix" },
                              { id: "original", label: "Keep Original" },
                            ] as const
                          ).map((opt) =>
                            h.view.style({ flex: 1 }).children(
                              m3Chip(h, {
                                label: opt.label,
                                active: model.filenamePattern === opt.id,
                                compact: true,
                                theme,
                                onPress:
                                  SettingsMessage.SelectedFilenamePattern({
                                    pattern: opt.id,
                                  }),
                              }),
                            ),
                          ),
                        ),
                    ),

                  h.view
                    .style({
                      paddingTop: 12,
                      borderTopWidth: layout.borderWidth,
                      borderTopColor: theme.colors.border.subtle,
                      flexDirection: "row",
                      alignItems: "center",
                      justifyContent: "space-between",
                      gap: 12,
                    })
                    .children(
                      h.view
                        .style({ flex: 1, gap: 2 })
                        .children(
                          h.text
                            .style({ ...typo.tileLabel, fontSize: 14 })
                            .children("Auto-Clean Temp Cache"),
                          h.text
                            .style({ ...typo.bodyMuted, fontSize: 12 })
                            .children(
                              "Remove temporary cache file right after sharing",
                            ),
                        ),
                      m3AnimatedSwitch(h, {
                        checked: model.autoDeleteTempAfterShare,
                        theme,
                        accessibilityLabel: "Auto-clean temporary cache",
                        onToggle: ({ checked }) =>
                          SettingsMessage.ToggledAutoDeleteTemp({ checked }),
                      }),
                    ),
                ),

                // 4. Local Profile & Storage Card
                m3Card(
                  h,
                  { theme, tone: "surface", padding: 16, style: { gap: 12 } },
                  h.text
                    .style({ ...typo.tileLabel })
                    .children("Local Workspace & Storage"),
                  h.view
                    .style({ gap: 6 })
                    .children(
                      h.text
                        .style({ ...typo.bodyMuted, fontWeight: "600" })
                        .children("Workspace Label"),
                      h.input
                        .value(model.workspaceLabel)
                        .placeholder("On-Device Workspace")
                        .prop("placeholderTextColor", theme.colors.ink.muted)
                        .style({
                          ...typo.bodyFileName,
                          color: theme.colors.ink.primary,
                          backgroundColor: theme.colors.bg.elevated,
                          borderWidth: layout.borderWidth,
                          borderColor: theme.colors.border.subtle,
                          borderRadius: layout.radiusMd,
                          minHeight: layout.minTouchTarget,
                          paddingHorizontal: 14,
                        })
                        .on("input", ({ value }) =>
                          SettingsMessage.UpdatedWorkspaceLabel({ value }),
                        ),
                    ),
                  h.view
                    .style({
                      backgroundColor: theme.colors.bg.elevated,
                      borderRadius: layout.radiusMd,
                      padding: 12,
                      gap: 10,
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
                            .style({ flex: 1, gap: 2 })
                            .children(
                              h.text
                                .style({ ...typo.bodyMuted, fontWeight: "600" })
                                .children("Default Save Location"),
                              h.text
                                .style({
                                  ...typo.monoMeta,
                                  color: theme.colors.accent.primary,
                                  fontWeight: "700",
                                })
                                .prop("numberOfLines", 1)
                                .prop("ellipsizeMode", "middle")
                                .children(
                                  model.saveDirectoryLabel ?? "Default Downloads",
                                ),
                            ),
                          model.saveDirectoryUri !== null
                            ? m3Chip(h, {
                                label: "Reset",
                                compact: true,
                                theme,
                                onPress:
                                  SettingsMessage.ClickedResetSaveDirectory(),
                              })
                            : null,
                        ),
                      m3Button(h, {
                        label: h.isRunning(PickSaveDirectoryCommand)
                          ? "Choosing..."
                          : "Choose Save Folder",
                        icon: "FolderOpen",
                        variant: "outlined",
                        fullWidth: true,
                        disabled:
                          h.isRunning(PickSaveDirectoryCommand) ||
                          h.isRunning(ResetSaveDirectoryCommand),
                        theme,
                        onPress: SettingsMessage.ClickedPickSaveDirectory(),
                      }),
                      h.text
                        .style({ ...typo.monoMeta, fontSize: 10.5 })
                        .prop("numberOfLines", 2)
                        .prop("ellipsizeMode", "middle")
                        .children(model.exportDirectoryUri),
                    ),
                  // Storage & Cache Breakdown
                  h.view
                    .style({
                      backgroundColor: theme.colors.bg.elevated,
                      borderRadius: layout.radiusMd,
                      padding: 12,
                      gap: 10,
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
                          h.text
                            .style({ ...typo.bodyMuted, fontWeight: "600" })
                            .children("Storage & Cache Breakdown"),
                          m3Chip(h, {
                            label: isLoading ? "Refreshing..." : "Refresh",
                            compact: true,
                            theme,
                            onPress: SettingsMessage.ClickedRefreshStorage(),
                          }),
                        ),
                      h.view
                        .style({
                          flexDirection: "row",
                          alignItems: "center",
                          justifyContent: "space-between",
                          gap: 8,
                        })
                        .children(
                          h.view
                            .style({ flex: 1, gap: 2 })
                            .children(
                              h.text
                                .style({ ...typo.tileLabel, fontSize: 13.5 })
                                .children("Temp Working Cache"),
                              h.text
                                .style({ ...typo.monoMeta })
                                .children(formatBytes(model.tempCacheBytes)),
                            ),
                          m3Chip(h, {
                            label: isClearingTemp ? "Clearing..." : "Clear Cache",
                            compact: true,
                            disabled: isClearingTemp || isPurging,
                            theme,
                            onPress: SettingsMessage.ClickedClearTempCache(),
                          }),
                        ),
                      h.view
                        .style({
                          paddingTop: 10,
                          borderTopWidth: layout.borderWidth,
                          borderTopColor: theme.colors.border.subtle,
                          flexDirection: "row",
                          alignItems: "center",
                          justifyContent: "space-between",
                          gap: 8,
                        })
                        .children(
                          h.view
                            .style({ flex: 1, gap: 2 })
                            .children(
                              h.text
                                .style({ ...typo.tileLabel, fontSize: 13.5 })
                                .children("Saved History Outputs"),
                              h.text
                                .style({ ...typo.monoMeta })
                                .children(formatBytes(model.savedOutputsBytes)),
                            ),
                          m3Chip(h, {
                            label: isClearingOutputs
                              ? "Clearing..."
                              : "Clear Outputs",
                            compact: true,
                            disabled: isClearingOutputs || isPurging,
                            theme,
                            onPress: SettingsMessage.ClickedClearSavedOutputs(),
                          }),
                        ),
                    ),
                  m3Button(h, {
                    label: isPurging ? "Purging..." : "Purge All Local Data",
                    icon: "Trash2",
                    variant: "danger",
                    fullWidth: true,
                    disabled: isPurging,
                    theme,
                    onPress: SettingsMessage.ClickedPurgeAll(),
                  }),
                ),
              ),

            m3StatusToastPill(h, {
              revision: model.noticeRevision,
              label: model.noticeMessage,
              placement: "top-overlay",
              icon: "CheckCircle2",
              durationMs: 1800,
              topOffset: 10,
              theme,
            }),
          ),
      );
  },
});
