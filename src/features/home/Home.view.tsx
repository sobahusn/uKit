import { Subscription } from "@effect/ui";
import type { Native } from "@effect/ui-native";
import { SafeArea } from "@effect/ui-native/kit";
import { Stream } from "effect";
import {
  m3Button,
  m3Card,
  m3Chip,
  type UkitIconName,
  ukitIcon,
} from "../../components/ui";
import { authChangesStream } from "../../core/AuthLayer";
import { themeChangesStream } from "../../core/SettingsLayer";
import { workspaceHandoffStream } from "../../core/WorkspaceHandoff";
import {
  type AppTheme,
  getTheme,
  layout,
  m3Elevation,
  makeTypography,
} from "../../theme/themes";
import type { UkitActionId } from "../../utils/mimeDetector";
import { WorkspaceComponent } from "../workspace/Workspace.view";
import {
  PickDropzoneDocumentsCommand,
  PickDropzoneGalleryCommand,
  PickForToolCommand,
} from "./Home.commands";
import {
  type HomeCategory,
  HomeMessage,
  type HomeMessageType,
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
    description: "Combine multiple PDFs in order",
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
    title: "Rotate & Organize",
    description: "Rotate pages 90°, 180°, or 270°",
    icon: "RotateCw",
    tag: "ORGANIZE",
  },
  {
    action: "pdf-watermark",
    category: "PDF",
    title: "Watermark PDF",
    description: "Stamp diagonal or corner text",
    icon: "Stamp",
    tag: "WATERMARK",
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
    description: "Pack photos into A4 or Letter PDF",
    icon: "Images",
    tag: "IMG→PDF",
  },
  {
    action: "image-compress",
    category: "IMAGE",
    title: "Compress Image",
    description: "Reduce size with quality presets",
    icon: "Minimize2",
    tag: "COMPRESS",
  },
  {
    action: "image-convert",
    category: "IMAGE",
    title: "Convert Format",
    description: "Convert JPG, PNG, and WEBP",
    icon: "RefreshCw",
    tag: "CONVERT",
  },
  {
    action: "image-resize-crop",
    category: "IMAGE",
    title: "Resize & Crop",
    description: "Resize width or lock aspect ratio",
    icon: "Crop",
    tag: "CROP",
  },
  {
    action: "image-strip-exif",
    category: "IMAGE",
    title: "Strip EXIF Metadata",
    description: "Erase GPS & camera tags locally",
    icon: "ShieldAlert",
    tag: "PRIVACY",
  },
  {
    action: "markup-to-pdf",
    category: "ARCHIVE_UTILS",
    title: "Markdown to PDF",
    description: "Render .md or .html into PDF",
    icon: "FileCode2",
    tag: "MD→PDF",
  },
  {
    action: "zip-compress",
    category: "ARCHIVE_UTILS",
    title: "Compress to ZIP",
    description: "Bundle files into a .zip archive",
    icon: "FileArchive",
    tag: "ZIP",
  },
  {
    action: "zip-extract",
    category: "ARCHIVE_UTILS",
    title: "Extract ZIP",
    description: "Inspect and unpack .zip files",
    icon: "FileArchive",
    tag: "UNZIP",
  },
  {
    action: "qr-generate",
    category: "ARCHIVE_UTILS",
    title: "QR Code Generator",
    description: "Create offline PNG or SVG codes",
    icon: "QrCode",
    tag: "QR",
  },
];

const CATEGORY_TABS: readonly {
  readonly id: HomeCategory;
  readonly label: string;
}[] = [
  { id: "ALL", label: "All" },
  { id: "PDF", label: "PDF" },
  { id: "IMAGE", label: "Image" },
  { id: "ARCHIVE_UTILS", label: "Archive & Utils" },
];

type HomeH = Native.H<HomeMessageType>;

const HomeThemeSub = Subscription.make(
  "home/theme",
  themeChangesStream.pipe(
    Stream.map((themeId) => HomeMessage.ThemeChanged({ themeId })),
  ),
);

const HomeAuthSub = Subscription.make(
  "home/auth",
  authChangesStream.pipe(
    Stream.map((authUser) => HomeMessage.AuthChanged({ authUser })),
  ),
);

const HomeWorkspaceHandoffSub = Subscription.make(
  "home/workspaceHandoff",
  workspaceHandoffStream.pipe(
    Stream.map((payload) => HomeMessage.ReceivedWorkspaceHandoff(payload)),
  ),
);

function renderToolCard(
  h: HomeH,
  tool: ToolSpec,
  theme: AppTheme,
  disabled: boolean,
) {
  const typo = makeTypography(theme);
  return h.view
    .key(tool.action)
    .style({
      width: "48%",
      flexGrow: 1,
      backgroundColor: theme.colors.bg.surface,
      borderWidth: layout.borderWidth,
      borderColor: theme.colors.border.subtle,
      borderRadius: layout.radiusLg,
      padding: 14,
      gap: 12,
      minHeight: 132,
      justifyContent: "space-between",
      opacity: disabled ? 0.5 : 1,
      ...m3Elevation(theme, 1),
    })
    .prop("role", "button")
    .prop("accessibilityLabel", `${tool.title} — ${tool.description}`)
    .prop("accessibilityState", { disabled })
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
              width: 40,
              height: 40,
              borderRadius: layout.radiusMd,
              backgroundColor: theme.colors.accent.soft,
              alignItems: "center",
              justifyContent: "center",
            })
            .children(
              ukitIcon(h, {
                name: tool.icon,
                size: 20,
                color: theme.colors.accent.primary,
                strokeWidth: 1.9,
              }),
            ),
          h.view
            .style({
              paddingHorizontal: 8,
              paddingVertical: 3,
              borderRadius: layout.radiusPill,
              backgroundColor: theme.colors.bg.elevated,
            })
            .children(
              h.text
                .style({
                  ...typo.monoMeta,
                  fontSize: 9.5,
                  fontWeight: "700",
                  color: theme.colors.ink.secondary,
                })
                .children(tool.tag),
            ),
        ),
      h.view
        .style({ gap: 3 })
        .children(
          h.text
            .style({ ...typo.tileLabel, fontSize: 15 })
            .prop("numberOfLines", 1)
            .children(tool.title),
          h.text
            .style({ ...typo.bodyMuted, fontSize: 12 })
            .prop("numberOfLines", 1)
            .children(tool.description),
        ),
    );
}

export const HomeComponent = HomeDef.make({
  init: initHome,
  update: updateHome,
  subscriptions: () => [HomeThemeSub, HomeAuthSub, HomeWorkspaceHandoffSub],
  view: (h, model) => {
    const theme = getTheme(model.themeId);
    const typo = makeTypography(theme);
    const isPicking =
      h.isRunning(PickDropzoneDocumentsCommand) ||
      h.isRunning(PickDropzoneGalleryCommand) ||
      h.isRunning(PickForToolCommand);

    const visibleTools =
      model.activeCategory === "ALL"
        ? TOOL_CATALOG
        : TOOL_CATALOG.filter((item) => item.category === model.activeCategory);

    const firstName =
      model.authUser !== null
        ? (model.authUser.displayName.split(" ")[0] ?? model.authUser.displayName)
        : "Guest";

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
                paddingVertical: 12,
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 10,
              })
              .children(
                h.view
                  .style({
                    flexDirection: "row",
                    alignItems: "center",
                    gap: 10,
                  })
                  .children(
                    h.text.style({ ...typo.wordmark }).children("uKit"),
                    h.view
                      .style({
                        flexDirection: "row",
                        alignItems: "center",
                        gap: 5,
                        paddingHorizontal: 10,
                        paddingVertical: 4,
                        borderRadius: layout.radiusPill,
                        backgroundColor: theme.colors.bg.tonal,
                      })
                      .children(
                        ukitIcon(h, {
                          name: "WifiOff",
                          size: 12,
                          color: theme.colors.status.success,
                        }),
                        h.text
                          .style({
                            ...typo.monoMeta,
                            fontSize: 11,
                            color: theme.colors.status.success,
                            fontWeight: "600",
                          })
                          .children("Offline Ready"),
                      ),
                  ),
                h.view
                  .style({
                    flexDirection: "row",
                    alignItems: "center",
                    gap: 8,
                  })
                  .children(
                    h.view
                      .style({
                        minHeight: 38,
                        paddingHorizontal: 10,
                        paddingVertical: 6,
                        borderRadius: layout.radiusPill,
                        borderWidth: layout.borderWidth,
                        borderColor: theme.colors.border.subtle,
                        backgroundColor: theme.colors.bg.tonal,
                        flexDirection: "row",
                        alignItems: "center",
                        gap: 5,
                      })
                      .prop("role", "button")
                      .prop("accessibilityLabel", "Open uShare LAN transfer")
                      .on("press", HomeMessage.RequestedOpenUShare())
                      .children(
                        ukitIcon(h, {
                          name: "Radio",
                          size: 14,
                          color: theme.colors.accent.primary,
                        }),
                        h.text
                          .style({
                            ...typo.bodyMuted,
                            fontWeight: "600",
                            color: theme.colors.accent.primary,
                          })
                          .children("uShare"),
                      ),
                    h.view
                      .style({
                        minHeight: 38,
                        paddingHorizontal: 10,
                        paddingVertical: 6,
                        borderRadius: layout.radiusPill,
                        borderWidth: layout.borderWidth,
                        borderColor: theme.colors.border.subtle,
                        backgroundColor: theme.colors.bg.surface,
                        flexDirection: "row",
                        alignItems: "center",
                        gap: 6,
                      })
                      .prop("role", "button")
                      .prop("accessibilityLabel", "Account and theme settings")
                      .on("press", HomeMessage.ClickedProfileChip())
                      .children(
                        ukitIcon(h, {
                          name: "User",
                          size: 15,
                          color:
                            model.authUser !== null
                              ? theme.colors.accent.primary
                              : theme.colors.ink.secondary,
                        }),
                        h.text
                          .style({
                            ...typo.bodyMuted,
                            fontWeight: "600",
                            color: theme.colors.ink.primary,
                          })
                          .children(firstName),
                      ),
                  ),
              ),

            // Banners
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
                      .prop("accessibilityLabel", "Dismiss error")
                      .on("press", HomeMessage.DismissedNotice())
                      .children(
                        ukitIcon(h, {
                          name: "X",
                          size: 16,
                          color: theme.colors.status.danger,
                        }),
                      ),
                  )
              : null,

            // Scrollable Main Body
            h.scroll
              .style({ flex: 1 })
              .prop("contentContainerStyle", {
                paddingHorizontal: layout.screenPaddingH,
                paddingTop: 6,
                paddingBottom: 28,
                gap: 18,
              })
              .children(
                // Hero Smart Dropzone Card
                m3Card(
                  h,
                  {
                    theme,
                    tone: "surface",
                    radius: layout.radiusXl,
                    padding: 16,
                    style: { gap: 14 },
                  },
                  h.view
                    .style({
                      borderWidth: 1,
                      borderStyle: "dashed",
                      borderColor: theme.colors.accent.primary,
                      borderRadius: layout.radiusLg,
                      backgroundColor: theme.colors.bg.elevated,
                      paddingVertical: 20,
                      paddingHorizontal: 14,
                      alignItems: "center",
                      gap: 6,
                    })
                    .children(
                      ukitIcon(h, {
                        name: "FolderUp",
                        size: 32,
                        color: theme.colors.accent.primary,
                      }),
                      h.text
                        .style({ ...typo.screenTitle, fontSize: 18 })
                        .children("Drop or Select Files"),
                      h.text
                        .style({ ...typo.bodyMuted, textAlign: "center" })
                        .children(
                          "Auto-detects PDF, Images, ZIP, or Markdown",
                        ),
                    ),
                  h.view
                    .style({ flexDirection: "row", gap: 10 })
                    .children(
                      h.view.style({ flex: 1 }).children(
                        m3Button(h, {
                          label: isPicking ? "Loading..." : "Browse Files",
                          variant: "tonal",
                          icon: "FolderOpen",
                          fullWidth: true,
                          disabled: isPicking,
                          theme,
                          onPress: HomeMessage.ClickedDropzoneDocuments(),
                        }),
                      ),
                      h.view.style({ flex: 1 }).children(
                        m3Button(h, {
                          label: isPicking ? "Loading..." : "Photo Gallery",
                          variant: "outlined",
                          icon: "ImagePlus",
                          fullWidth: true,
                          disabled: isPicking,
                          theme,
                          onPress: HomeMessage.ClickedDropzoneGallery(),
                        }),
                      ),
                    ),
                ),

                // Category Filter Chips
                h.scroll
                  .prop("horizontal", true)
                  .prop("showsHorizontalScrollIndicator", false)
                  .prop("contentContainerStyle", { gap: 8 })
                  .children(
                    ...CATEGORY_TABS.map((tab) =>
                      m3Chip(h, {
                        label: tab.label,
                        active: model.activeCategory === tab.id,
                        compact: true,
                        theme,
                        onPress: HomeMessage.SelectedCategory({
                          category: tab.id,
                        }),
                      }),
                    ),
                  ),

                // 2-Column Tool Grid
                h.view
                  .style({
                    flexDirection: "row",
                    flexWrap: "wrap",
                    gap: 12,
                  })
                  .children(
                    ...visibleTools.map((tool) =>
                      renderToolCard(h, tool, theme, isPicking),
                    ),
                  ),
              ),
          ),

        // Active Workspace Bottom Sheet Drawer
        model.workspaceSession !== null &&
          WorkspaceComponent(h, {
            key: model.workspaceSession.id,
            props: {
              initialFiles: model.workspaceSession.files,
              preselectedAction: model.workspaceSession.preselectedAction,
              defaultQuality: model.defaultQuality,
              defaultPageSize: model.defaultPageSize,
              defaultMaxImageResolution: model.defaultMaxImageResolution,
              defaultFilenamePattern: model.filenamePattern,
              defaultSaveDirectoryUri: model.saveDirectoryUri,
              defaultSaveDirectoryLabel: model.saveDirectoryLabel,
              themeId: model.themeId,
            },
            onEmit: {
              Closed: () => HomeMessage.ClosedWorkspace(),
              RequestedOpenUShare: () => HomeMessage.RequestedOpenUShare(),
            },
          }),
      );
  },
});
