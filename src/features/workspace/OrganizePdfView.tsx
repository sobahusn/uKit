import { Native } from "@effect/ui-native";
import { m3Chip, ukitIcon } from "../../components/ui";
import { parseSelectedPages } from "../../core/EnginesLayer";
import { type AppTheme, layout, makeTypography } from "../../theme/themes";
import {
  type OrganizePageItem,
  WorkspaceMessage,
  type WorkspaceMessageType,
  type WorkspaceModelType,
} from "./Workspace.schema";
import type { PdfPageGridMode } from "./components/PdfPageGrid";

type WatermarkPosition = WorkspaceModelType["params"]["watermarkPosition"];

const pdfPageGridElement = Native.defineView(
  () =>
    new Native.Element<
      never,
      never,
      {
        reorder: { readonly fromIndex: number; readonly toIndex: number };
        togglePage: { readonly pageIndex: number; readonly pageNumber: number };
        inspectPage: { readonly pageNumber: number };
      },
      "ukit-pdf-page-grid"
    >("ukit-pdf-page-grid"),
  { viewName: "RCTView" },
);

function ukitPdfPageGrid(
  _h: Native.H<WorkspaceMessageType>,
  options: {
    readonly pages: readonly OrganizePageItem[];
    readonly mode: PdfPageGridMode;
    readonly fullscreen: boolean;
    readonly rotateAngle: number;
    readonly watermarkText: string;
    readonly watermarkOpacity: number;
    readonly watermarkPosition: WatermarkPosition;
    readonly paused: boolean;
    readonly theme: AppTheme;
    readonly onReorder: (fromIndex: number, toIndex: number) => WorkspaceMessageType;
    readonly onTogglePage: (
      pageIndex: number,
      pageNumber: number,
    ) => WorkspaceMessageType;
    readonly onInspectPage: (pageNumber: number) => WorkspaceMessageType;
  },
) {
  return (
    pdfPageGridElement as Native.Element<
      WorkspaceMessageType,
      never,
      {
        reorder: { readonly fromIndex: number; readonly toIndex: number };
        togglePage: { readonly pageIndex: number; readonly pageNumber: number };
        inspectPage: { readonly pageNumber: number };
      },
      "ukit-pdf-page-grid"
    >
  )
    .prop("pages", options.pages)
    .prop("mode", options.mode)
    .prop("fullscreen", options.fullscreen)
    .prop("rotateAngle", options.rotateAngle)
    .prop("watermarkText", options.watermarkText)
    .prop("watermarkOpacity", options.watermarkOpacity)
    .prop("watermarkPosition", options.watermarkPosition)
    .prop("paused", options.paused)
    .prop("theme", options.theme)
    .style(options.fullscreen ? { flex: 1 } : {})
    .on("reorder", (event) =>
      options.onReorder(event.fromIndex, event.toIndex),
    )
    .on("togglePage", (event) =>
      options.onTogglePage(event.pageIndex, event.pageNumber),
    )
    .on("inspectPage", (event) =>
      options.onInspectPage(event.pageNumber),
    );
}

function resolveGridMode(action: WorkspaceModelType["selectedAction"]): PdfPageGridMode {
  switch (action) {
    case "organize-pdf":
      return "organize";
    case "pdf-split":
      return "split";
    case "pdf-rotate":
      return "rotate";
    case "pdf-watermark":
      return "watermark";
    case "pdf-merge":
      return "merge";
    default:
      return "view";
  }
}

function resolveHintText(mode: PdfPageGridMode): string {
  switch (mode) {
    case "organize":
      return "Long-press and drag pages to reorder, or tap check to exclude";
    case "split":
      return "Tap pages to toggle Split selection, or tap Zoom to inspect";
    case "rotate":
      return "Live rotation preview — tap any page to zoom";
    case "watermark":
      return "Live watermark preview — tap any page to zoom";
    case "merge":
      return "Combined PDF page preview — tap any page to zoom";
    case "view":
      return "Tap any page to open the full-screen zoom viewer";
  }
}

export function renderPdfPageGridSection(
  h: Native.H<WorkspaceMessageType>,
  model: WorkspaceModelType,
  theme: AppTheme,
) {
  const typo = makeTypography(theme);
  const mode = resolveGridMode(model.selectedAction);
  const isFullscreen = model.isOrganizeFullscreen;

  const selectedSplitSet =
    mode === "split"
      ? new Set(
          parseSelectedPages(model.params.splitPageRange, model.pdfPageCount),
        )
      : null;

  const basePages: readonly OrganizePageItem[] =
    mode === "organize"
      ? model.organizePages
      : model.pdfThumbnails.map((thumb) => ({
          pageIndex: thumb.pageNumber - 1,
          pageNumber: thumb.pageNumber,
          uri: thumb.uri,
          width: thumb.width,
          height: thumb.height,
          ...(thumb.loading !== undefined ? { loading: thumb.loading } : {}),
          ...(thumb.renderError !== undefined
            ? { renderError: thumb.renderError }
            : {}),
          kept:
            selectedSplitSet !== null
              ? selectedSplitSet.has(thumb.pageNumber)
              : true,
        }));

  const totalCount = basePages.length;
  const keptCount = basePages.filter((p) => p.kept).length;
  const firstRenderError =
    basePages.find((p) => p.renderError)?.renderError ?? null;

  const badgeText =
    mode === "organize"
      ? `${keptCount}/${totalCount}`
      : mode === "split"
        ? `${keptCount}/${totalCount} selected`
        : `${totalCount} pages`;

  return h.view
    .style({ gap: 10, ...(isFullscreen ? { flex: 1 } : {}) })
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
            .style({ flexDirection: "row", alignItems: "center", gap: 8 })
            .children(
              h.text
                .style({ ...typo.tileLabel })
                .children(mode === "organize" ? "Organize Pages" : "PDF Page Preview"),
              totalCount > 0
                ? h.view
                    .style({
                      paddingHorizontal: 9,
                      paddingVertical: 3,
                      borderRadius: layout.radiusPill,
                      backgroundColor: theme.colors.bg.tonal,
                    })
                    .children(
                      h.text
                        .style({
                          ...typo.monoMeta,
                          fontSize: 11,
                          fontWeight: "700",
                          color: theme.colors.accent.primary,
                        })
                        .children(badgeText),
                    )
                : null,
            ),
          h.view
            .style({
              minHeight: 32,
              paddingHorizontal: 10,
              paddingVertical: 5,
              borderRadius: layout.radiusPill,
              borderWidth: layout.borderWidth,
              borderColor: isFullscreen
                ? theme.colors.accent.primary
                : theme.colors.border.subtle,
              backgroundColor: isFullscreen
                ? theme.colors.accent.soft
                : theme.colors.bg.elevated,
              flexDirection: "row",
              alignItems: "center",
              gap: 5,
            })
            .prop("role", "button")
            .prop(
              "accessibilityLabel",
              isFullscreen
                ? "Minimize PDF grid view"
                : "Expand PDF grid view to full screen",
            )
            .on("press", WorkspaceMessage.ToggledOrganizeFullscreen())
            .children(
              ukitIcon(h, {
                name: isFullscreen ? "Minimize2" : "Maximize2",
                size: 13,
                color: isFullscreen
                  ? theme.colors.accent.primary
                  : theme.colors.ink.primary,
              }),
              h.text
                .style({
                  ...typo.monoMeta,
                  fontSize: 11,
                  fontWeight: "700",
                  color: isFullscreen
                    ? theme.colors.accent.primary
                    : theme.colors.ink.primary,
                })
                .children(isFullscreen ? "Minimize" : "Full Screen"),
            ),
        ),

      h.text
        .style({ ...typo.bodyMuted, fontSize: 12 })
        .children(resolveHintText(mode)),

      firstRenderError !== null
        ? h.text
            .style({
              ...typo.monoMeta,
              fontSize: 11,
              color: theme.colors.status.danger,
            })
            .children(firstRenderError)
        : null,

      // Quick Actions for Organize & Split
      mode === "organize"
        ? h.view
            .style({
              flexDirection: "row",
              flexWrap: "wrap",
              gap: 8,
            })
            .children(
              m3Chip(h, {
                label: "Select All",
                compact: true,
                theme,
                onPress: WorkspaceMessage.ClickedOrganizeSelectAll(),
              }),
              m3Chip(h, {
                label: "Reset Order",
                compact: true,
                theme,
                onPress: WorkspaceMessage.ClickedOrganizeResetOrder(),
              }),
              m3Chip(h, {
                label: "Delete Selected",
                compact: true,
                theme,
                onPress: WorkspaceMessage.ClickedOrganizeDeleteSelected(),
              }),
            )
        : mode === "split"
          ? h.view
              .style({
                flexDirection: "row",
                flexWrap: "wrap",
                gap: 8,
              })
              .children(
                m3Chip(h, {
                  label: "All",
                  compact: true,
                  active:
                    model.pdfPageCount !== null &&
                    keptCount === model.pdfPageCount,
                  theme,
                  onPress: WorkspaceMessage.ClickedSelectAllPages(),
                }),
                m3Chip(h, {
                  label: "Clear",
                  compact: true,
                  theme,
                  onPress: WorkspaceMessage.ClickedClearPageSelection(),
                }),
              )
          : null,

      totalCount === 0
        ? h.view
            .style({
              paddingVertical: 24,
              alignItems: "center",
              justifyContent: "center",
            })
            .children(
              h.text
                .style({ ...typo.bodyMuted })
                .children("Loading PDF pages..."),
            )
        : ukitPdfPageGrid(h, {
            pages: basePages,
            mode,
            fullscreen: isFullscreen,
            rotateAngle: model.params.rotateAngle,
            watermarkText: model.params.watermarkText,
            watermarkOpacity: model.params.watermarkOpacity,
            watermarkPosition: model.params.watermarkPosition,
            paused: model.isProcessing,
            theme,
            onReorder: (fromIndex, toIndex) =>
              WorkspaceMessage.ReorderedOrganizePages({ fromIndex, toIndex }),
            onTogglePage: (pageIndex, pageNumber) =>
              mode === "split"
                ? WorkspaceMessage.ToggledPreviewPage({ pageNumber })
                : WorkspaceMessage.ToggledOrganizePage({ pageIndex }),
            onInspectPage: (pageNumber) =>
              WorkspaceMessage.InspectedPdfPage({ pageNumber }),
          }),
    );
}

export const renderOrganizePdfControls = renderPdfPageGridSection;
