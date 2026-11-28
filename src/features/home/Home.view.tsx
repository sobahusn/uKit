import type { Native } from "@effect/ui-native";
import { Modal, SafeArea } from "@effect/ui-native/kit";
import {
  brutalistButton,
  brutalistPill,
  type UkitIconName,
  ukitIcon,
} from "../../components/ui";
import {
  colors,
  hardShadow,
  layout,
  typography,
} from "../../theme/tokens";
import type { UkitActionId } from "../../utils/mimeDetector";
import { WorkspaceComponent } from "../workspace/Workspace.view";
import {
  ClearTempCacheFromDrawerCommand,
  PickDropzoneDocumentsCommand,
  PickDropzoneGalleryCommand,
  PickForToolCommand,
} from "./Home.commands";
import {
  type HomeCategory,
  HomeMessage,
  type HomeMessageType,
  type HomeModelType,
} from "./Home.schema";
import { HomeDef, initHome, updateHome } from "./Home.update";

interface ToolSpec {
  readonly action: UkitActionId;
  readonly category: Exclude<HomeCategory, "ALL">;
  readonly title: string;
  readonly description: string;
  readonly icon: UkitIconName;
  readonly tag: string;
}

const TOOL_CATALOG: readonly ToolSpec[] = [
  {
    action: "pdf-merge",
    category: "PDF",
    title: "Merge PDF",
    description: "Combine multiple PDFs into one",
    icon: "FilePlus2",
    tag: "MERGE",
  },
  {
    action: "pdf-split",
    category: "PDF",
    title: "Split PDF",
    description: "Extract custom page ranges",
    icon: "Scissors",
    tag: "SPLIT",
  },
  {
    action: "pdf-rotate",
    category: "PDF",
    title: "Rotate PDF",
    description: "Rotate pages 90°, 180°, or 270°",
    icon: "RotateCw",
    tag: "ROTATE",
  },
  {
    action: "pdf-to-images",
    category: "PDF",
    title: "PDF to Image",
    description: "Export PDF pages to JPG or PNG",
    icon: "FileImage",
    tag: "PDF→IMG",
  },
  {
    action: "images-to-pdf",
    category: "PDF",
    title: "Image to PDF",
    description: "Pack images into A4 or Letter PDF",
    icon: "Images",
    tag: "IMG→PDF",
  },
  {
    action: "image-compress",
    category: "IMAGE",
    title: "Compress Image",
    description: "Shrink bytes with quality presets",
    icon: "Minimize2",
    tag: "COMPRESS",
  },
  {
    action: "image-convert",
    category: "IMAGE",
    title: "Convert Format",
    description: "Convert between JPG, PNG, WEBP",
    icon: "RefreshCw",
    tag: "CONVERT",
  },
  {
    action: "image-resize-crop",
    category: "IMAGE",
    title: "Resize & Crop",
    description: "Crop aspect ratio or resize width",
    icon: "Crop",
    tag: "CROP",
  },
  {
    action: "markup-to-pdf",
    category: "MARKUP",
    title: "Markdown to PDF",
    description: "Print Markdown or HTML to PDF",
    icon: "FileCode2",
    tag: "MD→PDF",
  },
];

type HomeH = Native.H<HomeMessageType>;

function chunkPairs<T>(items: readonly T[]): readonly (readonly T[])[] {
  const rows: T[][] = [];
  for (let i = 0; i < items.length; i += 2) {
    rows.push(items.slice(i, i + 2));
  }
  return rows;
}

function renderDrawerSection(
  h: HomeH,
  heading: string,
  tools: readonly ToolSpec[],
) {
  return h.view
    .style({ gap: 6 })
    .children(
      h.text
        .style({
          ...typography.monoMeta,
          fontSize: 10,
          letterSpacing: 1,
          color: colors.ink.secondary,
          marginTop: 8,
          marginBottom: 2,
        })
        .children(heading),
      ...tools.map((tool) =>
        h.view
          .key(`drawer-${tool.action}`)
          .style({
            minHeight: layout.minTouchTarget,
            paddingHorizontal: 10,
            borderRadius: layout.radiusSm,
            borderWidth: 1,
            borderColor: colors.border.muted,
            backgroundColor: colors.bg.surface,
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "space-between",
          })
          .prop("role", "button")
          .prop("accessibilityLabel", tool.title)
          .on("press", HomeMessage.ClickedTool({ action: tool.action }))
          .children(
            h.view
              .style({ flexDirection: "row", alignItems: "center", gap: 10 })
              .children(
                ukitIcon(h, {
                  name: tool.icon,
                  size: 18,
                  color: colors.accent.primary,
                }),
                h.text
                  .style({ ...typography.tileLabel, fontSize: 13 })
                  .children(tool.title),
              ),
            h.text
              .style({ ...typography.monoMeta, fontSize: 10 })
              .children(tool.tag),
          ),
      ),
    );
}

function renderToolGrid(h: HomeH, model: HomeModelType) {
  const visibleTools =
    model.activeCategory === "ALL"
      ? TOOL_CATALOG
      : TOOL_CATALOG.filter((t) => t.category === model.activeCategory);

  const pairs = chunkPairs(visibleTools);

  return h.view
    .style({ gap: 12 })
    .children(
      ...pairs.map((pair, rowIndex) =>
        h.view
          .key(`grid-row-${rowIndex}`)
          .style({ flexDirection: "row", gap: 12 })
          .children(
            ...pair.map((tool) =>
              h.view
                .key(tool.action)
                .style({
                  flex: 1,
                  backgroundColor: colors.bg.surface,
                  borderWidth: layout.borderWidth,
                  borderColor: colors.border.hard,
                  borderRadius: layout.radiusMd,
                  padding: 12,
                  gap: 12,
                  ...hardShadow,
                })
                .prop("role", "button")
                .prop("accessibilityLabel", tool.title)
                .on("press", HomeMessage.ClickedTool({ action: tool.action }))
                .children(
                  h.view
                    .style({
                      flexDirection: "row",
                      alignItems: "flex-start",
                      justifyContent: "space-between",
                      gap: 8,
                    })
                    .children(
                      h.view
                        .style({
                          width: 36,
                          height: 36,
                          borderRadius: layout.radiusSm,
                          borderWidth: 1.5,
                          borderColor: colors.border.hard,
                          backgroundColor: colors.bg.elevated,
                          alignItems: "center",
                          justifyContent: "center",
                        })
                        .children(
                          ukitIcon(h, {
                            name: tool.icon,
                            size: 20,
                            color: colors.accent.primary,
                          }),
                        ),
                      h.view
                        .style({
                          paddingHorizontal: 6,
                          paddingVertical: 3,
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
                              fontWeight: "700",
                              color: colors.ink.primary,
                            })
                            .children(tool.tag),
                        ),
                    ),
                  h.view
                    .style({ gap: 3 })
                    .children(
                      h.text
                        .style({ ...typography.tileLabel })
                        .children(tool.title),
                      h.text
                        .style({
                          ...typography.monoMeta,
                          fontSize: 11,
                          lineHeight: 15,
                        })
                        .prop("numberOfLines", 2)
                        .children(tool.description),
                    ),
                ),
            ),
            pair.length === 1 ? h.view.style({ flex: 1 }) : null,
          ),
      ),
    );
}

export const HomeComponent = HomeDef.make({
  init: initHome,
  update: updateHome,
  view: (h, model) => {
    const isPicking =
      h.isRunning(PickDropzoneDocumentsCommand) ||
      h.isRunning(PickDropzoneGalleryCommand) ||
      h.isRunning(PickForToolCommand);
    const isClearing = h.isRunning(ClearTempCacheFromDrawerCommand);

    const pdfTools = TOOL_CATALOG.filter((t) => t.category === "PDF");
    const imageTools = TOOL_CATALOG.filter((t) => t.category === "IMAGE");
    const markupTools = TOOL_CATALOG.filter((t) => t.category === "MARKUP");

    return SafeArea(h)
      .style({ flex: 1, backgroundColor: colors.bg.canvas })
      .children(
        h.view
          .style({ flex: 1, backgroundColor: colors.bg.canvas })
          .children(
            // Top Header Bar
            h.view
              .style({
                paddingHorizontal: layout.screenPaddingH,
                paddingVertical: 12,
                borderBottomWidth: layout.thickBorderWidth,
                borderBottomColor: colors.border.hard,
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "space-between",
              })
              .children(
                h.view
                  .style({ flexDirection: "row", alignItems: "center", gap: 12 })
                  .children(
                    h.view
                      .style({
                        width: 40,
                        height: 40,
                        borderRadius: layout.radiusSm,
                        borderWidth: layout.borderWidth,
                        borderColor: colors.border.hard,
                        backgroundColor: colors.bg.surface,
                        alignItems: "center",
                        justifyContent: "center",
                      })
                      .prop("role", "button")
                      .prop("accessibilityLabel", "Open Quick-Jump Drawer")
                      .on("press", HomeMessage.OpenedDrawer())
                      .children(
                        ukitIcon(h, {
                          name: "Menu",
                          size: 20,
                          color: colors.ink.primary,
                        }),
                      ),
                    h.text.style({ ...typography.wordmark }).children("uKit"),
                  ),
                h.view
                  .style({
                    paddingHorizontal: 10,
                    paddingVertical: 6,
                    borderRadius: layout.radiusSm,
                    borderWidth: 1,
                    borderColor: colors.border.muted,
                    backgroundColor: colors.bg.surface,
                    flexDirection: "row",
                    alignItems: "center",
                    gap: 6,
                  })
                  .children(
                    ukitIcon(h, {
                      name: "WifiOff",
                      size: 13,
                      color: colors.accent.primary,
                    }),
                    h.text
                      .style({
                        ...typography.monoMeta,
                        fontSize: 11,
                        fontWeight: "700",
                        color: colors.ink.primary,
                      })
                      .children("[ 100% OFFLINE ]"),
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
                        width: 32,
                        height: 32,
                        alignItems: "center",
                        justifyContent: "center",
                      })
                      .prop("role", "button")
                      .on("press", HomeMessage.DismissedNotice())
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
                        width: 32,
                        height: 32,
                        alignItems: "center",
                        justifyContent: "center",
                      })
                      .prop("role", "button")
                      .on("press", HomeMessage.DismissedNotice())
                      .children(
                        ukitIcon(h, {
                          name: "X",
                          size: 15,
                          color: colors.status.success,
                        }),
                      ),
                  )
              : null,

            // Main Scroll Content
            h.scroll
              .style({ flex: 1 })
              .contentContainerStyle({
                paddingHorizontal: layout.screenPaddingH,
                paddingTop: 16,
                paddingBottom: 28,
                gap: 18,
              })
              .children(
                // Hero Smart Dropzone Card
                h.view
                  .style({
                    backgroundColor: colors.bg.surface,
                    borderWidth: layout.thickBorderWidth,
                    borderStyle: "dashed",
                    borderColor: colors.accent.primary,
                    borderRadius: layout.radiusMd,
                    padding: 18,
                    gap: 14,
                    ...hardShadow,
                  })
                  .children(
                    h.view
                      .style({ alignItems: "center", gap: 8 })
                      .children(
                        ukitIcon(h, {
                          name: "FolderUp",
                          size: 32,
                          color: colors.accent.primary,
                        }),
                        h.text
                          .style({
                            ...typography.screenTitle,
                            fontSize: 16,
                            textAlign: "center",
                          })
                          .children("DROP OR SELECT FILES"),
                        h.text
                          .style({
                            ...typography.monoMeta,
                            textAlign: "center",
                          })
                          .children(
                            "Auto-detects format — PDF, Images, Markdown",
                          ),
                      ),
                    h.view
                      .style({ flexDirection: "row", gap: 10 })
                      .children(
                        h.view
                          .style({ flex: 1 })
                          .children(
                            brutalistButton(h, {
                              label: isPicking
                                ? "OPENING..."
                                : "[ + DOCUMENTS ]",
                              variant: "secondary",
                              icon: "FolderOpen",
                              fullWidth: true,
                              shadow: false,
                              disabled: isPicking,
                              onPress: HomeMessage.ClickedDropzoneDocuments(),
                            }),
                          ),
                        h.view
                          .style({ flex: 1 })
                          .children(
                            brutalistButton(h, {
                              label: isPicking
                                ? "OPENING..."
                                : "[ + GALLERY ]",
                              variant: "secondary",
                              icon: "ImagePlus",
                              fullWidth: true,
                              shadow: false,
                              disabled: isPicking,
                              onPress: HomeMessage.ClickedDropzoneGallery(),
                            }),
                          ),
                      ),
                  ),

                // Category Filter Tabs
                h.view
                  .style({ gap: 10 })
                  .children(
                    h.text
                      .style({ ...typography.screenTitle, fontSize: 14 })
                      .children("TOOLBOX"),
                    h.scroll
                      .horizontal()
                      .contentContainerStyle({ gap: 8 })
                      .children(
                        ...(["ALL", "PDF", "IMAGE", "MARKUP"] as const).map(
                          (cat) =>
                            brutalistPill(h, {
                              label: cat,
                              active: model.activeCategory === cat,
                              compact: true,
                              onPress: HomeMessage.SelectedCategory({
                                category: cat,
                              }),
                            }),
                        ),
                      ),
                  ),

                // 2-Column Tool Grid
                renderToolGrid(h, model),
              ),
          ),

        // Hamburger Quick-Jump Drawer Modal
        model.drawerOpen &&
          Modal(h, {
            transparent: true,
            animationType: "fade",
            onRequestClose: HomeMessage.ClosedDrawer(),
          }).children(
            h.view
              .style({
                flex: 1,
                flexDirection: "row",
                backgroundColor: "rgba(0, 0, 0, 0.6)",
              })
              .children(
                SafeArea(h)
                  .style({
                    width: "78%",
                    height: "100%",
                    backgroundColor: colors.bg.canvas,
                    borderRightWidth: layout.thickBorderWidth,
                    borderRightColor: colors.border.hard,
                  })
                  .children(
                    h.view
                      .style({ flex: 1 })
                      .children(
                        h.view
                          .style({
                            paddingHorizontal: 16,
                            paddingVertical: 14,
                            borderBottomWidth: layout.thickBorderWidth,
                            borderBottomColor: colors.border.hard,
                            flexDirection: "row",
                            alignItems: "center",
                            justifyContent: "space-between",
                          })
                          .children(
                            h.text
                              .style({ ...typography.wordmark })
                              .children("uKit QUICK JUMP"),
                            h.view
                              .style({
                                width: 38,
                                height: 38,
                                borderRadius: layout.radiusSm,
                                borderWidth: layout.borderWidth,
                                borderColor: colors.border.hard,
                                alignItems: "center",
                                justifyContent: "center",
                              })
                              .prop("role", "button")
                              .prop("accessibilityLabel", "Close drawer")
                              .on("press", HomeMessage.ClosedDrawer())
                              .children(
                                ukitIcon(h, {
                                  name: "X",
                                  size: 18,
                                  color: colors.ink.primary,
                                }),
                              ),
                          ),
                        h.scroll
                          .style({ flex: 1 })
                          .contentContainerStyle({
                            paddingHorizontal: 14,
                            paddingVertical: 12,
                            gap: 8,
                          })
                          .children(
                            renderDrawerSection(h, "PDF TOOLS", pdfTools),
                            renderDrawerSection(h, "IMAGE TOOLS", imageTools),
                            renderDrawerSection(h, "MARKUP TOOLS", markupTools),
                            h.text
                              .style({
                                ...typography.monoMeta,
                                fontSize: 10,
                                letterSpacing: 1,
                                color: colors.ink.secondary,
                                marginTop: 12,
                                marginBottom: 2,
                              })
                              .children("SYSTEM"),
                            h.view
                              .style({
                                minHeight: layout.minTouchTarget,
                                paddingHorizontal: 10,
                                borderRadius: layout.radiusSm,
                                borderWidth: 1,
                                borderColor: colors.status.danger,
                                backgroundColor: colors.bg.surface,
                                flexDirection: "row",
                                alignItems: "center",
                                gap: 10,
                              })
                              .prop("role", "button")
                              .on("press", HomeMessage.ClickedClearTempCache())
                              .children(
                                ukitIcon(h, {
                                  name: "Trash2",
                                  size: 17,
                                  color: colors.status.danger,
                                }),
                                h.text
                                  .style({
                                    ...typography.tileLabel,
                                    fontSize: 13,
                                    color: colors.status.danger,
                                  })
                                  .children(
                                    isClearing
                                      ? "Clearing Temp Cache..."
                                      : "Clear Temp Cache",
                                  ),
                              ),
                            h.view
                              .style({
                                minHeight: layout.minTouchTarget,
                                paddingHorizontal: 10,
                                borderRadius: layout.radiusSm,
                                borderWidth: 1,
                                borderColor: colors.border.muted,
                                backgroundColor: colors.bg.surface,
                                flexDirection: "row",
                                alignItems: "center",
                                gap: 10,
                              })
                              .prop("role", "button")
                              .on("press", HomeMessage.OpenedAbout())
                              .children(
                                ukitIcon(h, {
                                  name: "Info",
                                  size: 17,
                                  color: colors.ink.primary,
                                }),
                                h.text
                                  .style({
                                    ...typography.tileLabel,
                                    fontSize: 13,
                                  })
                                  .children("About uKit (Offline v1.0)"),
                              ),
                          ),
                      ),
                  ),
                h.view
                  .style({ flex: 1 })
                  .prop("role", "button")
                  .prop("accessibilityLabel", "Dismiss drawer")
                  .on("press", HomeMessage.ClosedDrawer()),
              ),
          ),

        // About Modal
        model.aboutOpen &&
          Modal(h, {
            transparent: true,
            animationType: "fade",
            onRequestClose: HomeMessage.ClosedAbout(),
          }).children(
            h.view
              .style({
                flex: 1,
                backgroundColor: "rgba(0, 0, 0, 0.72)",
                justifyContent: "center",
                paddingHorizontal: 24,
              })
              .children(
                h.view
                  .style({
                    backgroundColor: colors.bg.surface,
                    borderWidth: layout.thickBorderWidth,
                    borderColor: colors.border.hard,
                    borderRadius: layout.radiusMd,
                    padding: 20,
                    gap: 12,
                    ...hardShadow,
                  })
                  .children(
                    h.text
                      .style({ ...typography.screenTitle })
                      .children("ABOUT uKit (OFFLINE v1.0)"),
                    h.text
                      .style({
                        ...typography.monoMeta,
                        fontSize: 12,
                        lineHeight: 18,
                        color: colors.ink.primary,
                      })
                      .children(
                        "uKit executes every PDF, image, and Markdown conversion 100% locally on your device using pdf-lib, expo-image-manipulator, and expo-print. Zero cloud uploads.",
                      ),
                    brutalistButton(h, {
                      label: "CLOSE",
                      variant: "primary",
                      fullWidth: true,
                      onPress: HomeMessage.ClosedAbout(),
                    }),
                  ),
              ),
          ),

        // Active Workspace Modal
        model.workspaceSession !== null &&
          Modal(h, {
            animationType: "slide",
            onRequestClose: HomeMessage.ClosedWorkspace(),
          }).children(
            WorkspaceComponent(h, {
              key: model.workspaceSession.id,
              props: {
                initialFiles: model.workspaceSession.files,
                preselectedAction: model.workspaceSession.preselectedAction,
                defaultQuality: model.defaultQuality,
                defaultPageSize: model.defaultPageSize,
              },
              onEmit: {
                Closed: () => HomeMessage.ClosedWorkspace(),
              },
            }),
          ),
      );
  },
});
