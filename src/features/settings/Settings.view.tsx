import { Subscription } from "effect/ui";
import { SafeArea } from "@effect/ui-native/kit";
import { Stream } from "effect";
import {
  m3AnimatedSwitch,
  m3AnimatedThemeCard,
  m3Button,
  m3Card,
  m3Chip,
  m3Collapsible,
  m3ConfirmDeleteDialog,
  m3ErrorBanner,
  m3SettingsDivider,
  m3SettingsGroup,
  m3SettingsInlineOptions,
  m3SettingsRow,
  ukitGuestAvatar,
  ukitIcon,
} from "../../components/ui";
import { authChangesStream } from "../../core/AuthLayer";
import { themeChangesStream } from "../../core/SettingsLayer";
import {
  cacheSizeUpdatesStream,
  computeCacheUsageMetrics,
} from "../../core/storage/cacheMetrics";
import { guestProfileUpdatesStream } from "../../core/storage/guestProfile";
import { DEFAULT_SAVE_DIRECTORY_LABEL } from "../../core/storage/saveLocation";
import {
  SOCIABUZZ_SUPPORT_URL,
  TRAKTEER_SUPPORT_URL,
} from "../../core/storage/supportMilestone";
import {
  getTheme,
  layout,
  m3Elevation,
  makeTypography,
  THEME_LIST,
} from "../../theme/themes";
import { formatBytes } from "../../utils/formatters";
import {
  ClearSavedOutputsCommand,
  ClearTempCacheCommand,
  LoadSettingsCommand,
  PickSaveDirectoryCommand,
  PurgeAllDataCommand,
  ResetSaveDirectoryCommand,
  SaveSettingsCommand,
  SetThemeCommand,
} from "./Settings.commands";
import { SettingsMessage } from "./Settings.schema";
import { initSettings, SettingsDef, updateSettings } from "./Settings.update";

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

const SettingsCacheSub = Subscription.make(
  "settings/cache",
  cacheSizeUpdatesStream.pipe(
    Stream.map((tempCacheBytes) =>
      SettingsMessage.CacheMetricsUpdated({ tempCacheBytes }),
    ),
  ),
);

const SettingsGuestProfileSub = Subscription.make(
  "settings/guestProfile",
  guestProfileUpdatesStream.pipe(
    Stream.map((profile) =>
      SettingsMessage.GuestProfileChanged({ displayName: profile.displayName }),
    ),
  ),
);

function formatResolutionLabel(mode: "original" | "2048" | "1080"): string {
  switch (mode) {
    case "2048":
      return "2048px";
    case "1080":
      return "1080px";
    case "original":
      return "Original";
  }
}

function formatPatternLabel(pattern: "original" | "ukit" | "date"): string {
  switch (pattern) {
    case "ukit":
      return "uKit_";
    case "date":
      return "Date";
    case "original":
      return "Original";
  }
}

export const SettingsComponent = SettingsDef.make({
  init: initSettings,
  update: updateSettings,
  subscriptions: () => [
    SettingsThemeSub,
    SettingsAuthSub,
    SettingsCacheSub,
    SettingsGuestProfileSub,
  ],
  view: (h, model) => {
    const theme = getTheme(model.themeId);
    const typo = makeTypography(theme);
    const cacheMetrics = computeCacheUsageMetrics(model.tempCacheBytes);
    const isLoading = h.isRunning(LoadSettingsCommand);
    const isSaving =
      h.isRunning(SaveSettingsCommand) ||
      h.isRunning(SetThemeCommand) ||
      h.isRunning(PickSaveDirectoryCommand) ||
      h.isRunning(ResetSaveDirectoryCommand);
    const isPurging = h.isRunning(PurgeAllDataCommand);
    const isClearingTemp = h.isRunning(ClearTempCacheCommand);
    const isClearingOutputs = h.isRunning(ClearSavedOutputsCommand);

    return SafeArea(h)
      .prop("edges", ["top", "left", "right"])
      .style({ flex: 1, backgroundColor: theme.colors.bg.canvas })
      .children(
        h.view
          .style({ flex: 1, backgroundColor: theme.colors.bg.canvas })
          .children(
            // Compact Header with smooth inline auto-save pill
            h.view
              .style({
                paddingHorizontal: layout.screenPaddingH,
                paddingVertical: 12,
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 10,
              })
              .children(
                h.view
                  .style({ gap: 1 })
                  .children(
                    h.text.style({ ...typo.screenTitle }).children("Settings"),
                    h.text
                      .style({ ...typo.monoMeta, fontSize: 11 })
                      .children(
                        isLoading
                          ? "Syncing..."
                          : isSaving
                            ? "Saving..."
                            : "Auto-save enabled",
                      ),
                  ),
              ),

            // Dismissible Error Banner
            m3ErrorBanner(h, {
              message: model.errorMessage,
              onDismiss: SettingsMessage.DismissedNotice(),
              theme,
              marginHorizontal: layout.screenPaddingH,
              marginBottom: 8,
            }),

            // Categorized Grouped Settings List
            h.scroll
              .style({ flex: 1 })
              .prop("contentContainerStyle", {
                paddingHorizontal: layout.screenPaddingH,
                paddingBottom: 28,
                gap: 16,
              })
              .children(
                // 1. ACCOUNT & PROFILE
                m3SettingsGroup(
                  h,
                  { title: "Profile & Workspace", theme },
                  h.view
                    .style({
                      minHeight: 64,
                      paddingHorizontal: 14,
                      paddingVertical: 10,
                      flexDirection: "row",
                      alignItems: "center",
                      justifyContent: "space-between",
                      gap: 12,
                    })
                    .prop("role", "button")
                    .prop("accessibilityLabel", "Edit Guest Profile")
                    .on("press", SettingsMessage.ClickedEditProfile())
                    .children(
                      ukitGuestAvatar(h, { size: 42, theme }),
                      h.view
                        .style({ flex: 1, gap: 2 })
                        .children(
                          h.text
                            .style({ ...typo.tileLabel })
                            .prop("numberOfLines", 1)
                            .children(model.guestDisplayName),
                          h.text
                            .style({ ...typo.bodyMuted, fontSize: 12 })
                            .children("Local Guest Profile • Offline"),
                        ),
                      m3Chip(h, {
                        label: "Edit Profile",
                        compact: true,
                        theme,
                        onPress: SettingsMessage.ClickedEditProfile(),
                      }),
                    ),
                  m3SettingsDivider(h, theme),
                  m3SettingsRow(h, {
                    icon: "SlidersHorizontal",
                    title: "Workspace Label",
                    theme,
                    rightContent: h.input
                      .value(model.workspaceLabel)
                      .placeholder("On-Device Workspace")
                      .prop("placeholderTextColor", theme.colors.ink.muted)
                      .style({
                        width: 156,
                        textAlign: "right",
                        fontSize: 13,
                        fontWeight: "500",
                        color: theme.colors.ink.secondary,
                        backgroundColor: theme.colors.bg.elevated,
                        borderRadius: 8,
                        paddingHorizontal: 10,
                        paddingVertical: 6,
                      })
                      .on("input", ({ value }) =>
                        SettingsMessage.UpdatedWorkspaceLabel({ value }),
                      ),
                  }),
                ),

                // 2. APPEARANCE
                m3SettingsGroup(
                  h,
                  { title: "Appearance", theme },
                  m3SettingsRow(h, {
                    icon: "Palette",
                    title: `Theme • ${theme.name}`,
                    showChevron: true,
                    chevronDown: model.expandedSection === "theme",
                    accessibilityLabel: "Toggle theme selector",
                    theme,
                    onPress: SettingsMessage.ToggledSettingsSection({
                      section: "theme",
                    }),
                    rightContent: h.view.style({
                      width: 12,
                      height: 12,
                      borderRadius: 99,
                      backgroundColor: theme.colors.accent.primary,
                    }),
                  }),
                  m3Collapsible(
                    h,
                    {
                      expanded: model.expandedSection === "theme",
                      fallbackHeight: 124,
                    },
                    m3SettingsDivider(h, theme),
                    h.scroll
                      .prop("horizontal", true)
                      .prop("showsHorizontalScrollIndicator", false)
                      .prop("contentContainerStyle", {
                        paddingHorizontal: 14,
                        paddingVertical: 12,
                        gap: 10,
                      })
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
                                width: 120,
                                borderRadius: layout.radiusMd,
                                borderWidth: selected ? 2 : layout.borderWidth,
                                padding: 9,
                                gap: 8,
                                ...m3Elevation(theme, 1),
                              },
                              onPress: SettingsMessage.SelectedTheme({
                                themeId: candidate.id,
                              }),
                            },
                            h.view
                              .prop("skipThemeTransition", true)
                              .style({
                                height: 30,
                                borderRadius: 8,
                                backgroundColor: candidate.colors.bg.canvas,
                                padding: 5,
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
                                    gap: 4,
                                  })
                                  .children(
                                    h.view
                                      .prop("skipThemeTransition", true)
                                      .style({
                                        width: 12,
                                        height: 12,
                                        borderRadius: 99,
                                        backgroundColor:
                                          candidate.colors.accent.primary,
                                      }),
                                    h.view
                                      .prop("skipThemeTransition", true)
                                      .style({
                                        width: 12,
                                        height: 12,
                                        borderRadius: 99,
                                        backgroundColor:
                                          candidate.colors.ink.primary,
                                      }),
                                  ),
                                selected
                                  ? ukitIcon(h, {
                                      name: "CheckCircle2",
                                      size: 14,
                                      color: candidate.colors.accent.primary,
                                    })
                                  : null,
                              ),
                            h.view.style({ gap: 1 }).children(
                              h.text
                                .prop("skipThemeTransition", true)
                                .style({
                                  fontSize: 12.5,
                                  fontWeight: "600",
                                  color: candidate.colors.ink.primary,
                                })
                                .prop("numberOfLines", 1)
                                .children(candidate.name),
                              h.text
                                .prop("skipThemeTransition", true)
                                .style({
                                  fontSize: 10.5,
                                  color: candidate.colors.ink.secondary,
                                })
                                .prop("numberOfLines", 1)
                                .children(candidate.subtitle),
                            ),
                          );
                        }),
                      ),
                  ),
                ),

                // 3. FILE & CONVERSION DEFAULTS
                m3SettingsGroup(
                  h,
                  { title: "File & Conversion Defaults", theme },
                  m3SettingsRow(h, {
                    icon: "SlidersHorizontal",
                    title: "Default Image Quality",
                    valueLabel: `${model.defaultCompressQuality}%`,
                    showChevron: true,
                    chevronDown: model.expandedSection === "quality",
                    theme,
                    onPress: SettingsMessage.ToggledSettingsSection({
                      section: "quality",
                    }),
                  }),
                  m3Collapsible(
                    h,
                    {
                      expanded: model.expandedSection === "quality",
                      fallbackHeight: 50,
                    },
                    m3SettingsInlineOptions(h, {
                      theme,
                      items: (
                        [
                          { label: "40%", quality: 40 },
                          { label: "70%", quality: 70 },
                          { label: "85%", quality: 85 },
                        ] as const
                      ).map((opt) => ({
                        label: opt.label,
                        active: model.defaultCompressQuality === opt.quality,
                        onPress: SettingsMessage.SelectedDefaultQuality({
                          quality: opt.quality,
                        }),
                      })),
                    }),
                  ),
                  m3SettingsDivider(h, theme),

                  m3SettingsRow(h, {
                    icon: "Maximize2",
                    title: "Max Image Resolution",
                    valueLabel: formatResolutionLabel(
                      model.defaultMaxImageResolution,
                    ),
                    showChevron: true,
                    chevronDown: model.expandedSection === "resolution",
                    theme,
                    onPress: SettingsMessage.ToggledSettingsSection({
                      section: "resolution",
                    }),
                  }),
                  m3Collapsible(
                    h,
                    {
                      expanded: model.expandedSection === "resolution",
                      fallbackHeight: 50,
                    },
                    m3SettingsInlineOptions(h, {
                      theme,
                      items: (
                        [
                          { id: "original", label: "Original" },
                          { id: "2048", label: "2048px" },
                          { id: "1080", label: "1080px" },
                        ] as const
                      ).map((opt) => ({
                        label: opt.label,
                        active: model.defaultMaxImageResolution === opt.id,
                        onPress: SettingsMessage.SelectedMaxImageResolution({
                          resolution: opt.id,
                        }),
                      })),
                    }),
                  ),
                  m3SettingsDivider(h, theme),

                  m3SettingsRow(h, {
                    icon: "FileText",
                    title: "Default PDF Paper",
                    valueLabel: model.defaultPdfPageSize,
                    showChevron: true,
                    chevronDown: model.expandedSection === "paper",
                    theme,
                    onPress: SettingsMessage.ToggledSettingsSection({
                      section: "paper",
                    }),
                  }),
                  m3Collapsible(
                    h,
                    {
                      expanded: model.expandedSection === "paper",
                      fallbackHeight: 50,
                    },
                    m3SettingsInlineOptions(h, {
                      theme,
                      items: (
                        [
                          { id: "Fit", label: "Fit" },
                          { id: "A4", label: "A4" },
                          { id: "Letter", label: "Letter" },
                        ] as const
                      ).map((opt) => ({
                        label: opt.label,
                        active: model.defaultPdfPageSize === opt.id,
                        onPress: SettingsMessage.SelectedDefaultPageSize({
                          pageSize: opt.id,
                        }),
                      })),
                    }),
                  ),
                  m3SettingsDivider(h, theme),

                  m3SettingsRow(h, {
                    icon: "Tag",
                    title: "Filename Pattern",
                    valueLabel: formatPatternLabel(model.filenamePattern),
                    showChevron: true,
                    chevronDown: model.expandedSection === "filename",
                    theme,
                    onPress: SettingsMessage.ToggledSettingsSection({
                      section: "filename",
                    }),
                  }),
                  m3Collapsible(
                    h,
                    {
                      expanded: model.expandedSection === "filename",
                      fallbackHeight: 50,
                    },
                    m3SettingsInlineOptions(h, {
                      theme,
                      items: (
                        [
                          { id: "ukit", label: "uKit_" },
                          { id: "date", label: "Date" },
                          { id: "original", label: "Original" },
                        ] as const
                      ).map((opt) => ({
                        label: opt.label,
                        active: model.filenamePattern === opt.id,
                        onPress: SettingsMessage.SelectedFilenamePattern({
                          pattern: opt.id,
                        }),
                      })),
                    }),
                  ),
                  m3SettingsDivider(h, theme),

                  m3SettingsRow(h, {
                    icon: "FolderOpen",
                    title: "Save Location",
                    valueLabel:
                      model.saveDirectoryLabel ?? DEFAULT_SAVE_DIRECTORY_LABEL,
                    disabled:
                      h.isRunning(PickSaveDirectoryCommand) ||
                      h.isRunning(ResetSaveDirectoryCommand),
                    theme,
                    onPress: SettingsMessage.ClickedPickSaveDirectory(),
                  }),
                  m3SettingsInlineOptions(h, {
                    theme,
                    items: [
                      {
                        label: "Change Folder",
                        active: false,
                        onPress: SettingsMessage.ClickedPickSaveDirectory(),
                      },
                      {
                        label: "Reset Default",
                        active: model.saveDirectoryUri === null,
                        onPress: SettingsMessage.ClickedResetSaveDirectory(),
                      },
                    ],
                  }),
                ),

                // 4. STORAGE & CACHE
                m3SettingsGroup(
                  h,
                  { title: "Storage & Cache", theme },
                  m3SettingsRow(h, {
                    icon: "Smartphone",
                    title: "Haptic Feedback",
                    theme,
                    rightContent: m3AnimatedSwitch(h, {
                      checked: model.hapticsEnabled,
                      theme,
                      accessibilityLabel: "Toggle haptic feedback",
                      onToggle: ({ checked }) =>
                        SettingsMessage.ToggledHaptics({ checked }),
                    }),
                  }),
                  m3SettingsDivider(h, theme),

                  m3SettingsRow(h, {
                    icon: "RefreshCw",
                    title: "Auto-Clean Temp After Share",
                    theme,
                    rightContent: m3AnimatedSwitch(h, {
                      checked: model.autoDeleteTempAfterShare,
                      theme,
                      accessibilityLabel: "Auto-clean temporary cache",
                      onToggle: ({ checked }) =>
                        SettingsMessage.ToggledAutoDeleteTemp({ checked }),
                    }),
                  }),
                  m3SettingsDivider(h, theme),

                  h.view
                    .style({ padding: 12 })
                    .children(
                      m3Card(
                        h,
                        {
                          theme,
                          tone: "elevated",
                          radius: 18,
                          padding: 14,
                          style: { gap: 12 },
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
                            backgroundColor: theme.colors.bg.canvas,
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
                          label: isClearingTemp ? "Clearing..." : "Clear Cache",
                          variant: "danger",
                          icon: "Trash2",
                          fullWidth: true,
                          disabled:
                            isClearingTemp ||
                            isPurging ||
                            model.tempCacheBytes === 0,
                          theme,
                          onPress: SettingsMessage.RequestedClearCacheConfirm(),
                        }),
                      ),
                    ),
                  m3SettingsDivider(h, theme),

                  m3SettingsRow(h, {
                    icon: "Trash2",
                    title: "History Outputs",
                    subtitle: formatBytes(model.savedOutputsBytes),
                    theme,
                    rightContent: m3Chip(h, {
                      label: isClearingOutputs ? "..." : "Clear",
                      compact: true,
                      disabled: isClearingOutputs || isPurging,
                      theme,
                      onPress: SettingsMessage.ClickedClearSavedOutputs(),
                    }),
                  }),
                  m3SettingsDivider(h, theme),

                  m3SettingsRow(h, {
                    icon: "ShieldAlert",
                    title: isPurging ? "Purging..." : "Purge All Local Data",
                    destructive: true,
                    showChevron: true,
                    disabled: isPurging,
                    theme,
                    onPress: SettingsMessage.ClickedPurgeAll(),
                  }),
                ),

                // 5. ABOUT & SUPPORT
                m3SettingsGroup(
                  h,
                  { title: "About & Support", theme },
                  m3SettingsRow(h, {
                    icon: "Heart",
                    title: "Support Indie Development",
                    theme,
                    rightContent: h.view
                      .style({ flexDirection: "row", gap: 6 })
                      .children(
                        m3Chip(h, {
                          label: "Trakteer",
                          compact: true,
                          theme,
                          onPress: SettingsMessage.ClickedOpenSupportUrl({
                            url: TRAKTEER_SUPPORT_URL,
                          }),
                        }),
                        m3Chip(h, {
                          label: "SociaBuzz",
                          compact: true,
                          theme,
                          onPress: SettingsMessage.ClickedOpenSupportUrl({
                            url: SOCIABUZZ_SUPPORT_URL,
                          }),
                        }),
                      ),
                  }),
                  m3SettingsDivider(h, theme),
                  m3SettingsRow(h, {
                    icon: "Info",
                    title: "uKit Mobile v1.1.0 • 100% On-Device",
                    valueLabel: "Offline",
                    theme,
                  }),
                  m3SettingsDivider(h, theme),
                  m3SettingsRow(h, {
                    icon: "Wand2",
                    title: "Replay Welcome Screen",
                    showChevron: true,
                    theme,
                    onPress: SettingsMessage.ClickedReplayWelcome(),
                  }),
                ),
              ),

            m3ConfirmDeleteDialog(h, {
              visible: model.confirmClearCacheVisible,
              title: "Clear Temporary Cache?",
              message: "This action cannot be undone.",
              confirmLabel: "Yes",
              cancelLabel: "Cancel",
              theme,
              onConfirm: SettingsMessage.ClickedClearTempCache(),
              onCancel: SettingsMessage.CancelledClearCacheConfirm(),
            }),
          ),
      );
  },
});
