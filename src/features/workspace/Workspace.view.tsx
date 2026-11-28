import type { Native } from "@effect/ui-native";
import { SafeArea } from "@effect/ui-native/kit";
import {
  brutalistButton,
  brutalistFileQueue,
  brutalistPill,
  brutalistProgressBar,
  brutalistQualityControl,
  ukitIcon,
} from "../../components/ui";
import {
  colors,
  formatBytes,
  formatSizeDeltaPercent,
  hardShadow,
  layout,
  typography,
} from "../../theme/tokens";
import type { UkitActionId } from "../../utils/mimeDetector";
import {
  PickDocumentsCommand,
  PickImagesCommand,
  ProcessFilesCommand,
  SaveOutputCommand,
  ShareOutputCommand,
} from "./Workspace.commands";
import {
  WorkspaceMessage,
  type WorkspaceMessageType,
  type WorkspaceModelType,
} from "./Workspace.schema";
import { initWorkspace, updateWorkspace, WorkspaceDef } from "./Workspace.update";

const ACTION_LABELS: Readonly<Record<UkitActionId, string>> = {
  "pdf-merge": "Merge PDF",
  "pdf-split": "Split PDF",
  "pdf-rotate": "Rotate PDF",
  "pdf-to-images": "PDF to Image",
  "images-to-pdf": "Image to PDF",
  "image-compress": "Compress Image",
  "image-convert": "Convert Format",
  "image-resize-crop": "Resize & Crop",
  "markup-to-pdf": "Markdown to PDF",
};

type WorkspaceH = Native.H<WorkspaceMessageType>;

function renderToolControls(h: WorkspaceH, model: WorkspaceModelType) {
  switch (model.selectedAction) {
    case "image-compress":
      return brutalistQualityControl(h, {
        value: model.params.compressQuality,
        onChange: (quality) =>
          WorkspaceMessage.UpdatedCompressQuality({ quality }),
      });

    case "image-convert":
      return h.view
        .style({ gap: 10 })
        .children(
          h.text
            .style({ ...typography.tileLabel })
            .children("Target Format"),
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
                h.view
                  .style({ flex: 1 })
                  .children(
                    brutalistPill(h, {
                      label: opt.label,
                      active: model.params.convertFormat === opt.id,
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
              h.text
                .style({ ...typography.tileLabel })
                .children("Page Range"),
              h.text
                .style({
                  ...typography.monoMeta,
                  color: colors.accent.primary,
                  fontWeight: "700",
                })
                .children(
                  model.pdfPageCount !== null
                    ? `TOTAL: ${model.pdfPageCount} PAGES`
                    : "TOTAL: -- PAGES",
                ),
            ),
          h.input
            .value(model.params.splitPageRange)
            .placeholder("e.g. 1-3, 5, 8")
            .prop("placeholderTextColor", colors.ink.secondary)
            .prop("autoCapitalize", "none")
            .prop("autoCorrect", false)
            .style({
              ...typography.monoMeta,
              fontSize: 14,
              color: colors.ink.primary,
              backgroundColor: colors.bg.elevated,
              borderWidth: layout.borderWidth,
              borderColor: colors.border.hard,
              borderRadius: layout.radiusSm,
              minHeight: layout.minTouchTarget,
              paddingHorizontal: 12,
            })
            .on("input", ({ value }) =>
              WorkspaceMessage.UpdatedSplitPageRange({ range: value }),
            ),
          h.text
            .style({ ...typography.monoMeta })
            .children("Separate single pages or ranges with commas."),
        );

    case "pdf-rotate":
      return h.view
        .style({ gap: 10 })
        .children(
          h.text
            .style({ ...typography.tileLabel })
            .children("Rotation Angle"),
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
                brutalistPill(h, {
                  label: opt.label,
                  active: model.params.rotateAngle === opt.angle,
                  onPress: WorkspaceMessage.SelectedRotateAngle({
                    angle: opt.angle,
                  }),
                }),
              ),
            ),
        );

    case "pdf-to-images":
      return h.view
        .style({ gap: 10 })
        .children(
          h.text
            .style({ ...typography.tileLabel })
            .children("Output Image Format"),
          h.view
            .style({ flexDirection: "row", gap: 8 })
            .children(
              ...(
                [
                  { id: "jpeg", label: "JPG" },
                  { id: "png", label: "PNG" },
                ] as const
              ).map((opt) =>
                h.view
                  .style({ flex: 1 })
                  .children(
                    brutalistPill(h, {
                      label: opt.label,
                      active: model.params.pdfToImagesFormat === opt.id,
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
          h.text
            .style({ ...typography.tileLabel })
            .children("Paper Size"),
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
                      active: model.params.pdfPageSize === opt.id,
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
        .style({ gap: 10 })
        .children(
          h.text
            .style({ ...typography.tileLabel })
            .children("Aspect Ratio Crop"),
          h.view
            .style({ flexDirection: "row", flexWrap: "wrap", gap: 8 })
            .children(
              ...(
                [
                  { id: "free", label: "FREE" },
                  { id: "1:1", label: "1:1" },
                  { id: "4:3", label: "4:3" },
                  { id: "16:9", label: "16:9" },
                ] as const
              ).map((opt) =>
                brutalistPill(h, {
                  label: opt.label,
                  active: model.params.cropAspect === opt.id,
                  onPress: WorkspaceMessage.SelectedCropAspect({
                    aspect: opt.id,
                  }),
                }),
              ),
            ),
          h.text
            .style({ ...typography.tileLabel, marginTop: 4 })
            .children("Max Width (px, optional)"),
          h.input
            .value(model.params.resizeWidth)
            .placeholder("e.g. 1280")
            .prop("placeholderTextColor", colors.ink.secondary)
            .prop("keyboardType", "number-pad")
            .style({
              ...typography.monoMeta,
              fontSize: 14,
              color: colors.ink.primary,
              backgroundColor: colors.bg.elevated,
              borderWidth: layout.borderWidth,
              borderColor: colors.border.hard,
              borderRadius: layout.radiusSm,
              minHeight: layout.minTouchTarget,
              paddingHorizontal: 12,
            })
            .on("input", ({ value }) =>
              WorkspaceMessage.UpdatedResizeWidth({ width: value }),
            ),
        );

    case "pdf-merge":
      return h.view
        .style({ gap: 6 })
        .children(
          h.text
            .style({ ...typography.tileLabel })
            .children("Merge Order"),
          h.text
            .style({ ...typography.monoMeta })
            .children(
              "Use the up/down arrows in the file queue above to set document order before merging.",
            ),
        );

    case "markup-to-pdf":
      return h.view
        .style({ gap: 6 })
        .children(
          h.text
            .style({ ...typography.tileLabel })
            .children("Offline Print Renderer"),
          h.text
            .style({ ...typography.monoMeta })
            .children(
              "Markdown or HTML will be compiled into a clean printable PDF locally on device.",
            ),
        );

    case null:
      return null;
  }
}

function renderCompletedView(h: WorkspaceH, model: WorkspaceModelType) {
  const delta = formatSizeDeltaPercent(
    model.totalInputBytes,
    model.totalOutputBytes,
  );
  const primaryOutput = model.outputs[0];
  const isSharing = h.isRunning(ShareOutputCommand);
  const isSaving = h.isRunning(SaveOutputCommand);

  return h.view
    .style({ gap: 16 })
    .children(
      // Result box
      h.view
        .style({
          backgroundColor: colors.bg.surface,
          borderWidth: layout.thickBorderWidth,
          borderColor: colors.border.hard,
          borderRadius: layout.radiusMd,
          padding: 16,
          gap: 10,
          ...hardShadow,
        })
        .children(
          h.view
            .style({
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "space-between",
            })
            .children(
              h.view
                .style({ flexDirection: "row", alignItems: "center", gap: 8 })
                .children(
                  ukitIcon(h, {
                    name: "Check",
                    size: 18,
                    color: colors.status.success,
                  }),
                  h.text
                    .style({
                      ...typography.screenTitle,
                      fontSize: 15,
                    })
                    .children("CONVERSION COMPLETE"),
                ),
              h.view
                .style({
                  paddingHorizontal: 8,
                  paddingVertical: 4,
                  borderRadius: layout.radiusSm,
                  borderWidth: 1.5,
                  borderColor: delta.isReduced
                    ? colors.status.success
                    : colors.border.muted,
                  backgroundColor: colors.bg.elevated,
                })
                .children(
                  h.text
                    .style({
                      ...typography.monoMeta,
                      fontWeight: "700",
                      color: delta.isReduced
                        ? colors.status.success
                        : colors.ink.primary,
                    })
                    .children(`[${delta.label}]`),
                ),
            ),
          h.text
            .style({
              ...typography.monoMeta,
              fontSize: 18,
              fontWeight: "700",
              color: colors.ink.primary,
            })
            .children(
              `${formatBytes(model.totalInputBytes)} → ${formatBytes(model.totalOutputBytes)}`,
            ),
          primaryOutput !== undefined
            ? h.text
                .style({
                  ...typography.bodyFileName,
                  color: colors.ink.secondary,
                })
                .prop("numberOfLines", 1)
                .prop("ellipsizeMode", "middle")
                .children(
                  model.outputs.length > 1
                    ? `${model.outputs.length} files generated (${primaryOutput.name})`
                    : primaryOutput.name,
                )
            : null,
        ),

      // Multi-output list if > 1
      model.outputs.length > 1
        ? h.view
            .style({ gap: 8 })
            .children(
              ...model.outputs.map((out) =>
                h.view
                  .key(out.id)
                  .style({
                    backgroundColor: colors.bg.surface,
                    borderWidth: layout.borderWidth,
                    borderColor: colors.border.muted,
                    borderRadius: layout.radiusMd,
                    paddingHorizontal: 12,
                    paddingVertical: 8,
                    flexDirection: "row",
                    alignItems: "center",
                    gap: 8,
                  })
                  .children(
                    h.view
                      .style({ flex: 1, gap: 2 })
                      .children(
                        h.text
                          .style({ ...typography.bodyFileName })
                          .prop("numberOfLines", 1)
                          .prop("ellipsizeMode", "middle")
                          .children(out.name),
                        h.text
                          .style({ ...typography.monoMeta })
                          .children(formatBytes(out.size)),
                      ),
                    h.view
                      .style({
                        width: layout.minTouchTarget,
                        height: layout.minTouchTarget,
                        alignItems: "center",
                        justifyContent: "center",
                      })
                      .prop("role", "button")
                      .prop("accessibilityLabel", `Share ${out.name}`)
                      .on(
                        "press",
                        WorkspaceMessage.ClickedShareOutput({
                          uri: out.uri,
                          mimeType: out.mimeType,
                        }),
                      )
                      .children(
                        ukitIcon(h, {
                          name: "Share2",
                          size: 17,
                          color: colors.accent.primary,
                        }),
                      ),
                    h.view
                      .style({
                        width: layout.minTouchTarget,
                        height: layout.minTouchTarget,
                        alignItems: "center",
                        justifyContent: "center",
                      })
                      .prop("role", "button")
                      .prop("accessibilityLabel", `Save ${out.name}`)
                      .on(
                        "press",
                        WorkspaceMessage.ClickedSaveOutput({
                          id: out.id,
                          uri: out.uri,
                          name: out.name,
                        }),
                      )
                      .children(
                        ukitIcon(h, {
                          name: "Download",
                          size: 17,
                          color:
                            out.savedUri !== null
                              ? colors.status.success
                              : colors.ink.primary,
                        }),
                      ),
                  ),
              ),
            )
        : null,

      // Primary Share + Secondary Save + Reset
      primaryOutput !== undefined
        ? h.view
            .style({ gap: 10 })
            .children(
              brutalistButton(h, {
                label: isSharing ? "OPENING SHARE SHEET..." : "SHARE",
                variant: "primary",
                icon: "Share2",
                fullWidth: true,
                disabled: isSharing,
                onPress: WorkspaceMessage.ClickedShareOutput({
                  uri: primaryOutput.uri,
                  mimeType: primaryOutput.mimeType,
                }),
              }),
              brutalistButton(h, {
                label:
                  primaryOutput.savedUri !== null
                    ? "SAVED TO DEVICE"
                    : isSaving
                      ? "SAVING..."
                      : "SAVE TO DEVICE",
                variant: "secondary",
                icon: "Download",
                fullWidth: true,
                disabled: isSaving,
                onPress: WorkspaceMessage.ClickedSaveOutput({
                  id: primaryOutput.id,
                  uri: primaryOutput.uri,
                  name: primaryOutput.name,
                }),
              }),
              brutalistButton(h, {
                label: "PROCESS ANOTHER FILE",
                variant: "ghost",
                fullWidth: true,
                onPress: WorkspaceMessage.ClickedReset(),
              }),
            )
        : brutalistButton(h, {
            label: "PROCESS ANOTHER FILE",
            variant: "ghost",
            fullWidth: true,
            onPress: WorkspaceMessage.ClickedReset(),
          }),
    );
}

export const WorkspaceComponent = WorkspaceDef.make({
  init: initWorkspace,
  update: updateWorkspace,
  view: (h, model) => {
    const isProcessing = h.isRunning(ProcessFilesCommand);
    const isPicking =
      h.isRunning(PickDocumentsCommand) || h.isRunning(PickImagesCommand);
    const primaryCategory = model.files[0]?.category;
    const canAddMore =
      primaryCategory === "pdf" || primaryCategory === "image";

    const headerTitle =
      model.lockedToolMode && model.selectedAction !== null
        ? ACTION_LABELS[model.selectedAction].toUpperCase()
        : "ACTIVE WORKSPACE";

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
                paddingVertical: 12,
                borderBottomWidth: layout.thickBorderWidth,
                borderBottomColor: colors.border.hard,
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "space-between",
              })
              .children(
                h.text
                  .style({ ...typography.screenTitle })
                  .children(headerTitle),
                h.view
                  .style({
                    width: layout.minTouchTarget,
                    height: layout.minTouchTarget,
                    borderRadius: layout.radiusSm,
                    borderWidth: layout.borderWidth,
                    borderColor: colors.border.hard,
                    backgroundColor: colors.bg.surface,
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
                      color: colors.ink.primary,
                    }),
                  ),
              ),

            // Error / Notice Banner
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
                      .prop("accessibilityLabel", "Dismiss error")
                      .on("press", WorkspaceMessage.DismissedError())
                      .children(
                        ukitIcon(h, {
                          name: "X",
                          size: 15,
                          color: colors.status.danger,
                        }),
                      ),
                  )
              : null,

            model.statusNotice !== null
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
                    gap: 8,
                  })
                  .children(
                    ukitIcon(h, {
                      name: "Check",
                      size: 16,
                      color: colors.status.success,
                    }),
                    h.text
                      .style({
                        flex: 1,
                        fontSize: 13,
                        color: colors.status.success,
                      })
                      .children(model.statusNotice),
                  )
              : null,

            // Scrollable Body
            h.scroll
              .style({ flex: 1 })
              .contentContainerStyle({
                paddingHorizontal: layout.screenPaddingH,
                paddingTop: 16,
                paddingBottom:
                  model.status === "configuring" && !isProcessing ? 104 : 28,
                gap: 18,
              })
              .children(
                // Processing View (driven by h.isRunning(ProcessFilesCommand))
                isProcessing
                  ? h.view
                      .style({
                        backgroundColor: colors.bg.surface,
                        borderWidth: layout.thickBorderWidth,
                        borderColor: colors.border.hard,
                        borderRadius: layout.radiusMd,
                        padding: 20,
                        gap: 16,
                        ...hardShadow,
                      })
                      .children(
                        h.text
                          .style({ ...typography.screenTitle, fontSize: 16 })
                          .children("PROCESSING ON DEVICE"),
                        brutalistProgressBar(h, {
                          progress: 65,
                          label: model.activeFileName,
                        }),
                        h.text
                          .style({ ...typography.monoMeta })
                          .children(
                            "All conversions execute locally with zero network requests.",
                          ),
                        brutalistButton(h, {
                          label: "[ CANCEL ]",
                          variant: "ghost",
                          fullWidth: true,
                          onPress: WorkspaceMessage.ClickedCancelProcessing(),
                        }),
                      )
                  : model.status === "idle"
                    ? h.view
                        .style({ gap: 14 })
                        .children(
                          h.view
                            .style({
                              backgroundColor: colors.bg.surface,
                              borderWidth: layout.thickBorderWidth,
                              borderStyle: "dashed",
                              borderColor: colors.accent.primary,
                              borderRadius: layout.radiusMd,
                              padding: 24,
                              alignItems: "center",
                              gap: 10,
                              ...hardShadow,
                            })
                            .children(
                              ukitIcon(h, {
                                name: "FolderUp",
                                size: 32,
                                color: colors.accent.primary,
                              }),
                              h.text
                                .style({ ...typography.screenTitle, fontSize: 16 })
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
                                      ? "LOADING..."
                                      : "[ + DOCUMENTS ]",
                                    variant: "secondary",
                                    icon: "FolderOpen",
                                    fullWidth: true,
                                    disabled: isPicking,
                                    onPress:
                                      WorkspaceMessage.ClickedPickDocuments({
                                        append: false,
                                      }),
                                  }),
                                ),
                              h.view
                                .style({ flex: 1 })
                                .children(
                                  brutalistButton(h, {
                                    label: isPicking
                                      ? "LOADING..."
                                      : "[ + GALLERY ]",
                                    variant: "secondary",
                                    icon: "ImagePlus",
                                    fullWidth: true,
                                    disabled: isPicking,
                                    onPress:
                                      WorkspaceMessage.ClickedPickImages({
                                        append: false,
                                      }),
                                  }),
                                ),
                            ),
                        )
                    : model.status === "configuring"
                      ? h.view
                          .style({ gap: 18 })
                          .children(
                            brutalistFileQueue(h, {
                              items: model.files,
                              onRemove: (id) =>
                                WorkspaceMessage.RemovedFile({ id }),
                              onReorder: (fromIndex, toIndex) =>
                                WorkspaceMessage.ReorderedFiles({
                                  fromIndex,
                                  toIndex,
                                }),
                              canAddMore,
                              onAddMore:
                                primaryCategory === "image"
                                  ? WorkspaceMessage.ClickedPickImages({
                                      append: true,
                                    })
                                  : WorkspaceMessage.ClickedPickDocuments({
                                      append: true,
                                    }),
                            }),

                            // Contextual Action Switcher
                            h.view
                              .style({ gap: 10 })
                              .children(
                                h.text
                                  .style({
                                    ...typography.screenTitle,
                                    fontSize: 13,
                                  })
                                  .children("ACTION"),
                                h.view
                                  .style({
                                    flexDirection: "row",
                                    flexWrap: "wrap",
                                    gap: 8,
                                  })
                                  .children(
                                    ...model.availableActions.map((actionId) =>
                                      brutalistPill(h, {
                                        label: ACTION_LABELS[actionId],
                                        active: model.selectedAction === actionId,
                                        onPress:
                                          WorkspaceMessage.SelectedAction({
                                            action: actionId,
                                          }),
                                      }),
                                    ),
                                  ),
                              ),

                            // Tool-Specific Controls Panel
                            model.selectedAction !== null
                              ? h.view
                                  .style({
                                    backgroundColor: colors.bg.surface,
                                    borderWidth: layout.borderWidth,
                                    borderColor: colors.border.muted,
                                    borderRadius: layout.radiusMd,
                                    padding: 14,
                                  })
                                  .children(renderToolControls(h, model))
                              : null,
                          )
                      : renderCompletedView(h, model),
              ),

            // Sticky Bottom Execution Bar
            model.status === "configuring" && !isProcessing
              ? h.view
                  .style({
                    paddingHorizontal: layout.screenPaddingH,
                    paddingVertical: 12,
                    borderTopWidth: layout.thickBorderWidth,
                    borderTopColor: colors.border.hard,
                    backgroundColor: colors.bg.canvas,
                  })
                  .children(
                    brutalistButton(h, {
                      label: "RUN CONVERSION →",
                      variant: "primary",
                      fullWidth: true,
                      disabled: model.selectedAction === null,
                      onPress: WorkspaceMessage.ClickedProcess(),
                    }),
                  )
              : null,
          ),
      );
  },
});
