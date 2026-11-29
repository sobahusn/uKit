import { Subscription } from "@effect/ui";
import { SafeArea } from "@effect/ui-native/kit";
import { Stream } from "effect";
import {
  m3Button,
  m3Card,
  m3Chip,
  m3ProgressBar,
  m3StatusToastPill,
  ukitIcon,
  ukitImage,
} from "../../components/ui";
import { resolveOutputFileName } from "../../core/FileSystemLayer";
import { themeChangesStream } from "../../core/SettingsLayer";
import {
  formatBytes,
  getTheme,
  layout,
  makeTypography,
} from "../../theme/themes";
import {
  ApplyPresetToAllPagesCommand,
  CaptureCameraScanCommand,
  EnhanceScanPageCommand,
  ExportScannedPdfCommand,
  ImportScanPhotosCommand,
  PickUCamSaveDirectoryCommand,
  ResetUCamSaveDirectoryCommand,
  ShareExportedPdfCommand,
} from "./UCam.commands";
import { type ScanPreset, UCamMessage } from "./UCam.schema";
import { initUCam, UCamDef, updateUCam } from "./UCam.update";

const UCamThemeSub = Subscription.make(
  "ucam/theme",
  themeChangesStream.pipe(
    Stream.map((themeId) => UCamMessage.ThemeChanged({ themeId })),
  ),
);

const PRESET_OPTIONS: readonly {
  readonly id: ScanPreset;
  readonly label: string;
}[] = [
  { id: "original", label: "Original" },
  { id: "magic-color", label: "Magic Color" },
  { id: "bw-document", label: "B&W Document" },
  { id: "grayscale", label: "Grayscale" },
];

export const UCamComponent = UCamDef.make({
  init: initUCam,
  update: updateUCam,
  subscriptions: () => [UCamThemeSub],
  view: (h, model) => {
    const theme = getTheme(model.themeId);
    const typo = makeTypography(theme);

    const isCapturing =
      h.isRunning(CaptureCameraScanCommand) ||
      h.isRunning(ImportScanPhotosCommand);
    const isEnhancing =
      h.isRunning(EnhanceScanPageCommand) ||
      h.isRunning(ApplyPresetToAllPagesCommand);
    const isExporting = h.isRunning(ExportScannedPdfCommand);
    const isPickingDir =
      h.isRunning(PickUCamSaveDirectoryCommand) ||
      h.isRunning(ResetUCamSaveDirectoryCommand);

    const activePage = model.pages[model.activeIndex];
    const pageCount = model.pages.length;
    const resolvedPdfName = resolveOutputFileName(
      model.outputFileName,
      "ukit-scan.pdf",
      "pdf",
    );
    const activeSaveLabel = model.saveDirectoryLabel ?? "Default Downloads";

    return SafeArea(h)
      .style({ flex: 1, backgroundColor: theme.colors.bg.canvas })
      .children(
        h.view
          .style({ flex: 1, backgroundColor: theme.colors.bg.canvas })
          .children(
            // Material Top App Bar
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
                h.view
                  .style({
                    flexDirection: "row",
                    alignItems: "center",
                    gap: 8,
                  })
                  .children(
                    ukitIcon(h, {
                      name: "ScanLine",
                      size: 20,
                      color: theme.colors.accent.primary,
                    }),
                    h.text
                      .style({ ...typo.screenTitle })
                      .children("UCam Scanner"),
                  ),
                pageCount > 0
                  ? h.view
                      .style({
                        paddingHorizontal: 10,
                        paddingVertical: 4,
                        borderRadius: layout.radiusPill,
                        backgroundColor: theme.colors.accent.soft,
                      })
                      .children(
                        h.text
                          .style({
                            ...typo.monoMeta,
                            color: theme.colors.accent.primary,
                            fontWeight: "700",
                          })
                          .children(`Page ${model.activeIndex + 1} of ${pageCount}`),
                      )
                  : h.view
                      .style({
                        paddingHorizontal: 10,
                        paddingVertical: 4,
                        borderRadius: layout.radiusPill,
                        backgroundColor: theme.colors.bg.tonal,
                      })
                      .children(
                        h.text
                          .style({
                            ...typo.monoMeta,
                            color: theme.colors.status.success,
                            fontWeight: "600",
                          })
                          .children("100% On-Device"),
                      ),
              ),

            // Error / Notice Banners
            model.errorMessage !== null
              ? h.view
                  .style({
                    marginHorizontal: layout.screenPaddingH,
                    marginBottom: 8,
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
                      .on("press", UCamMessage.DismissedBanner())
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
                pageCount === 0
                  ? m3Card(
                      h,
                      {
                        theme,
                        tone: "surface",
                        radius: layout.radiusXl,
                        padding: 22,
                        style: { gap: 16 },
                      },
                      h.view
                        .style({
                          borderWidth: 1,
                          borderStyle: "dashed",
                          borderColor: theme.colors.accent.primary,
                          borderRadius: layout.radiusLg,
                          backgroundColor: theme.colors.bg.elevated,
                          paddingVertical: 28,
                          paddingHorizontal: 16,
                          alignItems: "center",
                          gap: 10,
                        })
                        .children(
                          ukitIcon(h, {
                            name: "ScanLine",
                            size: 36,
                            color: theme.colors.accent.primary,
                          }),
                          h.text
                            .style({ ...typo.screenTitle, fontSize: 18 })
                            .children("Smart Document Scanner"),
                          h.text
                            .style({ ...typo.bodyMuted, textAlign: "center" })
                            .children(
                              "Capture paper documents or import photos to crop, enhance clarity, and export a clean multi-page PDF.",
                            ),
                        ),
                      h.view
                        .style({ gap: 10 })
                        .children(
                          m3Button(h, {
                            label: isCapturing
                              ? "Capturing..."
                              : "Scan with Camera",
                            icon: "Camera",
                            variant: "filled",
                            fullWidth: true,
                            disabled: isCapturing,
                            theme,
                            onPress: UCamMessage.ClickedScanCamera({
                              preset: model.activePreset,
                            }),
                          }),
                          m3Button(h, {
                            label: isCapturing
                              ? "Importing..."
                              : "Import Photos",
                            icon: "ImagePlus",
                            variant: "tonal",
                            fullWidth: true,
                            disabled: isCapturing,
                            theme,
                            onPress: UCamMessage.ClickedImportPhotos({
                              preset: model.activePreset,
                            }),
                          }),
                        ),
                    )
                  : h.view
                      .style({ gap: 16 })
                      .children(
                        // Live Document Stage Preview
                        activePage !== undefined
                          ? m3Card(
                              h,
                              {
                                theme,
                                tone: "surface",
                                radius: layout.radiusXl,
                                padding: 14,
                                style: { gap: 12 },
                              },
                              h.view
                                .style({
                                  flexDirection: "row",
                                  alignItems: "center",
                                  justifyContent: "space-between",
                                  gap: 8,
                                })
                                .children(
                                  h.text
                                    .style({ ...typo.bodyFileName, flex: 1 })
                                    .prop("numberOfLines", 1)
                                    .prop("ellipsizeMode", "middle")
                                    .children(activePage.name),
                                  h.view
                                    .style({
                                      flexDirection: "row",
                                      alignItems: "center",
                                      gap: 6,
                                    })
                                    .children(
                                      m3Chip(h, {
                                        label:
                                          activePage.cropMode === "a4-crop"
                                            ? "A4 Crop"
                                            : "Full Frame",
                                        icon: "Crop",
                                        active:
                                          activePage.cropMode === "a4-crop",
                                        compact: true,
                                        theme,
                                        onPress: UCamMessage.ToggledCropMode({
                                          pageId: activePage.id,
                                        }),
                                      }),
                                      h.view
                                        .style({
                                          width: 34,
                                          height: 34,
                                          borderRadius: 10,
                                          backgroundColor:
                                            theme.colors.status.dangerSoft,
                                          alignItems: "center",
                                          justifyContent: "center",
                                        })
                                        .prop("role", "button")
                                        .prop(
                                          "accessibilityLabel",
                                          "Remove current scan page",
                                        )
                                        .on(
                                          "press",
                                          UCamMessage.RemovedPage({
                                            pageId: activePage.id,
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
                                ),

                              h.view
                                .style({
                                  width: "100%",
                                  height: 260,
                                  borderRadius: layout.radiusLg,
                                  backgroundColor: theme.colors.bg.elevated,
                                  alignItems: "center",
                                  justifyContent: "center",
                                  overflow: "hidden",
                                })
                                .children(
                                  ukitImage(h, {
                                    uri: activePage.enhancedUri,
                                    width: 320,
                                    height: 256,
                                    borderRadius: layout.radiusMd,
                                    resizeMode: "contain",
                                  }),
                                ),

                              isEnhancing
                                ? m3ProgressBar(h, {
                                    progress: 65,
                                    label: "Applying scan enhancement...",
                                    theme,
                                  })
                                : h.view
                                    .style({
                                      flexDirection: "row",
                                      alignItems: "center",
                                      justifyContent: "space-between",
                                    })
                                    .children(
                                      h.text
                                        .style({ ...typo.monoMeta })
                                        .children(
                                          `${formatBytes(activePage.size)}${activePage.width !== undefined && activePage.height !== undefined ? ` · ${activePage.width}×${activePage.height}` : ""}`,
                                        ),
                                      h.view
                                        .style({
                                          flexDirection: "row",
                                          gap: 6,
                                        })
                                        .children(
                                          model.activeIndex > 0
                                            ? m3Chip(h, {
                                                label: "Prev",
                                                icon: "ChevronLeft",
                                                compact: true,
                                                theme,
                                                onPress:
                                                  UCamMessage.SelectedPageIndex({
                                                    index: model.activeIndex - 1,
                                                  }),
                                              })
                                            : null,
                                          model.activeIndex < pageCount - 1
                                            ? m3Chip(h, {
                                                label: "Next",
                                                icon: "ChevronRight",
                                                compact: true,
                                                theme,
                                                onPress:
                                                  UCamMessage.SelectedPageIndex({
                                                    index: model.activeIndex + 1,
                                                  }),
                                              })
                                            : null,
                                        ),
                                    ),
                            )
                          : null,

                        // Page Strip & Reordering
                        m3Card(
                          h,
                          { theme, tone: "surface", padding: 14, style: { gap: 10 } },
                          h.view
                            .style({
                              flexDirection: "row",
                              alignItems: "center",
                              justifyContent: "space-between",
                              gap: 8,
                            })
                            .children(
                              h.text
                                .style({ ...typo.tileLabel })
                                .children(`Scanned Pages (${pageCount})`),
                              h.view
                                .style({ flexDirection: "row", gap: 6 })
                                .children(
                                  m3Chip(h, {
                                    label: "Camera",
                                    icon: "Camera",
                                    compact: true,
                                    theme,
                                    onPress: UCamMessage.ClickedScanCamera({
                                      preset: model.activePreset,
                                    }),
                                  }),
                                  m3Chip(h, {
                                    label: "Gallery",
                                    icon: "Plus",
                                    compact: true,
                                    theme,
                                    onPress: UCamMessage.ClickedImportPhotos({
                                      preset: model.activePreset,
                                    }),
                                  }),
                                ),
                            ),
                          h.scroll
                            .prop("horizontal", true)
                            .prop("showsHorizontalScrollIndicator", false)
                            .prop("contentContainerStyle", { gap: 8 })
                            .children(
                              ...model.pages.map((page, index) => {
                                const isCurrent = index === model.activeIndex;
                                return h.view
                                  .key(page.id)
                                  .style({
                                    width: 72,
                                    borderRadius: layout.radiusMd,
                                    borderWidth: isCurrent ? 2 : layout.borderWidth,
                                    borderColor: isCurrent
                                      ? theme.colors.accent.primary
                                      : theme.colors.border.subtle,
                                    backgroundColor: isCurrent
                                      ? theme.colors.accent.soft
                                      : theme.colors.bg.elevated,
                                    padding: 5,
                                    gap: 4,
                                    alignItems: "center",
                                  })
                                  .prop("role", "button")
                                  .prop(
                                    "accessibilityLabel",
                                    `Select page ${index + 1}`,
                                  )
                                  .on(
                                    "press",
                                    UCamMessage.SelectedPageIndex({ index }),
                                  )
                                  .children(
                                    ukitImage(h, {
                                      uri: page.enhancedUri,
                                      width: 60,
                                      height: 76,
                                      borderRadius: 8,
                                      resizeMode: "cover",
                                    }),
                                    h.text
                                      .style({
                                        ...typo.monoMeta,
                                        fontSize: 10.5,
                                        fontWeight: isCurrent ? "700" : "500",
                                        color: isCurrent
                                          ? theme.colors.accent.primary
                                          : theme.colors.ink.primary,
                                      })
                                      .children(`#${index + 1}`),
                                    pageCount > 1
                                      ? h.view
                                          .style({
                                            flexDirection: "row",
                                            gap: 6,
                                          })
                                          .children(
                                            index > 0
                                              ? h.view
                                                  .style({
                                                    padding: 4,
                                                    borderRadius: 6,
                                                    backgroundColor:
                                                      theme.colors.bg.surface,
                                                  })
                                                  .prop("role", "button")
                                                  .on(
                                                    "press",
                                                    UCamMessage.MovedPage({
                                                      fromIndex: index,
                                                      toIndex: index - 1,
                                                    }),
                                                  )
                                                  .children(
                                                    ukitIcon(h, {
                                                      name: "ChevronLeft",
                                                      size: 12,
                                                      color:
                                                        theme.colors.ink.primary,
                                                    }),
                                                  )
                                              : null,
                                            index < pageCount - 1
                                              ? h.view
                                                  .style({
                                                    padding: 4,
                                                    borderRadius: 6,
                                                    backgroundColor:
                                                      theme.colors.bg.surface,
                                                  })
                                                  .prop("role", "button")
                                                  .on(
                                                    "press",
                                                    UCamMessage.MovedPage({
                                                      fromIndex: index,
                                                      toIndex: index + 1,
                                                    }),
                                                  )
                                                  .children(
                                                    ukitIcon(h, {
                                                      name: "ChevronRight",
                                                      size: 12,
                                                      color:
                                                        theme.colors.ink.primary,
                                                    }),
                                                  )
                                              : null,
                                          )
                                      : null,
                                  );
                              }),
                            ),
                        ),

                        // Smart Image Enhancement Presets
                        m3Card(
                          h,
                          { theme, tone: "surface", padding: 16, style: { gap: 12 } },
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
                                })
                                .children(
                                  ukitIcon(h, {
                                    name: "Wand2",
                                    size: 18,
                                    color: theme.colors.accent.primary,
                                  }),
                                  h.text
                                    .style({ ...typo.tileLabel })
                                    .children("Enhance Filter"),
                                ),
                              pageCount > 1
                                ? m3Chip(h, {
                                    label: "Apply All",
                                    compact: true,
                                    theme,
                                    onPress:
                                      UCamMessage.ClickedApplyPresetToAll(),
                                  })
                                : null,
                            ),
                          h.scroll
                            .prop("horizontal", true)
                            .prop("showsHorizontalScrollIndicator", false)
                            .prop("contentContainerStyle", { gap: 8 })
                            .children(
                              ...PRESET_OPTIONS.map((preset) =>
                                m3Chip(h, {
                                  label: preset.label,
                                  active: model.activePreset === preset.id,
                                  compact: true,
                                  theme,
                                  onPress: UCamMessage.SelectedPreset({
                                    preset: preset.id,
                                  }),
                                }),
                              ),
                            ),
                        ),

                        // Output File Name, Paper Size & Save Location
                        m3Card(
                          h,
                          { theme, tone: "surface", padding: 16, style: { gap: 12 } },
                          h.text
                            .style({ ...typo.tileLabel })
                            .children("Export Options"),
                          h.view
                            .style({ gap: 6 })
                            .children(
                              h.text
                                .style({ ...typo.bodyMuted, fontWeight: "600" })
                                .children("Output File Name"),
                              h.view
                                .style({
                                  flexDirection: "row",
                                  alignItems: "center",
                                  gap: 8,
                                })
                                .children(
                                  h.input
                                    .value(model.outputFileName)
                                    .placeholder("ukit-scan")
                                    .prop(
                                      "placeholderTextColor",
                                      theme.colors.ink.muted,
                                    )
                                    .prop("autoCapitalize", "none")
                                    .prop("autoCorrect", false)
                                    .style({
                                      flex: 1,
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
                                      UCamMessage.UpdatedOutputFileName({
                                        name: value,
                                      }),
                                    ),
                                  h.view
                                    .style({
                                      minHeight: layout.minTouchTarget,
                                      paddingHorizontal: 14,
                                      borderRadius: layout.radiusMd,
                                      borderWidth: layout.borderWidth,
                                      borderColor: theme.colors.border.focus,
                                      backgroundColor: theme.colors.bg.tonal,
                                      alignItems: "center",
                                      justifyContent: "center",
                                    })
                                    .prop(
                                      "accessibilityLabel",
                                      "Locked file extension .pdf",
                                    )
                                    .children(
                                      h.text
                                        .style({
                                          ...typo.monoMeta,
                                          fontSize: 13.5,
                                          fontWeight: "700",
                                          color: theme.colors.accent.primary,
                                        })
                                        .children(".pdf"),
                                    ),
                                ),
                              h.text
                                .style({ ...typo.monoMeta, fontSize: 11 })
                                .children(
                                  `Saves as ${resolvedPdfName} (extension locked)`,
                                ),
                            ),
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
                                    active: model.pdfPageSize === opt.id,
                                    compact: true,
                                    theme,
                                    onPress: UCamMessage.SelectedPdfPageSize({
                                      pageSize: opt.id,
                                    }),
                                  }),
                                ),
                              ),
                            ),
                          h.view
                            .style({
                              flexDirection: "row",
                              alignItems: "center",
                              justifyContent: "space-between",
                              gap: 8,
                              paddingTop: 4,
                            })
                            .children(
                              h.view
                                .style({
                                  minHeight: 40,
                                  flex: 1,
                                  borderRadius: layout.radiusMd,
                                  borderWidth: layout.borderWidth,
                                  borderColor: theme.colors.border.subtle,
                                  backgroundColor: theme.colors.bg.elevated,
                                  paddingHorizontal: 12,
                                  flexDirection: "row",
                                  alignItems: "center",
                                  gap: 8,
                                  opacity: isPickingDir ? 0.5 : 1,
                                })
                                .prop("role", "button")
                                .on(
                                  "press",
                                  UCamMessage.ClickedPickSaveDirectory(),
                                )
                                .children(
                                  ukitIcon(h, {
                                    name: "FolderOpen",
                                    size: 16,
                                    color: theme.colors.accent.primary,
                                  }),
                                  h.text
                                    .style({ ...typo.bodyMuted, flex: 1 })
                                    .prop("numberOfLines", 1)
                                    .children(activeSaveLabel),
                                ),
                              model.saveDirectoryUri !== null
                                ? m3Chip(h, {
                                    label: "Reset",
                                    compact: true,
                                    theme,
                                    onPress:
                                      UCamMessage.ClickedResetSaveDirectory(),
                                  })
                                : null,
                            ),
                        ),

                        // Exported PDF Result Card
                        model.exportedPdf !== null
                          ? m3Card(
                              h,
                              { theme, tone: "tonal", padding: 14, style: { gap: 10 } },
                              h.view
                                .style({
                                  flexDirection: "row",
                                  alignItems: "center",
                                  justifyContent: "space-between",
                                  gap: 8,
                                })
                                .children(
                                  h.text
                                    .style({ ...typo.bodyFileName, flex: 1 })
                                    .prop("numberOfLines", 1)
                                    .children(model.exportedPdf.name),
                                  h.text
                                    .style({ ...typo.monoMeta })
                                    .children(formatBytes(model.exportedPdf.size)),
                                ),
                              m3Button(h, {
                                label: h.isRunning(ShareExportedPdfCommand)
                                  ? "Opening Share Sheet..."
                                  : "Share PDF",
                                icon: "Share2",
                                variant: "tonal",
                                fullWidth: true,
                                disabled: h.isRunning(ShareExportedPdfCommand),
                                theme,
                                onPress: UCamMessage.ClickedShareExportedPdf({
                                  uri: model.exportedPdf.uri,
                                }),
                              }),
                            )
                          : null,

                        // Primary Actions: Export as PDF & Open in Workspace
                        h.view
                          .style({ gap: 10 })
                          .children(
                            m3Button(h, {
                              label: isExporting
                                ? "Generating PDF..."
                                : "Export as PDF",
                              icon: "Download",
                              variant: "filled",
                              fullWidth: true,
                              disabled: isExporting || isEnhancing,
                              theme,
                              onPress: UCamMessage.ClickedExportPdf(),
                            }),
                            m3Button(h, {
                              label: "Open in Workspace",
                              icon: "ArrowRight",
                              variant: "tonal",
                              fullWidth: true,
                              disabled: isEnhancing || isExporting,
                              theme,
                              onPress: UCamMessage.ClickedOpenInWorkspace(),
                            }),
                            m3Button(h, {
                              label: "Clear Scan Batch",
                              variant: "ghost",
                              fullWidth: true,
                              theme,
                              onPress: UCamMessage.ClickedResetBatch(),
                            }),
                          ),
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
