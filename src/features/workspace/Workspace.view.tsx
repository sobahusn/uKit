import { Subscription } from "effect/ui";
import type { Native } from "@effect/ui-native";
import { Stream } from "effect";
import {
  m3AnimatedDownloadButton,
  m3BottomDrawer,
  m3Button,
  m3Card,
  m3Chip,
  m3ErrorBanner,
  m3FileQueue,
  m3ImageCropper,
  m3PreviewViewer,
  m3ProgressBar,
  m3QualityControl,
  m3StatusToastPill,
  ukitIcon,
  ukitImage,
} from "../../components/ui";
import { parseSelectedPages } from "../../core/EnginesLayer";
import { resolveOutputFileName } from "../../core/FileSystemLayer";
import { pdfThumbnailUpdatesStream } from "../../core/pdf/pdfThumbnails";
import { themeChangesStream } from "../../core/SettingsLayer";
import { type AppTheme, getTheme, layout, makeTypography } from "../../theme/themes";
import { formatBytes, formatSizeDeltaPercent } from "../../utils/formatters";
import type { UkitActionId } from "../../utils/mimeDetector";
import { renderOrganizePdfControls } from "./OrganizePdfView";
import {
  InspectExifCommand,
  InspectPdfPagesCommand,
  InspectZipCommand,
  PickDocumentsCommand,
  PickImagesCommand,
  ProcessFilesCommand,
  SaveOutputCommand,
  ShareOutputCommand,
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

  // Full Visual PDF Page Preview (single PDF tools & multi-PDF Merge)
  const allPdfs =
    model.files.length > 0 &&
    model.files.every((file) => file.category === "pdf");
  if (allPdfs && model.selectedAction !== "organize-pdf") {
    const isInspecting = h.isRunning(InspectPdfPagesCommand);
    const isSplitMode = model.selectedAction === "pdf-split";
    const selectedPages = parseSelectedPages(
      model.params.splitPageRange,
      model.pdfPageCount,
    );
    const selectedSet = new Set(selectedPages);
    const thumbnails = getPdfPreviewThumbnails(model);

    return m3Card(
      h,
      { theme, tone: "surface", padding: 14, style: { gap: 12 } },
      h.view
        .style({
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 8,
        })
        .children(
          h.text.style({ ...typo.tileLabel }).children("PDF Page Preview"),
          h.text
            .style({
              ...typo.monoMeta,
              color: theme.colors.accent.primary,
              fontWeight: "700",
            })
            .children(
              isInspecting
                ? "Rendering pages..."
                : isSplitMode && model.pdfPageCount !== null
                  ? `${selectedPages.length} of ${model.pdfPageCount} selected`
                  : model.pdfPageCount !== null
                    ? `${model.pdfPageCount} pages`
                    : "PDF Document",
            ),
        ),

      thumbnails.length > 0
        ? h.view
            .style({
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 8,
            })
            .children(
              h.text
                .style({ ...typo.bodyMuted, flex: 1 })
                .children(
                  isSplitMode
                    ? "Tap a page to toggle Split range, or tap Zoom to inspect"
                    : "Tap any page to open the full-screen zoom viewer",
                ),
              isSplitMode
                ? h.view
                    .style({ flexDirection: "row", gap: 6 })
                    .children(
                      m3Chip(h, {
                        label: "All",
                        compact: true,
                        active:
                          model.pdfPageCount !== null &&
                          selectedPages.length === model.pdfPageCount,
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
            )
        : null,

      thumbnails.length === 0
        ? h.text
            .style({ ...typo.bodyMuted })
            .children(
              isInspecting
                ? "Preparing crisp page thumbnails..."
                : "Page thumbnails unavailable for this file.",
            )
        : h.scroll
            .prop("horizontal", true)
            .prop("showsHorizontalScrollIndicator", false)
            .prop("contentContainerStyle", { gap: 10 })
            .children(
              ...thumbnails.map((thumb) => {
                const isSelected =
                  isSplitMode && selectedSet.has(thumb.pageNumber);
                const isZoomed = model.inspectedPdfPage === thumb.pageNumber;
                const highlighted = isSelected || isZoomed;

                return h.view
                  .key(`pdf-page-${thumb.pageNumber}`)
                  .style({
                    width: 132,
                    borderRadius: layout.radiusMd,
                    borderWidth: highlighted ? 2 : layout.borderWidth,
                    borderColor: highlighted
                      ? theme.colors.accent.primary
                      : theme.colors.border.subtle,
                    backgroundColor: isSelected
                      ? theme.colors.accent.soft
                      : theme.colors.bg.elevated,
                    padding: 8,
                    gap: 8,
                    alignItems: "center",
                  })
                  .prop("role", "button")
                  .prop(
                    "accessibilityLabel",
                    isSplitMode
                      ? `Toggle page ${thumb.pageNumber}`
                      : `Inspect page ${thumb.pageNumber}`,
                  )
                  .prop("accessibilityState", { selected: highlighted })
                  .on(
                    "press",
                    isSplitMode
                      ? WorkspaceMessage.ToggledPreviewPage({
                          pageNumber: thumb.pageNumber,
                        })
                      : WorkspaceMessage.InspectedPdfPage({
                          pageNumber: thumb.pageNumber,
                        }),
                  )
                  .children(
                    h.view
                      .style({
                        width: 116,
                        height: 154,
                        borderRadius: 10,
                        overflow: "hidden",
                        backgroundColor: theme.colors.bg.surface,
                        alignItems: "center",
                        justifyContent: "center",
                      })
                      .children(
                        thumb.uri !== null
                          ? ukitImage(h, {
                              uri: thumb.uri,
                              width: 116,
                              height: 154,
                              borderRadius: 10,
                              resizeMode: "cover",
                            })
                          : thumb.loading
                            ? h.view
                                .style({
                                  width: "100%",
                                  height: "100%",
                                  backgroundColor: theme.colors.bg.tonal,
                                  alignItems: "center",
                                  justifyContent: "center",
                                })
                                .children(
                                  h.text
                                    .style({
                                      ...typo.monoMeta,
                                      fontSize: 10,
                                      color: theme.colors.ink.secondary,
                                    })
                                    .children(`Page ${thumb.pageNumber}`),
                                )
                            : h.view
                                .style({
                                  alignItems: "center",
                                  justifyContent: "center",
                                  gap: 4,
                                })
                                .children(
                                  ukitIcon(h, {
                                    name: "FileImage",
                                    size: 22,
                                    color: highlighted
                                      ? theme.colors.accent.primary
                                      : theme.colors.ink.secondary,
                                  }),
                                  h.text
                                    .style({ ...typo.monoMeta, fontSize: 11 })
                                    .children(`p.${thumb.pageNumber}`),
                                ),
                      ),
                    h.view
                      .style({
                        width: "100%",
                        flexDirection: "row",
                        alignItems: "center",
                        justifyContent: "space-between",
                        gap: 4,
                      })
                      .children(
                        h.view
                          .style({
                            paddingHorizontal: 7,
                            paddingVertical: 3,
                            borderRadius: 8,
                            backgroundColor: highlighted
                              ? theme.colors.accent.soft
                              : theme.colors.bg.tonal,
                          })
                          .children(
                            h.text
                              .style({
                                ...typo.monoMeta,
                                fontSize: 11,
                                fontWeight: highlighted ? "700" : "600",
                                color: highlighted
                                  ? theme.colors.accent.primary
                                  : theme.colors.ink.primary,
                              })
                              .children(`Page ${thumb.pageNumber}`),
                          ),
                        h.view
                          .style({
                            width: 28,
                            height: 28,
                            borderRadius: 9,
                            backgroundColor: isZoomed
                              ? theme.colors.accent.soft
                              : theme.colors.bg.surface,
                            alignItems: "center",
                            justifyContent: "center",
                          })
                          .prop("role", "button")
                          .prop(
                            "accessibilityLabel",
                            `Zoom page ${thumb.pageNumber}`,
                          )
                          .on(
                            "press",
                            WorkspaceMessage.InspectedPdfPage({
                              pageNumber: thumb.pageNumber,
                            }),
                          )
                          .children(
                            ukitIcon(h, {
                              name: "ZoomIn",
                              size: 14,
                              color: isZoomed
                                ? theme.colors.accent.primary
                                : theme.colors.ink.secondary,
                            }),
                          ),
                      ),
                    thumb.sourceName !== undefined &&
                      thumb.sourcePageNumber !== undefined
                      ? h.text
                          .style({
                            ...typo.bodyMuted,
                            fontSize: 10.5,
                            width: "100%",
                          })
                          .prop("numberOfLines", 1)
                          .prop("ellipsizeMode", "middle")
                          .children(
                            `${thumb.sourceName} · p.${thumb.sourcePageNumber}`,
                          )
                      : null,
                  );
              }),
            ),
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
        { theme, tone: "tonal", padding: 16 },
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
              { theme, tone: "surface", padding: 14 },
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
                              ? Math.max(0.65, model.saveProgress)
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
        .style({ gap: 10, marginTop: 4 })
        .children(
          m3Button(h, {
            label: "Done",
            variant: "outlined",
            fullWidth: true,
            theme,
            onPress: WorkspaceMessage.ClickedClose(),
          }),
          model.selectedAction === "qr-generate"
            ? null
            : m3Button(h, {
                label: "Process Another File",
                variant: "ghost",
                fullWidth: true,
                theme,
                onPress: WorkspaceMessage.ClickedReset(),
              }),
        ),
    );
}

export const WorkspaceComponent = WorkspaceDef.make({
  init: initWorkspace,
  update: updateWorkspace,
  subscriptions: () => [WorkspaceThemeSub, WorkspacePdfThumbnailsSub],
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

    const isOrganizeFullscreen =
      model.selectedAction === "organize-pdf" &&
      model.isOrganizeFullscreen &&
      model.status === "configuring" &&
      !isProcessing;

    return m3BottomDrawer(
      h,
      {
        theme,
        fullscreen: model.isDrawerFullscreen || isOrganizeFullscreen,
        onDismiss: WorkspaceMessage.ClosedDrawer(),
        onToggleFullscreen: ({ fullscreen }) =>
          WorkspaceMessage.ToggledDrawerFullscreen({ fullscreen }),
      },
      h.view
        .style({ flex: 1, backgroundColor: theme.colors.bg.canvas })
        .children(
          // Material Top App Bar
          h.view
            .style({
              paddingHorizontal: layout.screenPaddingH,
              paddingTop: 6,
              paddingBottom: 14,
              borderBottomWidth: layout.borderWidth,
              borderBottomColor: theme.colors.border.subtle,
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "space-between",
            })
              .children(
                h.text.style({ ...typo.screenTitle }).children(headerTitle),
                h.view
                  .style({
                    width: 40,
                    height: 40,
                    borderRadius: layout.radiusPill,
                    backgroundColor: theme.colors.bg.surface,
                    alignItems: "center",
                    justifyContent: "center",
                  })
                  .prop("role", "button")
                  .prop("accessibilityLabel", "Close workspace")
                  .on("press", WorkspaceMessage.ClickedClose())
                  .children(
                    ukitIcon(h, {
                      name: "X",
                      size: 18,
                      color: theme.colors.ink.primary,
                    }),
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
                  .children(renderOrganizePdfControls(h, model, theme))
              : h.scroll
                  .style({ flex: 1 })
                  .prop("contentContainerStyle", {
                    padding: layout.screenPaddingH,
                    paddingBottom: 32,
                    gap: 16,
                  })
                  .children(
                isProcessing
                  ? m3Card(
                      h,
                      { theme, tone: "surface", padding: 18 },
                      h.view
                        .style({ gap: 14 })
                        .children(
                          h.text
                            .style({ ...typo.tileLabel })
                            .children("Processing on device..."),
                          m3ProgressBar(h, {
                            progress: 65,
                            label: model.activeFileName,
                            theme,
                          }),
                          m3Button(h, {
                            label: "Cancel",
                            variant: "ghost",
                            fullWidth: true,
                            theme,
                            onPress: WorkspaceMessage.ClickedCancelProcessing(),
                          }),
                        ),
                    )
                  : model.status === "idle"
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
                                  onPress: WorkspaceMessage.ClickedPickDocuments({
                                    append: false,
                                  }),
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
                                  onPress: WorkspaceMessage.ClickedPickImages({
                                    append: false,
                                  }),
                                }),
                              ),
                            ),
                        )
                    : model.status === "configuring"
                      ? h.view
                          .style({ gap: 16 })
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

            // Bottom Execution Bar
            model.status === "configuring" && !isProcessing
              ? h.view
                  .style({
                    paddingHorizontal: layout.screenPaddingH,
                    paddingVertical: 14,
                    borderTopWidth: layout.borderWidth,
                    borderTopColor: theme.colors.border.subtle,
                    backgroundColor: theme.colors.bg.canvas,
                  })
                  .children(
                    m3Button(h, {
                      label: primaryCtaLabel(model.selectedAction),
                      variant: "filled",
                      fullWidth: true,
                      disabled: model.selectedAction === null,
                      theme,
                      style: { height: 52, borderRadius: 14 },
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
    );
  },
});
