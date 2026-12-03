import { Subscription } from "effect/ui";
import { Native } from "@effect/ui-native";
import { Stream } from "effect";
import {
  m3AnimatedDownloadButton,
  m3BackgroundConversionPill,
  m3BottomDrawer,
  m3Button,
  m3Card,
  m3Chip,
  m3ErrorBanner,
  m3FileQueue,
  m3ImageCropper,
  m3PreviewViewer,
  m3QualityControl,
  m3StatusToastPill,
  ukitIcon,
  ukitImage,
} from "../../components/ui";
import { parseSelectedPages } from "../../core/EnginesLayer";
import { resolveOutputFileName } from "../../core/FileSystemLayer";
import {
  type PdfAnnotation,
} from "../../core/pdf/annotatePdf";
import {
  type RedactionBox,
} from "../../core/pdf/ghostRedact";
import { pdfThumbnailUpdatesStream } from "../../core/pdf/pdfThumbnails";
import { evaluatePasswordStrength } from "../../core/pdf/protectPdf";
import { workspaceProgressUpdatesStream } from "../../core/ProgressBus";
import { themeChangesStream } from "../../core/SettingsLayer";
import { type AppTheme, getTheme, layout, makeTypography } from "../../theme/themes";
import { formatBytes, formatSizeDeltaPercent } from "../../utils/formatters";
import type { UkitActionId } from "../../utils/mimeDetector";
import {
  renderOrganizePdfControls,
  renderPdfPageGridSection,
} from "./OrganizePdfView";
import {
  InspectExifCommand,
  InspectZipCommand,
  PickDocumentsCommand,
  PickImagesCommand,
  ProcessFilesCommand,
  SaveOutputCommand,
  ShareOutputCommand,
  VerifyProofSealCommand,
} from "./Workspace.commands";
import {
  estimateOutputSizeSummary,
  type PdfThumbnailItem,
  resolveLockedOutputExtension,
  WorkspaceMessage,
  type WorkspaceMessageType,
  type WorkspaceModelType,
} from "./Workspace.schema";
import { initWorkspace, updateWorkspace, WorkspaceDef } from "./Workspace.update";

const ACTION_LABELS: Readonly<Record<UkitActionId, string>> = {
  "pdf-merge": "Merge PDF",
  "pdf-split": "Split PDF",
  "organize-pdf": "Organize PDF",
  "compress-pdf": "Compress PDF",
  "protect-pdf": "Protect PDF",
  "edit-pdf": "Edit & Annotate PDF",
  "ghost-redact": "GhostRedact",
  "proof-seal": "ProofSeal",
  "pdf-rotate": "Rotate PDF",
  "pdf-watermark": "Watermark PDF",
  "pdf-to-images": "PDF to Image",
  "images-to-pdf": "Image to PDF",
  "image-compress": "Compress Image",
  "image-convert": "Convert Format",
  "image-resize-crop": "Resize & Crop",
  "image-strip-exif": "Strip EXIF Metadata",
  "markup-to-pdf": "Markdown to PDF",
  "zip-compress": "Compress to ZIP",
  "zip-extract": "Extract ZIP",
  "qr-generate": "QR Code Generator",
};

type WorkspaceH = Native.H<WorkspaceMessageType>;

const ghostRedactElement = Native.defineView(
  () =>
    new Native.Element<
      never,
      never,
      {
        changePage: { readonly pageIndex: number };
        addRegion: { readonly region: RedactionBox };
        removeRegion: { readonly id: string };
        clearPage: Record<string, never>;
        toggleStripMetadata: { readonly enabled: boolean };
        toggleFullscreen: Record<string, never>;
      },
      "ukit-ghost-redact"
    >("ukit-ghost-redact"),
  { viewName: "RCTView" },
);

function renderGhostRedactSection(model: WorkspaceModelType, theme: AppTheme) {
  const pages =
    model.organizePages.length > 0
      ? model.organizePages
      : getPdfPreviewThumbnails(model).map((item, idx) => ({
          pageIndex: idx,
          pageNumber: item.pageNumber,
          uri: item.uri,
          width: item.width,
          height: item.height,
          loading: item.loading,
          renderError: item.renderError,
          kept: true,
        }));

  return (
    ghostRedactElement as Native.Element<
      WorkspaceMessageType,
      never,
      {
        changePage: { readonly pageIndex: number };
        addRegion: { readonly region: RedactionBox };
        removeRegion: { readonly id: string };
        clearPage: Record<string, never>;
        toggleStripMetadata: { readonly enabled: boolean };
        toggleFullscreen: Record<string, never>;
      },
      "ukit-ghost-redact"
    >
  )
    .prop("pages", pages)
    .prop("currentPageIndex", model.params.ghostRedactPageIndex)
    .prop("regions", model.params.ghostRedactRegions)
    .prop("stripMetadata", model.params.ghostRedactStripMetadata)
    .prop("fullscreen", model.isOrganizeFullscreen)
    .prop("theme", theme)
    .on("changePage", ({ pageIndex }) =>
      WorkspaceMessage.ChangedGhostRedactPage({ pageIndex }),
    )
    .on("addRegion", ({ region }) =>
      WorkspaceMessage.AddedGhostRedactRegion({ region }),
    )
    .on("removeRegion", ({ id }) =>
      WorkspaceMessage.RemovedGhostRedactRegion({ id }),
    )
    .on("clearPage", () => WorkspaceMessage.ClearedGhostRedactPage())
    .on("toggleStripMetadata", ({ enabled }) =>
      WorkspaceMessage.ToggledGhostRedactStripMetadata({ enabled }),
    )
    .on("toggleFullscreen", () =>
      WorkspaceMessage.ToggledOrganizeFullscreen(),
    );
}

const pdfEditorElement = Native.defineView(
  () =>
    new Native.Element<
      never,
      never,
      {
        changePage: { readonly pageIndex: number };
        selectTool: { readonly tool: "text" | "highlight" | "draw" | "shape" | "image" };
        selectShapeKind: { readonly kind: "rect" | "arrow" };
        selectColor: { readonly color: string };
        selectSize: { readonly strokeWidth: number; readonly fontSize: number };
        changePendingText: { readonly text: string };
        addAnnotation: { readonly annotation: PdfAnnotation };
        moveAnnotation: { readonly id: string; readonly x: number; readonly y: number };
        pickStampImage: Record<string, never>;
        undoPage: Record<string, never>;
        clearPage: Record<string, never>;
        toggleFullscreen: Record<string, never>;
      },
      "ukit-pdf-editor"
    >("ukit-pdf-editor"),
  { viewName: "RCTView" },
);

function renderPdfEditorSection(model: WorkspaceModelType, theme: AppTheme) {
  const pages =
    model.organizePages.length > 0
      ? model.organizePages
      : getPdfPreviewThumbnails(model).map((item, idx) => ({
          pageIndex: idx,
          pageNumber: item.pageNumber,
          uri: item.uri,
          width: item.width,
          height: item.height,
          loading: item.loading,
          renderError: item.renderError,
          kept: true,
        }));

  return (
    pdfEditorElement as Native.Element<
      WorkspaceMessageType,
      never,
      {
        changePage: { readonly pageIndex: number };
        selectTool: { readonly tool: "text" | "highlight" | "draw" | "shape" | "image" };
        selectShapeKind: { readonly kind: "rect" | "arrow" };
        selectColor: { readonly color: string };
        selectSize: { readonly strokeWidth: number; readonly fontSize: number };
        changePendingText: { readonly text: string };
        addAnnotation: { readonly annotation: PdfAnnotation };
        moveAnnotation: { readonly id: string; readonly x: number; readonly y: number };
        pickStampImage: Record<string, never>;
        undoPage: Record<string, never>;
        clearPage: Record<string, never>;
        toggleFullscreen: Record<string, never>;
      },
      "ukit-pdf-editor"
    >
  )
    .prop("pages", pages)
    .prop("currentPageIndex", model.params.pdfEditorPageIndex)
    .prop("activeTool", model.params.pdfEditorTool)
    .prop("shapeKind", model.params.pdfEditorShapeKind)
    .prop("activeColor", model.params.pdfEditorColor)
    .prop("strokeWidth", model.params.pdfEditorStrokeWidth)
    .prop("fontSize", model.params.pdfEditorFontSize)
    .prop("pendingText", model.params.pdfEditorPendingText)
    .prop("annotations", model.params.pdfAnnotations)
    .prop("fullscreen", model.isOrganizeFullscreen)
    .prop("theme", theme)
    .on("changePage", ({ pageIndex }) =>
      WorkspaceMessage.ChangedPdfEditorPage({ pageIndex }),
    )
    .on("selectTool", ({ tool }) =>
      WorkspaceMessage.SelectedPdfEditorTool({ tool }),
    )
    .on("selectShapeKind", ({ kind }) =>
      WorkspaceMessage.SelectedPdfEditorShapeKind({ kind }),
    )
    .on("selectColor", ({ color }) =>
      WorkspaceMessage.SelectedPdfEditorColor({ color }),
    )
    .on("selectSize", ({ strokeWidth, fontSize }) =>
      WorkspaceMessage.SelectedPdfEditorSize({ strokeWidth, fontSize }),
    )
    .on("changePendingText", ({ text }) =>
      WorkspaceMessage.UpdatedPdfEditorPendingText({ text }),
    )
    .on("addAnnotation", ({ annotation }) =>
      WorkspaceMessage.AddedPdfAnnotation({ annotation }),
    )
    .on("moveAnnotation", ({ id, x, y }) =>
      WorkspaceMessage.MovedPdfAnnotation({ id, x, y }),
    )
    .on("pickStampImage", () => WorkspaceMessage.ClickedPickPdfStampImage())
    .on("undoPage", () => WorkspaceMessage.UndidPdfAnnotation())
    .on("clearPage", () => WorkspaceMessage.ClearedPdfPageAnnotations())
    .on("toggleFullscreen", () =>
      WorkspaceMessage.ToggledOrganizeFullscreen(),
    );
}

const WorkspaceThemeSub = Subscription.make(
  "workspace/theme",
  themeChangesStream.pipe(
    Stream.map((themeId) => WorkspaceMessage.ThemeChanged({ themeId })),
  ),
);

const WorkspacePdfThumbnailsSub = Subscription.make(
  "workspace/pdfThumbnails",
  pdfThumbnailUpdatesStream.pipe(
    Stream.map((event) =>
      WorkspaceMessage.UpdatedPdfThumbnailsBatch({
        updates: event.updates.map((u) => ({
        pageNumber: u.pageNumber,
        uri: u.uri,
        width: u.width,
        height: u.height,
        ...(u.failed !== undefined ? { failed: u.failed } : {}),
        ...(u.error !== undefined ? { error: u.error } : {}),
      })),
      }),
    ),
  ),
);

const WorkspaceProgressSub = Subscription.make(
  "workspace/progress",
  workspaceProgressUpdatesStream.pipe(
    Stream.map((event) =>
      WorkspaceMessage.UpdatedProcessProgress({ progress: event.progress }),
    ),
  ),
);

function primaryCtaLabel(action: UkitActionId | null): string {
  switch (action) {
    case "image-strip-exif":
      return "Remove All Metadata";
    case "qr-generate":
      return "Generate QR Code";
    case "zip-compress":
      return "Create ZIP Archive";
    case "zip-extract":
      return "Extract Archive Files";
    case "pdf-watermark":
      return "Apply Watermark";
    default:
      return "Run Conversion";
  }
}

function renderInputField(
  h: WorkspaceH,
  theme: AppTheme,
  options: {
    readonly value: string;
    readonly placeholder: string;
    readonly onChange: (value: string) => WorkspaceMessageType;
    readonly keyboardType?: "default" | "numeric" | "url";
    readonly multiline?: boolean;
  },
) {
  const typo = makeTypography(theme);
  return h.input
    .value(options.value)
    .placeholder(options.placeholder)
    .prop("placeholderTextColor", theme.colors.ink.muted)
    .prop("autoCapitalize", "none")
    .prop("autoCorrect", false)
    .prop("keyboardType", options.keyboardType ?? "default")
    .prop("multiline", options.multiline ?? false)
    .style({
      ...typo.bodyFileName,
      fontSize: 14,
      color: theme.colors.ink.primary,
      backgroundColor: theme.colors.bg.elevated,
      borderWidth: layout.borderWidth,
      borderColor: theme.colors.border.subtle,
      borderRadius: layout.radiusMd,
      minHeight: options.multiline ? 88 : layout.minTouchTarget,
      paddingHorizontal: 14,
      paddingVertical: options.multiline ? 12 : 10,
      textAlignVertical: options.multiline ? "top" : "center",
    })
    .on("input", ({ value }) => options.onChange(value));
}

function renderToolControls(
  h: WorkspaceH,
  model: WorkspaceModelType,
  theme: AppTheme,
) {
  const typo = makeTypography(theme);

  switch (model.selectedAction) {
    case "image-compress":
      return m3QualityControl(h, {
        value: model.params.compressQuality,
        theme,
        onChange: (quality) =>
          WorkspaceMessage.UpdatedCompressQuality({ quality }),
      });

    case "image-convert":
      return h.view
        .style({ gap: 10 })
        .children(
          h.text.style({ ...typo.tileLabel }).children("Target Format"),
          h.view
            .style({ flexDirection: "row", gap: 8 })
            .children(
              ...(
                [
                  { id: "jpeg", label: "JPG" },
                  { id: "png", label: "PNG" },
                  { id: "webp", label: "WEBP" },
                ] as const
              ).map((opt) =>
                h.view.style({ flex: 1 }).children(
                  m3Chip(h, {
                    label: opt.label,
                    active: model.params.convertFormat === opt.id,
                    theme,
                    onPress: WorkspaceMessage.SelectedConvertFormat({
                      format: opt.id,
                    }),
                  }),
                ),
              ),
            ),
        );

    case "pdf-split":
      return h.view
        .style({ gap: 10 })
        .children(
          h.view
            .style({
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "space-between",
            })
            .children(
              h.text.style({ ...typo.tileLabel }).children("Page Range"),
              h.text
                .style({
                  ...typo.monoMeta,
                  color: theme.colors.accent.primary,
                  fontWeight: "700",
                })
                .children(
                  model.pdfPageCount !== null
                    ? `${model.pdfPageCount} pages total`
                    : "Counting pages...",
                ),
            ),
          renderInputField(h, theme, {
            value: model.params.splitPageRange,
            placeholder: "e.g. 1-3, 5",
            onChange: (range) => WorkspaceMessage.UpdatedSplitPageRange({ range }),
          }),
          h.text
            .style({ ...typo.bodyMuted })
            .children("Separate page numbers or ranges with commas."),
        );

    case "pdf-rotate":
      return h.view
        .style({ gap: 10 })
        .children(
          h.text.style({ ...typo.tileLabel }).children("Rotation Angle"),
          h.view
            .style({ flexDirection: "row", flexWrap: "wrap", gap: 8 })
            .children(
              ...(
                [
                  { angle: 90, label: "90° CW" },
                  { angle: 180, label: "180°" },
                  { angle: 270, label: "270° CCW" },
                ] as const
              ).map((opt) =>
                m3Chip(h, {
                  label: opt.label,
                  active: model.params.rotateAngle === opt.angle,
                  theme,
                  onPress: WorkspaceMessage.SelectedRotateAngle({
                    angle: opt.angle,
                  }),
                }),
              ),
            ),
        );

    case "pdf-watermark":
      return h.view
        .style({ gap: 14 })
        .children(
          h.view
            .style({ gap: 8 })
            .children(
              h.text.style({ ...typo.tileLabel }).children("Watermark Text"),
              renderInputField(h, theme, {
                value: model.params.watermarkText,
                placeholder: "e.g. CONFIDENTIAL",
                onChange: (text) =>
                  WorkspaceMessage.UpdatedWatermarkText({ text }),
              }),
            ),
          m3QualityControl(h, {
            label: "Watermark Opacity",
            value: model.params.watermarkOpacity,
            min: 10,
            max: 80,
            step: 5,
            theme,
            presets: [
              { label: "Subtle 15%", value: 15 },
              { label: "Balanced 25%", value: 25 },
              { label: "Bold 45%", value: 45 },
            ],
            onChange: (opacity) =>
              WorkspaceMessage.UpdatedWatermarkOpacity({ opacity }),
          }),
          h.view
            .style({ gap: 8 })
            .children(
              h.text.style({ ...typo.tileLabel }).children("Placement"),
              h.view
                .style({ flexDirection: "row", gap: 8 })
                .children(
                  ...(
                    [
                      { id: "center-diagonal", label: "Center Diagonal" },
                      { id: "bottom-right", label: "Bottom Right" },
                    ] as const
                  ).map((pos) =>
                    h.view.style({ flex: 1 }).children(
                      m3Chip(h, {
                        label: pos.label,
                        active: model.params.watermarkPosition === pos.id,
                        compact: true,
                        theme,
                        onPress: WorkspaceMessage.SelectedWatermarkPosition({
                          position: pos.id,
                        }),
                      }),
                    ),
                  ),
                ),
            ),
        );

    case "pdf-to-images":
      return h.view
        .style({ gap: 10 })
        .children(
          h.text.style({ ...typo.tileLabel }).children("Output Image Format"),
          h.view
            .style({ flexDirection: "row", gap: 8 })
            .children(
              ...(
                [
                  { id: "jpeg", label: "JPG" },
                  { id: "png", label: "PNG" },
                ] as const
              ).map((opt) =>
                h.view.style({ flex: 1 }).children(
                  m3Chip(h, {
                    label: opt.label,
                    active: model.params.pdfToImagesFormat === opt.id,
                    theme,
                    onPress: WorkspaceMessage.SelectedPdfToImagesFormat({
                      format: opt.id,
                    }),
                  }),
                ),
              ),
            ),
        );

    case "images-to-pdf":
      return h.view
        .style({ gap: 10 })
        .children(
          h.text.style({ ...typo.tileLabel }).children("Paper Size"),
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
                    active: model.params.pdfPageSize === opt.id,
                    theme,
                    onPress: WorkspaceMessage.SelectedPdfPageSize({
                      pageSize: opt.id,
                    }),
                  }),
                ),
              ),
            ),
        );

    case "image-resize-crop":
      return h.view
        .style({ gap: 12 })
        .children(
          h.view
            .style({
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 8,
            })
            .children(
              h.text.style({ ...typo.tileLabel }).children("Aspect Ratio Lock"),
              model.params.customCropRect !== null ||
                model.params.cropAspect !== "free"
                ? m3Chip(h, {
                    label: "Reset Crop",
                    compact: true,
                    theme,
                    onPress: WorkspaceMessage.ClickedResetCropRect(),
                  })
                : null,
            ),
          h.view
            .style({ flexDirection: "row", flexWrap: "wrap", gap: 8 })
            .children(
              ...(
                [
                  { id: "free", label: "Free" },
                  { id: "1:1", label: "1:1" },
                  { id: "4:3", label: "4:3" },
                  { id: "16:9", label: "16:9" },
                ] as const
              ).map((opt) =>
                m3Chip(h, {
                  label: opt.label,
                  active: model.params.cropAspect === opt.id,
                  compact: true,
                  theme,
                  onPress: WorkspaceMessage.SelectedCropAspect({
                    aspect: opt.id,
                  }),
                }),
              ),
            ),
          model.params.customCropRect !== null
            ? h.text
                .style({ ...typo.monoMeta })
                .children(
                  `Crop box: (${model.params.customCropRect.originX}, ${model.params.customCropRect.originY}) · ${model.params.customCropRect.width} × ${model.params.customCropRect.height} px`,
                )
            : h.text
                .style({ ...typo.bodyMuted, fontSize: 12 })
                .children(
                  "Drag corner or edge handles in the preview above to customize crop.",
                ),
          h.text.style({ ...typo.tileLabel }).children("Target Width (px, optional)"),
          renderInputField(h, theme, {
            value: model.params.resizeWidth,
            placeholder: "e.g. 1280",
            keyboardType: "numeric",
            onChange: (width) => WorkspaceMessage.UpdatedResizeWidth({ width }),
          }),
        );

    case "image-strip-exif": {
      const inspecting = h.isRunning(InspectExifCommand);
      const summary = model.exifSummary;
      return h.view
        .style({ gap: 10 })
        .children(
          h.view
            .style({
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "space-between",
            })
            .children(
              h.text.style({ ...typo.tileLabel }).children("Metadata Inspector"),
              summary?.hasGps
                ? h.view
                    .style({
                      paddingHorizontal: 8,
                      paddingVertical: 3,
                      borderRadius: layout.radiusPill,
                      backgroundColor: theme.colors.status.dangerSoft,
                    })
                    .children(
                      h.text
                        .style({
                          ...typo.monoMeta,
                          color: theme.colors.status.danger,
                          fontWeight: "700",
                        })
                        .children("GPS DETECTED"),
                    )
                : null,
            ),
          inspecting
            ? h.text
                .style({ ...typo.bodyMuted })
                .children("Scanning image headers...")
            : summary !== null && summary.tags.length > 0
              ? h.view
                  .style({ gap: 6 })
                  .children(
                    ...summary.tags.map((tag) =>
                      h.view
                        .style({
                          flexDirection: "row",
                          justifyContent: "space-between",
                          paddingVertical: 6,
                          paddingHorizontal: 10,
                          borderRadius: 8,
                          backgroundColor: theme.colors.bg.elevated,
                        })
                        .children(
                          h.text
                            .style({ ...typo.bodyMuted, fontWeight: "600" })
                            .children(tag.key),
                          h.text
                            .style({ ...typo.monoMeta })
                            .children(tag.value),
                        ),
                    ),
                  )
              : h.text
                  .style({ ...typo.bodyMuted })
                  .children(
                    "No sensitive EXIF tags detected in headers. Running removal still re-encodes a clean bitmap.",
                  ),
        );
    }

    case "zip-compress": {
      const archiveName = resolveOutputFileName(
        model.params.outputFileName,
        "ukit-archive.zip",
        "zip",
      );
      return h.text
        .style({ ...typo.bodyMuted })
        .children(
          `${model.files.length} file(s) will be bundled with DEFLATE compression into ${archiveName}.`,
        );
    }

    case "zip-extract": {
      const inspecting = h.isRunning(InspectZipCommand);
      const summary = model.zipSummary;
      return h.view
        .style({ gap: 10 })
        .children(
          h.text.style({ ...typo.tileLabel }).children("Archive Contents"),
          inspecting
            ? h.text
                .style({ ...typo.bodyMuted })
                .children("Inspecting ZIP manifest...")
            : summary !== null
              ? h.view
                  .style({ gap: 6 })
                  .children(
                    h.text
                      .style({
                        ...typo.monoMeta,
                        color: theme.colors.accent.primary,
                      })
                      .children(
                        `${summary.totalFiles} files · ${formatBytes(summary.totalUncompressedSize)} uncompressed`,
                      ),
                    ...summary.entries.map((entry) =>
                      h.view
                        .style({
                          flexDirection: "row",
                          justifyContent: "space-between",
                          gap: 8,
                          paddingVertical: 5,
                          paddingHorizontal: 10,
                          borderRadius: 8,
                          backgroundColor: theme.colors.bg.elevated,
                        })
                        .children(
                          h.text
                            .style({ ...typo.bodyMuted, flex: 1 })
                            .prop("numberOfLines", 1)
                            .children(entry.name),
                          h.text
                            .style({ ...typo.monoMeta })
                            .children(formatBytes(entry.uncompressedSize)),
                        ),
                    ),
                  )
              : h.text
                  .style({ ...typo.bodyMuted })
                  .children(
                    "All files inside this archive will be safely unpacked with path traversal guards.",
                  ),
        );
    }

    case "qr-generate":
      return h.view
        .style({ gap: 12 })
        .children(
          h.text.style({ ...typo.tileLabel }).children("QR Content (URL or Text)"),
          renderInputField(h, theme, {
            value: model.params.qrContent,
            placeholder: "https://example.com or Wi-Fi / plain text",
            multiline: true,
            onChange: (content) =>
              WorkspaceMessage.UpdatedQrContent({ content }),
          }),
          h.text.style({ ...typo.tileLabel }).children("Output Format"),
          h.view
            .style({ flexDirection: "row", gap: 8 })
            .children(
              ...(
                [
                  { id: "png", label: "PNG Image (512px)" },
                  { id: "svg", label: "SVG Vector" },
                ] as const
              ).map((opt) =>
                h.view.style({ flex: 1 }).children(
                  m3Chip(h, {
                    label: opt.label,
                    active: model.params.qrFormat === opt.id,
                    compact: true,
                    theme,
                    onPress: WorkspaceMessage.SelectedQrFormat({
                      format: opt.id,
                    }),
                  }),
                ),
              ),
            ),
        );

    case "pdf-merge":
      return h.text
        .style({ ...typo.bodyMuted })
        .children(
          "Documents will be combined in queue order. Use the arrows above to reorder files.",
        );

    case "organize-pdf":
      return renderOrganizePdfControls(h, model, theme);

    case "edit-pdf":
      return renderPdfEditorSection(model, theme);

    case "ghost-redact":
      return renderGhostRedactSection(model, theme);

    case "proof-seal": {
      const isVerify = model.params.proofSealMode === "verify";
      const isVerifying = h.isRunning(VerifyProofSealCommand);
      const verification = model.params.proofSealVerification;
      const corners = [
        { id: "bottom-right" as const, label: "Bottom Right" },
        { id: "bottom-left" as const, label: "Bottom Left" },
        { id: "top-right" as const, label: "Top Right" },
      ];

      return h.view
        .style({ gap: 12 })
        .children(
          // 2-Tab Segmented Switcher
          h.view
            .style({
              flexDirection: "row",
              gap: 8,
              padding: 4,
              borderRadius: layout.radiusLg,
              backgroundColor: theme.colors.bg.elevated,
              borderWidth: layout.borderWidth,
              borderColor: theme.colors.border.subtle,
            })
            .children(
              h.view.style({ flex: 1 }).children(
                m3Chip(h, {
                  label: "Seal Document",
                  active: !isVerify,
                  theme,
                  onPress: WorkspaceMessage.SelectedProofSealMode({
                    mode: "seal",
                  }),
                }),
              ),
              h.view.style({ flex: 1 }).children(
                m3Chip(h, {
                  label: "Verify Integrity",
                  active: isVerify,
                  theme,
                  onPress: WorkspaceMessage.SelectedProofSealMode({
                    mode: "verify",
                  }),
                }),
              ),
            ),

          !isVerify
            ? h.view
                .style({ gap: 12 })
                .children(
                  // Signer / Issuer Name
                  h.view
                    .style({ gap: 6 })
                    .children(
                      h.text
                        .style({ ...typo.bodyMuted, fontWeight: "600" })
                        .children("Signer / Issuer Name"),
                      h.input
                        .style({
                          backgroundColor: theme.colors.bg.elevated,
                          borderWidth: layout.borderWidth,
                          borderColor: theme.colors.border.subtle,
                          borderRadius: layout.radiusMd,
                          paddingHorizontal: 14,
                          paddingVertical: 11,
                          fontSize: 15,
                          color: theme.colors.ink.primary,
                        })
                        .prop("value", model.params.proofSealIssuer)
                        .prop("placeholder", "Enter signer or organization")
                        .prop("placeholderTextColor", theme.colors.ink.muted)
                        .on("input", ({ value }) =>
                          WorkspaceMessage.UpdatedProofSealIssuer({
                            issuer: value,
                          }),
                        ),
                    ),

                  // Seal Position Selector
                  h.view
                    .style({ gap: 6 })
                    .children(
                      h.text
                        .style({ ...typo.bodyMuted, fontWeight: "600" })
                        .children("Seal Position"),
                      h.view
                        .style({ flexDirection: "row", gap: 8 })
                        .children(
                          ...corners.map((c) =>
                            h.view.style({ flex: 1 }).children(
                              m3Chip(h, {
                                label: c.label,
                                active: model.params.proofSealCorner === c.id,
                                compact: true,
                                theme,
                                onPress: WorkspaceMessage.SelectedProofSealCorner({
                                  corner: c.id,
                                }),
                              }),
                            ),
                          ),
                        ),
                    ),

                  // Stamp All Pages Toggle + SHA-256 Preview Pill
                  h.view
                    .style({
                      flexDirection: "row",
                      alignItems: "center",
                      justifyContent: "space-between",
                      gap: 8,
                    })
                    .children(
                      m3Chip(h, {
                        label: model.params.proofSealStampAllPages
                          ? "Stamp All Pages: On"
                          : "Stamp All Pages: Off",
                        active: model.params.proofSealStampAllPages,
                        compact: true,
                        theme,
                        onPress:
                          WorkspaceMessage.ToggledProofSealStampAllPages({
                            enabled: !model.params.proofSealStampAllPages,
                          }),
                      }),
                      h.view
                        .style({
                          paddingHorizontal: 10,
                          paddingVertical: 5,
                          borderRadius: layout.radiusPill,
                          backgroundColor: theme.colors.accent.soft,
                        })
                        .children(
                          h.text
                            .style({
                              ...typo.monoMeta,
                              fontSize: 10.5,
                              fontWeight: "700",
                              color: theme.colors.accent.primary,
                            })
                            .children("SHA-256 • Offline"),
                        ),
                    ),
                )
            : isVerifying
              ? m3Card(
                  h,
                  { theme, tone: "elevated", padding: 14 },
                  h.text
                    .style({ ...typo.bodyMuted })
                    .children("Computing canonical SHA-256 digest..."),
                )
              : verification === null || verification.status === "unsealed"
                ? m3Card(
                    h,
                    {
                      theme,
                      tone: "elevated",
                      padding: 14,
                      style: { gap: 8 },
                    },
                    h.view
                      .style({
                        flexDirection: "row",
                        alignItems: "center",
                        gap: 10,
                      })
                      .children(
                        ukitIcon(h, {
                          name: "Info",
                          size: 20,
                          color: theme.colors.ink.secondary,
                        }),
                        h.text
                          .style({ ...typo.tileLabel, flex: 1 })
                          .children(
                            "No ProofSeal signature found on this PDF",
                          ),
                      ),
                    h.text
                      .style({ ...typo.bodyMuted, fontSize: 12.5 })
                      .children(
                        "Switch to Seal Document to embed a tamper-evident SHA-256 ProofSeal badge.",
                      ),
                  )
                : verification.status === "authentic"
                  ? m3Card(
                      h,
                      {
                        theme,
                        tone: "elevated",
                        padding: 14,
                        style: {
                          gap: 8,
                          borderColor: theme.colors.status.success,
                          backgroundColor: theme.colors.status.successSoft,
                        },
                      },
                      h.view
                        .style({
                          flexDirection: "row",
                          alignItems: "center",
                          gap: 10,
                        })
                        .children(
                          ukitIcon(h, {
                            name: "ShieldCheck",
                            size: 22,
                            color: theme.colors.status.success,
                          }),
                          h.text
                            .style({
                              ...typo.tileLabel,
                              flex: 1,
                              color: theme.colors.status.success,
                            })
                            .children(
                              "Document Integrity Verified — 0 bytes modified since sealing",
                            ),
                        ),
                      h.text
                        .style({ ...typo.bodyMuted, fontSize: 12.5 })
                        .children(
                          `Issuer: ${verification.issuerName ?? "uKit User"} • ${verification.timestamp ?? ""}`,
                        ),
                      h.text
                        .style({
                          ...typo.monoMeta,
                          fontSize: 10.5,
                          color: theme.colors.ink.primary,
                        })
                        .children(`SHA-256: ${verification.recordedHash ?? ""}`),
                    )
                  : m3Card(
                      h,
                      {
                        theme,
                        tone: "elevated",
                        padding: 14,
                        style: {
                          gap: 8,
                          borderColor: theme.colors.status.danger,
                          backgroundColor: theme.colors.status.dangerSoft,
                        },
                      },
                      h.view
                        .style({
                          flexDirection: "row",
                          alignItems: "center",
                          gap: 10,
                        })
                        .children(
                          ukitIcon(h, {
                            name: "ShieldAlert",
                            size: 22,
                            color: theme.colors.status.danger,
                          }),
                          h.text
                            .style({
                              ...typo.tileLabel,
                              flex: 1,
                              color: theme.colors.status.danger,
                            })
                            .children(
                              "Tamper Alert — Document content differs from original ProofSeal hash",
                            ),
                        ),
                      h.text
                        .style({
                          ...typo.monoMeta,
                          fontSize: 10.5,
                          color: theme.colors.ink.primary,
                        })
                        .children(
                          `Recorded: ${verification.recordedHash?.slice(0, 16) ?? ""}...\nComputed: ${verification.computedHash?.slice(0, 16) ?? ""}...`,
                        ),
                    ),
        );
    }

    case "protect-pdf": {
      const pwd = model.params.protectPassword;
      const confirmPwd = model.params.protectConfirmPassword;
      const strength = evaluatePasswordStrength(pwd);
      const strengthColor =
        strength.score === 3
          ? theme.colors.status.success
          : strength.score === 2
            ? theme.colors.status.warning
            : theme.colors.status.danger;
      const strengthSoft =
        strength.score === 3
          ? theme.colors.status.successSoft
          : strength.score === 2
            ? theme.colors.status.warningSoft
            : theme.colors.status.dangerSoft;
      const hasMismatch = confirmPwd.length > 0 && pwd !== confirmPwd;
      const hasMatch = confirmPwd.length > 0 && pwd === confirmPwd && pwd.length > 0;

      return h.view
        .style({ gap: 12 })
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
                .style({ ...typo.tileLabel })
                .children("Security Settings"),
              pwd.length > 0
                ? h.view
                    .style({
                      paddingHorizontal: 10,
                      paddingVertical: 3,
                      borderRadius: layout.radiusPill,
                      backgroundColor: strengthSoft,
                    })
                    .children(
                      h.text
                        .style({
                          fontSize: 11,
                          fontWeight: "700",
                          color: strengthColor,
                        })
                        .children(strength.label),
                    )
                : null,
            ),

          // Password Input
          h.view
            .style({ gap: 6 })
            .children(
              h.text
                .style({ ...typo.bodyMuted, fontWeight: "600" })
                .children("Password"),
              h.view
                .style({
                  flexDirection: "row",
                  alignItems: "center",
                  backgroundColor: theme.colors.bg.elevated,
                  borderWidth: layout.borderWidth,
                  borderColor: theme.colors.border.subtle,
                  borderRadius: layout.radiusMd,
                  paddingRight: 8,
                })
                .children(
                  h.input
                    .style({
                      flex: 1,
                      paddingHorizontal: 14,
                      paddingVertical: 11,
                      fontSize: 15,
                      color: theme.colors.ink.primary,
                    })
                    .prop("value", pwd)
                    .prop("placeholder", "Enter PDF password")
                    .prop(
                      "placeholderTextColor",
                      theme.colors.ink.muted,
                    )
                    .prop("autoCapitalize", "none")
                    .prop("autoCorrect", false)
                    .prop("secureTextEntry", !model.params.showProtectPassword)
                    .on("input", ({ value }) =>
                      WorkspaceMessage.UpdatedProtectPassword({
                        password: value,
                      }),
                    ),
                  h.view
                    .style({
                      width: 36,
                      height: 36,
                      borderRadius: layout.radiusSm,
                      alignItems: "center",
                      justifyContent: "center",
                    })
                    .prop("role", "button")
                    .prop(
                      "accessibilityLabel",
                      model.params.showProtectPassword
                        ? "Hide password"
                        : "Show password",
                    )
                    .on(
                      "press",
                      WorkspaceMessage.ToggledShowProtectPassword(),
                    )
                    .children(
                      ukitIcon(h, {
                        name: model.params.showProtectPassword
                          ? "EyeOff"
                          : "Eye",
                        size: 18,
                        color: theme.colors.ink.secondary,
                      }),
                    ),
                ),
            ),

          // Confirm Password Input
          h.view
            .style({ gap: 6 })
            .children(
              h.text
                .style({ ...typo.bodyMuted, fontWeight: "600" })
                .children("Confirm Password"),
              h.view
                .style({
                  flexDirection: "row",
                  alignItems: "center",
                  backgroundColor: theme.colors.bg.elevated,
                  borderWidth: layout.borderWidth,
                  borderColor: hasMismatch
                    ? theme.colors.status.danger
                    : hasMatch
                      ? theme.colors.status.success
                      : theme.colors.border.subtle,
                  borderRadius: layout.radiusMd,
                  paddingRight: 8,
                })
                .children(
                  h.input
                    .style({
                      flex: 1,
                      paddingHorizontal: 14,
                      paddingVertical: 11,
                      fontSize: 15,
                      color: theme.colors.ink.primary,
                    })
                    .prop("value", confirmPwd)
                    .prop("placeholder", "Re-enter password")
                    .prop(
                      "placeholderTextColor",
                      theme.colors.ink.muted,
                    )
                    .prop("autoCapitalize", "none")
                    .prop("autoCorrect", false)
                    .prop(
                      "secureTextEntry",
                      !model.params.showProtectConfirmPassword,
                    )
                    .on("input", ({ value }) =>
                      WorkspaceMessage.UpdatedProtectConfirmPassword({
                        password: value,
                      }),
                    ),
                  h.view
                    .style({
                      width: 36,
                      height: 36,
                      borderRadius: layout.radiusSm,
                      alignItems: "center",
                      justifyContent: "center",
                    })
                    .prop("role", "button")
                    .prop(
                      "accessibilityLabel",
                      model.params.showProtectConfirmPassword
                        ? "Hide confirm password"
                        : "Show confirm password",
                    )
                    .on(
                      "press",
                      WorkspaceMessage.ToggledShowProtectConfirmPassword(),
                    )
                    .children(
                      ukitIcon(h, {
                        name: model.params.showProtectConfirmPassword
                          ? "EyeOff"
                          : "Eye",
                        size: 18,
                        color: theme.colors.ink.secondary,
                      }),
                    ),
                ),
              hasMismatch
                ? h.text
                    .style({
                      fontSize: 12,
                      fontWeight: "600",
                      color: theme.colors.status.danger,
                    })
                    .children("Passwords do not match")
                : hasMatch
                  ? h.text
                      .style({
                        fontSize: 12,
                        fontWeight: "600",
                        color: theme.colors.status.success,
                      })
                      .children("Passwords match")
                  : null,
            ),
        );
    }

    case "compress-pdf": {
      const presets = [
        {
          id: "extreme" as const,
          title: "Extreme Compression",
          subtitle: "Lowest file size, compact quality",
          meta: "75 DPI • Max savings",
        },
        {
          id: "recommended" as const,
          title: "Recommended Compression",
          subtitle: "Balanced quality and size reduction",
          meta: "110 DPI • Best balance",
          recommended: true,
        },
        {
          id: "light" as const,
          title: "Light Compression",
          subtitle: "High visual clarity, gentle reduction",
          meta: "150 DPI • Sharp text",
        },
      ];
      return h.view
        .style({ gap: 10 })
        .children(
          h.text
            .style({ ...typo.tileLabel })
            .children("Compression Level"),
          ...presets.map((preset) => {
            const active = model.params.pdfCompressionLevel === preset.id;
            return h.view
              .key(preset.id)
              .style({
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 12,
                paddingHorizontal: 14,
                paddingVertical: 12,
                borderRadius: layout.radiusLg,
                borderWidth: active ? 1.5 : layout.borderWidth,
                borderColor: active
                  ? theme.colors.accent.primary
                  : theme.colors.border.subtle,
                backgroundColor: active
                  ? theme.colors.accent.soft
                  : theme.colors.bg.elevated,
              })
              .prop("role", "radio")
              .prop("accessibilityState", { selected: active })
              .prop(
                "accessibilityLabel",
                `${preset.title}: ${preset.subtitle}`,
              )
              .on(
                "press",
                WorkspaceMessage.SelectedPdfCompressionLevel({
                  level: preset.id,
                }),
              )
              .children(
                h.view
                  .style({ flex: 1, gap: 3 })
                  .children(
                    h.view
                      .style({
                        flexDirection: "row",
                        alignItems: "center",
                        gap: 8,
                        flexWrap: "wrap",
                      })
                      .children(
                        h.text
                          .style({
                            ...typo.tileLabel,
                            fontSize: 14.5,
                            color: active
                              ? theme.colors.accent.primary
                              : theme.colors.ink.primary,
                          })
                          .children(preset.title),
                        preset.recommended
                          ? h.view
                              .style({
                                paddingHorizontal: 7,
                                paddingVertical: 2,
                                borderRadius: layout.radiusPill,
                                backgroundColor: theme.colors.accent.primary,
                              })
                              .children(
                                h.text
                                  .style({
                                    fontSize: 9.5,
                                    fontWeight: "700",
                                    color: theme.colors.accent.ink,
                                    letterSpacing: 0.4,
                                  })
                                  .children("DEFAULT"),
                              )
                          : null,
                      ),
                    h.text
                      .style({ ...typo.bodyMuted, fontSize: 12.5 })
                      .children(preset.subtitle),
                    h.text
                      .style({
                        ...typo.monoMeta,
                        fontSize: 10.5,
                        color: theme.colors.ink.muted,
                      })
                      .children(preset.meta),
                  ),
                // Material Radio Indicator
                h.view
                  .style({
                    width: 22,
                    height: 22,
                    borderRadius: 11,
                    borderWidth: 2,
                    borderColor: active
                      ? theme.colors.accent.primary
                      : theme.colors.border.focus,
                    alignItems: "center",
                    justifyContent: "center",
                    backgroundColor: theme.colors.bg.surface,
                  })
                  .children(
                    active
                      ? h.view.style({
                          width: 11,
                          height: 11,
                          borderRadius: 6,
                          backgroundColor: theme.colors.accent.primary,
                        })
                      : null,
                  ),
              );
          }),
        );
    }

    case "markup-to-pdf":
      return h.text
        .style({ ...typo.bodyMuted })
        .children(
          "Clean typography and code formatting will be rendered directly to an offline printable PDF.",
        );

    case null:
      return null;
  }
}

function getPdfPreviewThumbnails(
  model: WorkspaceModelType,
): readonly PdfThumbnailItem[] {
  if (model.pdfThumbnails.length > 0) {
    return model.pdfThumbnails;
  }
  if (model.pdfPageCount !== null && model.pdfPageCount > 0) {
    return Array.from({ length: model.pdfPageCount }, (_, idx) => ({
      pageNumber: idx + 1,
      uri: null,
      width: 540,
      height: 720,
    }));
  }
  return [];
}

function renderPreviewViewerModal(
  h: WorkspaceH,
  model: WorkspaceModelType,
  theme: AppTheme,
) {
  if (model.inspectedPdfPage !== null) {
    const thumbnails = getPdfPreviewThumbnails(model);
    const inspectedThumb =
      thumbnails.find((t) => t.pageNumber === model.inspectedPdfPage) ?? null;
    if (inspectedThumb === null) {
      return null;
    }
    const isSplitMode = model.selectedAction === "pdf-split";
    const selectedPages = parseSelectedPages(
      model.params.splitPageRange,
      model.pdfPageCount,
    );
    const isSelected =
      isSplitMode && selectedPages.includes(inspectedThumb.pageNumber);

    return m3PreviewViewer(h, {
      uri: inspectedThumb.uri,
      title: `Page ${inspectedThumb.pageNumber} of ${thumbnails.length}`,
      subtitle:
        inspectedThumb.sourceName !== undefined &&
        inspectedThumb.sourcePageNumber !== undefined
          ? `${inspectedThumb.sourceName} · page ${inspectedThumb.sourcePageNumber}`
          : `${inspectedThumb.width} × ${inspectedThumb.height} px`,
      emptyMessage:
        inspectedThumb.renderError ??
        (inspectedThumb.loading
          ? "Rendering page preview..."
          : "Preview rendering unavailable for this page."),
      canPrev: inspectedThumb.pageNumber > 1,
      canNext: inspectedThumb.pageNumber < thumbnails.length,
      selectLabel: isSplitMode
        ? isSelected
          ? "Selected"
          : "Select Page"
        : undefined,
      isSelected: isSplitMode ? isSelected : undefined,
      theme,
      onClose: WorkspaceMessage.InspectedPdfPage({ pageNumber: null }),
      onPrev: WorkspaceMessage.InspectedPdfPage({
        pageNumber: Math.max(1, inspectedThumb.pageNumber - 1),
      }),
      onNext: WorkspaceMessage.InspectedPdfPage({
        pageNumber: Math.min(thumbnails.length, inspectedThumb.pageNumber + 1),
      }),
      onToggleSelect: isSplitMode
        ? WorkspaceMessage.ToggledPreviewPage({
            pageNumber: inspectedThumb.pageNumber,
          })
        : undefined,
    });
  }

  if (model.inspectedImageIndex !== null) {
    const imageFiles = model.files.filter((file) => file.category === "image");
    const idx = model.inspectedImageIndex;
    const inspectedFile = imageFiles[idx] ?? null;
    if (inspectedFile === null) {
      return null;
    }
    const subtitle =
      inspectedFile.width !== undefined && inspectedFile.height !== undefined
        ? `Image ${idx + 1} of ${imageFiles.length} · ${inspectedFile.width} × ${inspectedFile.height} px`
        : `Image ${idx + 1} of ${imageFiles.length} · ${formatBytes(inspectedFile.size)}`;

    return m3PreviewViewer(h, {
      uri: inspectedFile.uri,
      title: inspectedFile.name,
      subtitle,
      canPrev: idx > 0,
      canNext: idx < imageFiles.length - 1,
      theme,
      onClose: WorkspaceMessage.InspectedImage({ index: null }),
      onPrev: WorkspaceMessage.InspectedImage({
        index: Math.max(0, idx - 1),
      }),
      onNext: WorkspaceMessage.InspectedImage({
        index: Math.min(imageFiles.length - 1, idx + 1),
      }),
    });
  }

  return null;
}

function renderPreConversionPreview(
  h: WorkspaceH,
  model: WorkspaceModelType,
  theme: AppTheme,
) {
  const typo = makeTypography(theme);
  const firstFile = model.files[0];
  if (!firstFile) {
    return null;
  }

  // Unified Visual PDF Page Preview Grid (Split, Rotate, Watermark, Merge, PDF-to-Image)
  const allPdfs =
    model.files.length > 0 &&
    model.files.every((file) => file.category === "pdf");
  if (
    allPdfs &&
    model.selectedAction !== "organize-pdf" &&
    model.selectedAction !== "edit-pdf" &&
    model.selectedAction !== "ghost-redact"
  ) {
    return m3Card(
      h,
      { theme, tone: "surface", padding: 16 },
      renderPdfPageGridSection(h, model, theme),
    );
  }

  // Interactive Custom Image Cropper for Resize & Crop tool
  const imageFiles = model.files.filter((file) => file.category === "image");
  if (model.selectedAction === "image-resize-crop" && imageFiles.length > 0) {
    const primaryImage = imageFiles[0];
    if (!primaryImage) return null;
    return m3Card(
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
          h.text.style({ ...typo.tileLabel }).children("Interactive Crop"),
          h.text
            .style({
              ...typo.monoMeta,
              color: theme.colors.accent.primary,
              fontWeight: "700",
            })
            .children(
              model.params.cropAspect === "free"
                ? "Freeform"
                : model.params.cropAspect,
            ),
        ),
      m3ImageCropper(h, {
        uri: primaryImage.uri,
        imageWidth: primaryImage.width,
        imageHeight: primaryImage.height,
        aspect: model.params.cropAspect,
        cropRect: model.params.customCropRect,
        theme,
        onCropChange: ({ rect, sourceWidth, sourceHeight }) =>
          WorkspaceMessage.UpdatedCropRect({
            rect,
            sourceWidth,
            sourceHeight,
          }),
      }),
    );
  }

  // Image Previews (all selected images with real thumbnails and tap-to-zoom viewer)
  if (imageFiles.length > 0) {
    return m3Card(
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
          h.text.style({ ...typo.tileLabel }).children("Preview"),
          h.text
            .style({ ...typo.monoMeta })
            .children(`${imageFiles.length} image(s)`),
        ),
      h.text
        .style({ ...typo.bodyMuted })
        .children("Tap any image to open the full-screen zoom viewer"),
      h.scroll
        .prop("horizontal", true)
        .prop("showsHorizontalScrollIndicator", false)
        .prop("contentContainerStyle", { gap: 10 })
        .children(
          ...imageFiles.map((file, idx) => {
            const isZoomed = model.inspectedImageIndex === idx;
            return h.view
              .key(`img-preview-${file.id}`)
              .style({
                width: 144,
                borderRadius: layout.radiusMd,
                borderWidth: isZoomed ? 2 : layout.borderWidth,
                borderColor: isZoomed
                  ? theme.colors.accent.primary
                  : theme.colors.border.subtle,
                backgroundColor: theme.colors.bg.elevated,
                padding: 8,
                gap: 8,
              })
              .prop("role", "button")
              .prop("accessibilityLabel", `Inspect ${file.name}`)
              .on("press", WorkspaceMessage.InspectedImage({ index: idx }))
              .children(
                ukitImage(h, {
                  uri: file.uri,
                  width: 128,
                  height: 128,
                  borderRadius: 10,
                  resizeMode: "cover",
                }),
                h.text
                  .style({ ...typo.bodyMuted, fontSize: 11.5 })
                  .prop("numberOfLines", 1)
                  .prop("ellipsizeMode", "middle")
                  .children(file.name),
                h.view
                  .style({
                    flexDirection: "row",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: 4,
                  })
                  .children(
                    h.text
                      .style({ ...typo.monoMeta, fontSize: 10.5, flex: 1 })
                      .prop("numberOfLines", 1)
                      .children(
                        file.width !== undefined && file.height !== undefined
                          ? `${file.width}×${file.height}`
                          : formatBytes(file.size),
                      ),
                    h.view
                      .style({
                        width: 26,
                        height: 26,
                        borderRadius: 8,
                        backgroundColor: isZoomed
                          ? theme.colors.accent.soft
                          : theme.colors.bg.surface,
                        alignItems: "center",
                        justifyContent: "center",
                      })
                      .children(
                        ukitIcon(h, {
                          name: "ZoomIn",
                          size: 13,
                          color: isZoomed
                            ? theme.colors.accent.primary
                            : theme.colors.ink.secondary,
                        }),
                      ),
                  ),
              );
          }),
        ),
    );
  }

  return null;
}

function renderOutputSettingsCard(
  h: WorkspaceH,
  model: WorkspaceModelType,
  theme: AppTheme,
) {
  const typo = makeTypography(theme);
  const lockedExt = resolveLockedOutputExtension(
    model.selectedAction,
    model.files,
    model.params,
  );
  const previewFullName =
    lockedExt !== null
      ? resolveOutputFileName(
          model.params.outputFileName,
          `ukit-output.${lockedExt}`,
          lockedExt,
        )
      : null;
  const sizeSummary = estimateOutputSizeSummary(
    model.selectedAction,
    model.files,
    model.params,
    model.pdfPageCount,
    model.zipSummary,
    model.defaultMaxImageResolution,
    model.organizePages.filter((p) => p.kept).length,
  );

  return m3Card(
    h,
    { theme, tone: "surface", padding: 16, style: { gap: 12 } },
    h.text.style({ ...typo.tileLabel }).children("Output"),
    lockedExt !== null
      ? h.view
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
                h.view.style({ flex: 1 }).children(
                  renderInputField(h, theme, {
                    value: model.params.outputFileName,
                    placeholder: "Enter base filename",
                    onChange: (name) =>
                      WorkspaceMessage.UpdatedOutputFileName({ name }),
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
                  .prop("accessibilityLabel", `Locked file extension .${lockedExt}`)
                  .children(
                    h.text
                      .style({
                        ...typo.monoMeta,
                        fontSize: 13.5,
                        fontWeight: "700",
                        color: theme.colors.accent.primary,
                      })
                      .children(`.${lockedExt}`),
                  ),
              ),
            previewFullName !== null
              ? h.text
                  .style({ ...typo.monoMeta, fontSize: 11 })
                  .children(`Saves as ${previewFullName} (extension locked)`)
              : null,
          )
      : null,
    h.view
      .style({
        minHeight: layout.minTouchTarget,
        borderRadius: layout.radiusMd,
        borderWidth: layout.borderWidth,
        borderColor: theme.colors.border.subtle,
        backgroundColor: theme.colors.bg.elevated,
        paddingHorizontal: 12,
        paddingVertical: 10,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        gap: 10,
      })
      .prop(
        "accessibilityLabel",
        `${sizeSummary.isExact ? "Calculated File Size" : "Estimated File Size"}: ${sizeSummary.label}`,
      )
      .children(
        h.text
          .style({ ...typo.bodyMuted, fontWeight: "600" })
          .children(
            sizeSummary.isExact ? "Calculated File Size" : "Estimated File Size",
          ),
        h.text
          .style({
            ...typo.monoMeta,
            fontSize: 13,
            fontWeight: "700",
            color: theme.colors.accent.primary,
          })
          .children(sizeSummary.label),
      ),
  );
}

function renderCompletedView(
  h: WorkspaceH,
  model: WorkspaceModelType,
  theme: AppTheme,
) {
  const typo = makeTypography(theme);
  const delta = formatSizeDeltaPercent(
    model.totalInputBytes,
    model.totalOutputBytes,
  );
  const showDelta = model.totalInputBytes > 0;

  return h.view
    .style({ gap: 16 })
    .children(
      m3Card(
        h,
        { theme, tone: "tonal", radius: layout.radiusXl, padding: 16, outlined: false },
        h.view
          .style({ gap: 10 })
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
                    ukitIcon(h, {
                      name: "CheckCircle2",
                      size: 20,
                      color: theme.colors.status.success,
                    }),
                    h.text
                      .style({
                        ...typo.tileLabel,
                        color: theme.colors.status.success,
                      })
                      .children("Completed"),
                  ),
                showDelta
                  ? h.view
                      .style({
                        paddingHorizontal: 10,
                        paddingVertical: 4,
                        borderRadius: layout.radiusPill,
                        backgroundColor: delta.isReduced
                          ? theme.colors.status.successSoft
                          : theme.colors.bg.elevated,
                      })
                      .children(
                        h.text
                          .style({
                            ...typo.monoMeta,
                            fontWeight: "700",
                            color: delta.isReduced
                              ? theme.colors.status.success
                              : theme.colors.ink.primary,
                          })
                          .children(delta.label),
                      )
                  : null,
              ),
            showDelta
              ? h.text
                  .style({ ...typo.monoMeta, fontSize: 13 })
                  .children(
                    `${formatBytes(model.totalInputBytes)} → ${formatBytes(model.totalOutputBytes)}`,
                  )
              : h.text
                  .style({ ...typo.monoMeta, fontSize: 13 })
                  .children(
                    `Generated ${model.outputs.length} file (${formatBytes(model.totalOutputBytes)})`,
                  ),
            model.params.ghostRedactReport !== null
              ? h.view
                  .style({
                    marginTop: 6,
                    paddingHorizontal: 10,
                    paddingVertical: 5,
                    borderRadius: layout.radiusPill,
                    backgroundColor: theme.colors.status.successSoft,
                    alignSelf: "flex-start",
                  })
                  .children(
                    h.text
                      .style({
                        fontSize: 11.5,
                        fontWeight: "700",
                        color: theme.colors.status.success,
                      })
                      .children(
                        `${model.params.ghostRedactReport.redactedRegionCount} sensitive region${model.params.ghostRedactReport.redactedRegionCount === 1 ? "" : "s"} burned • ${model.params.ghostRedactReport.strippedMetadataCount} metadata tag${model.params.ghostRedactReport.strippedMetadataCount === 1 ? "" : "s"} purged`,
                      ),
                  )
              : null,
          ),
      ),

      h.view
        .style({ gap: 10 })
        .children(
          ...model.outputs.map((out) => {
            const isSharing = h.isRunning(ShareOutputCommand);
            const isSaving = h.isRunning(SaveOutputCommand);
            return m3Card(
              h,
              { theme, tone: "surface", radius: layout.radiusXl, padding: 16 },
              h.view
                .key(out.id)
                .style({ gap: 12 })
                .children(
                  h.view
                    .style({
                      flexDirection: "row",
                      alignItems: "center",
                      justifyContent: "space-between",
                      gap: 10,
                    })
                    .children(
                      h.text
                        .style({ ...typo.bodyFileName, flex: 1 })
                        .prop("numberOfLines", 1)
                        .prop("ellipsizeMode", "middle")
                        .children(out.name),
                      h.text
                        .style({ ...typo.monoMeta })
                        .children(formatBytes(out.size)),
                    ),
                  h.view
                    .style({ flexDirection: "row", gap: 10 })
                    .children(
                      h.view.style({ flex: 1 }).children(
                        m3Button(h, {
                          label: "Share",
                          icon: "Share2",
                          variant: "tonal",
                          fullWidth: true,
                          disabled: isSharing,
                          theme,
                          onPress: WorkspaceMessage.ClickedShareOutput({
                            uri: out.uri,
                            mimeType: out.mimeType,
                          }),
                        }),
                      ),
                      h.view.style({ flex: 1 }).children(
                        m3AnimatedDownloadButton(h, {
                          status:
                            isSaving && model.savingOutputId === out.id
                              ? "downloading"
                              : out.savedUri !== null
                                ? "completed"
                                : model.saveErrorId === out.id
                                  ? "error"
                                  : "idle",
                          progress:
                            isSaving && model.savingOutputId === out.id
                              ? model.saveProgress
                              : out.savedUri !== null
                                ? 1
                                : 0,
                          idleLabel: "Save Output",
                          downloadingLabel: "Saving",
                          completedLabel: "Saved",
                          errorLabel: "Retry Save",
                          disabled: isSaving && model.savingOutputId !== out.id,
                          theme,
                          onPress: WorkspaceMessage.ClickedSaveOutput({
                            id: out.id,
                            uri: out.uri,
                            name: out.name,
                            mimeType: out.mimeType,
                            targetDirUri: model.saveDirectoryUri,
                          }),
                        }),
                      ),
                    ),
                ),
            );
          }),
        ),

      h.view
        .style({
          gap: 12,
          marginTop: 4,
          backgroundColor: "transparent",
          borderWidth: 0,
        })
        .children(
          m3Button(h, {
            label: "Done",
            variant: "tonal",
            fullWidth: true,
            theme,
            style: { borderRadius: layout.radiusPill, overflow: "hidden" },
            onPress: WorkspaceMessage.ClickedClose(),
          }),
          model.selectedAction === "qr-generate"
            ? null
            : h.view
                .style({
                  minHeight: layout.minTouchTarget,
                  paddingHorizontal: 16,
                  paddingVertical: 10,
                  alignItems: "center",
                  justifyContent: "center",
                  backgroundColor: "transparent",
                  borderWidth: 0,
                })
                .prop("role", "button")
                .prop("accessibilityLabel", "Process Another File")
                .on("press", WorkspaceMessage.ClickedReset())
                .children(
                  h.text
                    .style({
                      ...typo.tileLabel,
                      fontSize: 14.5,
                      color: theme.colors.ink.secondary,
                    })
                    .children("Process Another File"),
                ),
        ),
    );
}

export const WorkspaceComponent = WorkspaceDef.make({
  init: initWorkspace,
  update: updateWorkspace,
  subscriptions: () => [
    WorkspaceThemeSub,
    WorkspacePdfThumbnailsSub,
    WorkspaceProgressSub,
  ],
  view: (h, model) => {
    const theme = getTheme(model.themeId);
    const typo = makeTypography(theme);
    const isProcessing = h.isRunning(ProcessFilesCommand);
    const isPicking =
      h.isRunning(PickDocumentsCommand) || h.isRunning(PickImagesCommand);
    const primaryCategory = model.files[0]?.category;
    const canAddMore =
      model.selectedAction === "zip-compress" ||
      primaryCategory === "pdf" ||
      primaryCategory === "image";

    const headerTitle =
      model.lockedToolMode && model.selectedAction !== null
        ? ACTION_LABELS[model.selectedAction]
        : "Active Workspace";

    const allPdfs =
      model.files.length > 0 &&
      model.files.every((file) => file.category === "pdf");
    const isOrganizeFullscreen =
      allPdfs &&
      model.isOrganizeFullscreen &&
      model.status === "configuring" &&
      !isProcessing;

    const showBackgroundPill =
      model.isBackgroundMinimized &&
      (isProcessing || model.status === "completed" || model.errorMessage !== null);
    const pillStatus: "processing" | "completed" | "error" =
      model.status === "completed"
        ? "completed"
        : model.errorMessage !== null && !isProcessing
          ? "error"
          : "processing";
    const actionLabel =
      model.selectedAction !== null
        ? ACTION_LABELS[model.selectedAction]
        : "Processing";
    const pillTitle =
      pillStatus === "completed"
        ? "Conversion Complete"
        : pillStatus === "error"
          ? "Conversion Failed"
          : `${actionLabel}...`;
    const pillSubtitle =
      pillStatus === "completed"
        ? "Tap to view output"
        : pillStatus === "error"
          ? "Tap to view details"
          : model.activeFileName || "Running in background";

    return h.view
      .prop("pointerEvents", "box-none")
      .style({
        position: "absolute",
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        zIndex: 999,
      })
      .children(
        m3BottomDrawer(
          h,
          {
            theme,
            visible: !model.isBackgroundMinimized,
            fullscreen: model.isDrawerFullscreen || isOrganizeFullscreen,
            onDismiss: WorkspaceMessage.ClosedDrawer(),
            onToggleFullscreen: ({ fullscreen }) =>
              WorkspaceMessage.ToggledDrawerFullscreen({ fullscreen }),
          },
          h.view
            .style({ flex: 1, backgroundColor: theme.colors.bg.canvas })
        .children(
          // Compact Single-Row Drawer Header
          h.view
            .style({
              paddingHorizontal: layout.screenPaddingH,
              paddingTop: 2,
              paddingBottom: 10,
              borderBottomWidth: layout.borderWidth,
              borderBottomColor: theme.colors.border.subtle,
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 10,
            })
              .children(
                h.text
                  .style({ ...typo.screenTitle, flex: 1 })
                  .prop("numberOfLines", 1)
                  .children(headerTitle),
                h.view
                  .style({
                    flexDirection: "row",
                    alignItems: "center",
                    gap: 8,
                  })
                  .children(
                    h.view
                      .style({
                        width: 36,
                        height: 36,
                        borderRadius: 999,
                        backgroundColor: theme.colors.bg.surface,
                        borderWidth: layout.borderWidth,
                        borderColor: theme.colors.border.subtle,
                        alignItems: "center",
                        justifyContent: "center",
                      })
                      .prop("role", "button")
                      .prop(
                        "accessibilityLabel",
                        model.isDrawerFullscreen || isOrganizeFullscreen
                          ? "Restore drawer height"
                          : "Expand drawer to full screen",
                      )
                      .on(
                        "press",
                        WorkspaceMessage.ToggledDrawerFullscreen({
                          fullscreen: !(
                            model.isDrawerFullscreen || isOrganizeFullscreen
                          ),
                        }),
                      )
                      .children(
                        ukitIcon(h, {
                          name:
                            model.isDrawerFullscreen || isOrganizeFullscreen
                              ? "Minimize2"
                              : "Maximize2",
                          size: 16,
                          color: theme.colors.ink.primary,
                        }),
                      ),
                    h.view
                      .style({
                        width: 36,
                        height: 36,
                        borderRadius: 999,
                        backgroundColor: theme.colors.bg.surface,
                        borderWidth: layout.borderWidth,
                        borderColor: theme.colors.border.subtle,
                        alignItems: "center",
                        justifyContent: "center",
                      })
                      .prop("role", "button")
                      .prop("accessibilityLabel", "Close workspace")
                      .on("press", WorkspaceMessage.ClickedClose())
                      .children(
                        ukitIcon(h, {
                          name: "X",
                          size: 16,
                          color: theme.colors.ink.primary,
                        }),
                      ),
                  ),
              ),

            // Error banner
            m3ErrorBanner(h, {
              message: model.errorMessage,
              onDismiss: WorkspaceMessage.DismissedError(),
              theme,
              marginHorizontal: layout.screenPaddingH,
              marginTop: 12,
            }),

            // Body Scroll (or Edge-to-Edge Fullscreen Organize PDF)
            isOrganizeFullscreen
              ? h.view
                  .style({
                    flex: 1,
                    paddingHorizontal: layout.screenPaddingH,
                    paddingTop: 8,
                    paddingBottom: 8,
                  })
                  .children(
                    model.selectedAction === "edit-pdf"
                      ? renderPdfEditorSection(model, theme)
                      : model.selectedAction === "ghost-redact"
                        ? renderGhostRedactSection(model, theme)
                        : renderPdfPageGridSection(h, model, theme),
                  )
              : h.scroll
                  .style({ flex: 1 })
                  .prop("virtualized", true)
                  .prop("contentContainerStyle", {
                    padding: layout.screenPaddingH,
                    paddingBottom: 32,
                    gap: 16,
                  })
                  .children(
                model.status === "idle"
                    ? h.view
                        .style({ gap: 14 })
                        .children(
                          m3Card(
                            h,
                            {
                              theme,
                              tone: "elevated",
                              radius: layout.radiusXl,
                              padding: 24,
                              style: { alignItems: "center", gap: 10 },
                            },
                            ukitIcon(h, {
                              name: "FolderUp",
                              size: 32,
                              color: theme.colors.accent.primary,
                            }),
                            h.text
                              .style({ ...typo.screenTitle, fontSize: 17 })
                              .children("Drop or Select Files"),
                            h.text
                              .style({ ...typo.bodyMuted, textAlign: "center" })
                              .children(
                                "Auto-detects PDF, Images, ZIP, or Markdown",
                              ),
                          ),
                          h.view
                            .style({
                              flexDirection: "row",
                              gap: 10,
                              backgroundColor: "transparent",
                              borderWidth: 0,
                            })
                            .children(
                              h.view
                                .style({
                                  flex: 1,
                                  backgroundColor: "transparent",
                                  borderWidth: 0,
                                })
                                .children(
                                  m3Button(h, {
                                    label: isPicking
                                      ? "Loading..."
                                      : "Browse Files",
                                    variant: "tonal",
                                    icon: "FolderOpen",
                                    fullWidth: true,
                                    disabled: isPicking,
                                    theme,
                                    style: { borderRadius: layout.radiusPill },
                                    onPress:
                                      WorkspaceMessage.ClickedPickDocuments({
                                        append: false,
                                      }),
                                  }),
                                ),
                              h.view
                                .style({
                                  flex: 1,
                                  backgroundColor: "transparent",
                                  borderWidth: 0,
                                })
                                .children(
                                  m3Button(h, {
                                    label: isPicking
                                      ? "Loading..."
                                      : "Photo Gallery",
                                    variant: "outlined",
                                    icon: "ImagePlus",
                                    fullWidth: true,
                                    disabled: isPicking,
                                    theme,
                                    style: { borderRadius: layout.radiusPill },
                                    onPress: WorkspaceMessage.ClickedPickImages(
                                      {
                                        append: false,
                                      },
                                    ),
                                  }),
                                ),
                            ),
                        )
                    : model.status === "configuring"
                      ? h.view
                          .style({
                            gap: 16,
                            opacity: isProcessing ? 0.65 : 1,
                          })
                          .prop(
                            "pointerEvents",
                            isProcessing ? "none" : "auto",
                          )
                          .children(
                            model.files.length > 0
                              ? m3FileQueue(h, {
                                  items: model.files,
                                  theme,
                                  onRemove: (id) =>
                                    WorkspaceMessage.RemovedFile({ id }),
                                  onReorder: (fromIndex, toIndex) =>
                                    WorkspaceMessage.ReorderedFiles({
                                      fromIndex,
                                      toIndex,
                                    }),
                                  canAddMore,
                                  onAddMore:
                                    primaryCategory === "image" &&
                                    model.selectedAction !== "zip-compress"
                                      ? WorkspaceMessage.ClickedPickImages({
                                          append: true,
                                        })
                                      : WorkspaceMessage.ClickedPickDocuments({
                                          append: true,
                                        }),
                                })
                              : null,

                            model.availableActions.length > 1
                              ? h.view
                                  .style({ gap: 10 })
                                  .children(
                                    h.text
                                      .style({ ...typo.sectionTitle })
                                      .children("Available Tools"),
                                    h.scroll
                                      .prop("horizontal", true)
                                      .prop("showsHorizontalScrollIndicator", false)
                                      .prop("contentContainerStyle", { gap: 8 })
                                      .children(
                                        ...model.availableActions.map(
                                          (actionId) =>
                                            m3Chip(h, {
                                              label: ACTION_LABELS[actionId],
                                              active:
                                                model.selectedAction === actionId,
                                              compact: true,
                                              theme,
                                              onPress:
                                                WorkspaceMessage.SelectedAction({
                                                  action: actionId,
                                                }),
                                            }),
                                        ),
                                      ),
                                  )
                              : null,

                            model.files.length > 0
                              ? renderPreConversionPreview(h, model, theme)
                              : null,

                            model.selectedAction !== null
                              ? m3Card(
                                  h,
                                  { theme, tone: "surface", padding: 16 },
                                  renderToolControls(h, model, theme),
                                )
                              : null,

                            model.selectedAction !== null
                              ? renderOutputSettingsCard(h, model, theme)
                              : null,
                          )
                      : renderCompletedView(h, model, theme),
              ),

            // Bottom Execution Bar (unified AnimatedDownloadButton for 0%->100% progress)
            model.status === "configuring"
              ? h.view
                  .style({
                    paddingHorizontal: layout.screenPaddingH,
                    paddingVertical: 14,
                    borderTopWidth: layout.borderWidth,
                    borderTopColor: theme.colors.border.subtle,
                    backgroundColor: theme.colors.bg.canvas,
                  })
                  .children(
                    m3AnimatedDownloadButton(h, {
                      status: isProcessing ? "downloading" : "idle",
                      progress: isProcessing ? model.processProgress : 0,
                      icon: "play",
                      idleLabel: primaryCtaLabel(model.selectedAction),
                      downloadingLabel: "Processing",
                      completedLabel: "Done",
                      errorLabel: "Retry",
                      disabled: model.selectedAction === null,
                      theme,
                      onPress: WorkspaceMessage.ClickedProcess(),
                    }),
                  )
              : null,

            // Top-anchored smooth status toast pill (auto-dismisses after 1.1s)
            m3StatusToastPill(h, {
              revision: model.statusRevision,
              label: model.statusNotice,
              placement: "top-overlay",
              icon: "CheckCircle2",
              durationMs: 1100,
              topOffset: 10,
              theme,
            }),

            // Full-Screen Pinch-to-Zoom PDF & Image Preview Overlay
            renderPreviewViewerModal(h, model, theme),
        ),
        ),

        // Floating Background Conversion Pop-up above Tab Bar
        m3BackgroundConversionPill(h, {
          visible: showBackgroundPill,
          status: pillStatus,
          progress: model.processProgress,
          title: pillTitle,
          subtitle: pillSubtitle,
          theme,
          onPress: WorkspaceMessage.RestoredFromBackground(),
          onDismiss: WorkspaceMessage.DismissedBackgroundPill(),
        }),
      );
  },
});
