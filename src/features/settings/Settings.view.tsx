import { SafeArea, Switch } from "@effect/ui-native/kit";
import {
  brutalistButton,
  brutalistPill,
  ukitIcon,
} from "../../components/ui";
import {
  colors,
  hardShadow,
  layout,
  typography,
} from "../../theme/tokens";
import {
  PurgeAllDataCommand,
  SaveSettingsCommand,
} from "./Settings.commands";
import { SettingsMessage } from "./Settings.schema";
import { initSettings, SettingsDef, updateSettings } from "./Settings.update";

export const SettingsComponent = SettingsDef.make({
  init: initSettings,
  update: updateSettings,
  view: (h, model) => {
    const isSaving = h.isRunning(SaveSettingsCommand);
    const isPurging = h.isRunning(PurgeAllDataCommand);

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
                paddingVertical: 14,
                borderBottomWidth: layout.thickBorderWidth,
                borderBottomColor: colors.border.hard,
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "space-between",
              })
              .children(
                h.text
                  .style({ ...typography.screenTitle })
                  .children("SETTINGS"),
                h.view
                  .style({
                    paddingHorizontal: 8,
                    paddingVertical: 4,
                    borderRadius: layout.radiusSm,
                    borderWidth: 1,
                    borderColor: colors.border.muted,
                    backgroundColor: colors.bg.surface,
                  })
                  .children(
                    h.text
                      .style({
                        ...typography.monoMeta,
                        fontSize: 10,
                        fontWeight: "700",
                        color: colors.status.success,
                      })
                      .children("OFFLINE v1.0"),
                  ),
              ),

            // Banners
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
                      .on("press", SettingsMessage.DismissedNotice())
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
                      .on("press", SettingsMessage.DismissedNotice())
                      .children(
                        ukitIcon(h, {
                          name: "X",
                          size: 15,
                          color: colors.status.success,
                        }),
                      ),
                  )
              : null,

            h.scroll
              .style({ flex: 1 })
              .contentContainerStyle({
                paddingHorizontal: layout.screenPaddingH,
                paddingTop: 16,
                paddingBottom: 28,
                gap: 18,
              })
              .children(
                // 1. Account / Local Profile Card
                h.view
                  .style({
                    backgroundColor: colors.bg.surface,
                    borderWidth: layout.borderWidth,
                    borderColor: colors.border.hard,
                    borderRadius: layout.radiusMd,
                    padding: 16,
                    gap: 14,
                    ...hardShadow,
                  })
                  .children(
                    h.view
                      .style({
                        flexDirection: "row",
                        alignItems: "center",
                        gap: 12,
                      })
                      .children(
                        h.view
                          .style({
                            width: 48,
                            height: 48,
                            borderRadius: layout.radiusSm,
                            borderWidth: layout.borderWidth,
                            borderColor: colors.border.hard,
                            backgroundColor: colors.bg.elevated,
                            alignItems: "center",
                            justifyContent: "center",
                          })
                          .children(
                            ukitIcon(h, {
                              name: "UserSquare2",
                              size: 26,
                              color: colors.accent.primary,
                            }),
                          ),
                        h.view
                          .style({ flex: 1, gap: 4 })
                          .children(
                            h.text
                              .style({ ...typography.tileLabel })
                              .children("LOCAL ACCOUNT PROFILE"),
                            h.view
                              .style({
                                alignSelf: "flex-start",
                                paddingHorizontal: 6,
                                paddingVertical: 2,
                                borderRadius: layout.radiusSm,
                                borderWidth: 1,
                                borderColor: colors.border.muted,
                                backgroundColor: colors.bg.canvas,
                              })
                              .children(
                                h.text
                                  .style({
                                    ...typography.monoMeta,
                                    fontSize: 10,
                                    color: colors.accent.primary,
                                    fontWeight: "700",
                                  })
                                  .children("LOCAL MODE — NO CLOUD SYNC"),
                              ),
                          ),
                      ),

                    h.view
                      .style({ gap: 6 })
                      .children(
                        h.text
                          .style({ ...typography.monoMeta })
                          .children("DISPLAY NAME"),
                        h.input
                          .value(model.displayName)
                          .placeholder("Local Operator")
                          .prop("placeholderTextColor", colors.ink.secondary)
                          .style({
                            ...typography.bodyFileName,
                            color: colors.ink.primary,
                            backgroundColor: colors.bg.elevated,
                            borderWidth: layout.borderWidth,
                            borderColor: colors.border.muted,
                            borderRadius: layout.radiusSm,
                            minHeight: layout.minTouchTarget,
                            paddingHorizontal: 12,
                          })
                          .on("input", ({ value }) =>
                            SettingsMessage.UpdatedDisplayName({ value }),
                          ),
                      ),

                    h.view
                      .style({ gap: 6 })
                      .children(
                        h.text
                          .style({ ...typography.monoMeta })
                          .children("LOCAL WORKSPACE LABEL"),
                        h.input
                          .value(model.workspaceLabel)
                          .placeholder("On-Device Workspace")
                          .prop("placeholderTextColor", colors.ink.secondary)
                          .style({
                            ...typography.bodyFileName,
                            color: colors.ink.primary,
                            backgroundColor: colors.bg.elevated,
                            borderWidth: layout.borderWidth,
                            borderColor: colors.border.muted,
                            borderRadius: layout.radiusSm,
                            minHeight: layout.minTouchTarget,
                            paddingHorizontal: 12,
                          })
                          .on("input", ({ value }) =>
                            SettingsMessage.UpdatedWorkspaceLabel({ value }),
                          ),
                      ),

                    brutalistButton(h, {
                      label: isSaving ? "SAVING..." : "SAVE PROFILE",
                      variant: "primary",
                      fullWidth: true,
                      disabled: isSaving,
                      onPress: SettingsMessage.ClickedSaveProfile(),
                    }),

                    // Future Cloud Sync Slot (disabled v2.0)
                    h.view
                      .style({
                        paddingTop: 10,
                        borderTopWidth: 1,
                        borderTopColor: colors.border.muted,
                        flexDirection: "row",
                        alignItems: "center",
                        justifyContent: "space-between",
                        opacity: 0.6,
                      })
                      .children(
                        h.view
                          .style({ gap: 2 })
                          .children(
                            h.text
                              .style({ ...typography.tileLabel, fontSize: 13 })
                              .children("Cloud Sync & Backup"),
                            h.text
                              .style({ ...typography.monoMeta, fontSize: 11 })
                              .children("Planned for v2.0 — disabled in v1.0"),
                          ),
                        h.view
                          .style({
                            paddingHorizontal: 8,
                            paddingVertical: 4,
                            borderRadius: layout.radiusSm,
                            borderWidth: 1,
                            borderColor: colors.border.muted,
                          })
                          .children(
                            h.text
                              .style({ ...typography.monoMeta, fontSize: 10 })
                              .children("v2.0"),
                          ),
                      ),
                  ),

                // 2. Conversion Defaults
                h.view
                  .style({
                    backgroundColor: colors.bg.surface,
                    borderWidth: layout.borderWidth,
                    borderColor: colors.border.muted,
                    borderRadius: layout.radiusMd,
                    padding: 16,
                    gap: 14,
                  })
                  .children(
                    h.text
                      .style({ ...typography.screenTitle, fontSize: 14 })
                      .children("CONVERSION DEFAULTS"),

                    h.view
                      .style({ gap: 8 })
                      .children(
                        h.text
                          .style({ ...typography.monoMeta })
                          .children("DEFAULT IMAGE COMPRESSION QUALITY"),
                        h.view
                          .style({
                            flexDirection: "row",
                            flexWrap: "wrap",
                            gap: 8,
                          })
                          .children(
                            ...(
                              [
                                { label: "40% COMPACT", quality: 40 },
                                { label: "70% BALANCED", quality: 70 },
                                { label: "85% SHARP", quality: 85 },
                              ] as const
                            ).map((opt) =>
                              brutalistPill(h, {
                                label: opt.label,
                                active:
                                  model.defaultCompressQuality === opt.quality,
                                compact: true,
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
                          .style({ ...typography.monoMeta })
                          .children("DEFAULT PDF PAGE SIZE"),
                        h.view
                          .style({ flexDirection: "row", gap: 8 })
                          .children(
                            ...(
                              [
                                { id: "Fit", label: "FIT IMAGE" },
                                { id: "A4", label: "A4" },
                                { id: "Letter", label: "LETTER" },
                              ] as const
                            ).map((opt) =>
                              h.view
                                .style({ flex: 1 })
                                .children(
                                  brutalistPill(h, {
                                    label: opt.label,
                                    active:
                                      model.defaultPdfPageSize === opt.id,
                                    compact: true,
                                    onPress:
                                      SettingsMessage.SelectedDefaultPageSize({
                                        pageSize: opt.id,
                                      }),
                                  }),
                                ),
                            ),
                          ),
                      ),

                    h.view
                      .style({
                        paddingTop: 10,
                        borderTopWidth: 1,
                        borderTopColor: colors.border.muted,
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
                              .style({ ...typography.tileLabel, fontSize: 13 })
                              .children("Auto-Delete Temp After Share"),
                            h.text
                              .style({ ...typography.monoMeta, fontSize: 11 })
                              .children(
                                "Remove temporary cache file immediately after sharing",
                              ),
                          ),
                        Switch(h, {
                          props: {
                            checked: model.autoDeleteTempAfterShare,
                            thumbColor: colors.ink.primary,
                            trackColor: {
                              false: colors.bg.elevated,
                              true: colors.accent.primary,
                            },
                          },
                          onToggle: ({ checked }) =>
                            SettingsMessage.ToggledAutoDeleteTemp({ checked }),
                        }),
                      ),
                  ),

                // 3. Storage & System
                h.view
                  .style({
                    backgroundColor: colors.bg.surface,
                    borderWidth: layout.borderWidth,
                    borderColor: colors.border.muted,
                    borderRadius: layout.radiusMd,
                    padding: 16,
                    gap: 12,
                  })
                  .children(
                    h.text
                      .style({ ...typography.screenTitle, fontSize: 14 })
                      .children("STORAGE & SYSTEM"),
                    h.view
                      .style({ gap: 4 })
                      .children(
                        h.text
                          .style({ ...typography.monoMeta })
                          .children("EXPORT DIRECTORY"),
                        h.text
                          .style({
                            ...typography.monoMeta,
                            color: colors.ink.primary,
                          })
                          .prop("numberOfLines", 1)
                          .prop("ellipsizeMode", "middle")
                          .children(model.exportDirectoryUri),
                      ),
                    brutalistButton(h, {
                      label: isPurging
                        ? "PURGING..."
                        : "PURGE ALL HISTORY & CACHE",
                      variant: "danger",
                      icon: "Trash2",
                      fullWidth: true,
                      shadow: false,
                      disabled: isPurging,
                      onPress: SettingsMessage.ClickedPurgeAll(),
                    }),
                    h.text
                      .style({
                        ...typography.monoMeta,
                        textAlign: "center",
                        marginTop: 4,
                      })
                      .children("uKit v1.0.0 — Expo SDK 58"),
                  ),
              ),
          ),
      );
  },
});
