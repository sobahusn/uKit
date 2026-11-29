import { Command, UiStruct } from "@effect/ui";
import { Native } from "@effect/ui-native";
import {
  formatPageRange,
  parseSelectedPages,
} from "../../core/EnginesLayer";
import { getCurrentThemeId } from "../../core/SettingsLayer";
import {
  extractExtension,
  getAvailableActions,
  type UkitActionId,
} from "../../utils/mimeDetector";
import {
  InspectExifCommand,
  InspectPdfPagesCommand,
  InspectZipCommand,
  PickDocumentsCommand,
  PickImagesCommand,
  PickWorkspaceSaveDirectoryCommand,
  ProcessFilesCommand,
  ResetWorkspaceSaveDirectoryCommand,
  SaveOutputCommand,
  ShareOutputCommand,
} from "./Workspace.commands";
import {
  DEFAULT_ACTION_PARAMS,
  WorkspaceEvents,
  type WorkspaceFile,
  WorkspaceMessage,
  WorkspaceModel,
  type WorkspaceModelType,
  WorkspacePropsSchema,
  type WorkspacePropsType,
} from "./Workspace.schema";

function computeTotalBytes(files: readonly WorkspaceFile[]): number {
  return files.reduce((sum, file) => sum + file.size, 0);
}

function resolveNextSelection(
  files: readonly WorkspaceFile[],
  previousAction: UkitActionId | null,
): {
  readonly availableActions: readonly UkitActionId[];
  readonly selectedAction: UkitActionId | null;
} {
  const availableActions = getAvailableActions(files);
  const selectedAction =
    previousAction !== null && availableActions.includes(previousAction)
      ? previousAction
      : (availableActions[0] ?? null);
  return { availableActions, selectedAction };
}

function moveItem<T>(
  items: readonly T[],
  fromIndex: number,
  toIndex: number,
): readonly T[] {
  if (
    fromIndex < 0 ||
    toIndex < 0 ||
    fromIndex >= items.length ||
    toIndex >= items.length ||
    fromIndex === toIndex
  ) {
    return items;
  }
  const copy = [...items];
  const [moved] = copy.splice(fromIndex, 1);
  if (moved === undefined) {
    return items;
  }
  copy.splice(toIndex, 0, moved);
  return copy;
}

function stripFileExtension(name: string): string {
  const dot = name.lastIndexOf(".");
  return dot > 0 ? name.slice(0, dot) : name;
}

export function suggestDefaultOutputName(
  action: UkitActionId | null,
  files: readonly WorkspaceFile[],
): string {
  const first = files[0];
  const stem = first ? stripFileExtension(first.name) : "ukit-output";
  const ext = first ? extractExtension(first.name) : "";
  const imgExt = ext === "png" || ext === "webp" ? ext : "jpg";

  switch (action) {
    case "pdf-merge":
      return "ukit-merged.pdf";
    case "pdf-split":
      return `${stem}-split.pdf`;
    case "pdf-rotate":
      return `${stem}-rotated.pdf`;
    case "pdf-watermark":
      return `${stem}-watermarked.pdf`;
    case "pdf-to-images":
      return `${stem}-pages`;
    case "images-to-pdf":
      return "ukit-images.pdf";
    case "image-compress":
      return `${stem}-compressed.${imgExt}`;
    case "image-convert":
      return `${stem}-converted.jpg`;
    case "image-resize-crop":
      return `${stem}-edited.jpg`;
    case "image-strip-exif":
      return `${stem}-no-exif.${imgExt}`;
    case "markup-to-pdf":
      return `${stem}.pdf`;
    case "zip-compress":
      return "ukit-archive.zip";
    case "zip-extract":
      return stem;
    case "qr-generate":
      return "ukit-qr.png";
    case null:
      return "";
  }
}

function makeEmptyWorkspaceModel(themeId = getCurrentThemeId()): WorkspaceModelType {
  return {
    themeId,
    status: "idle",
    files: [],
    availableActions: [],
    selectedAction: null,
    lockedToolMode: false,
    pdfPageCount: null,
    pdfThumbnails: [],
    exifSummary: null,
    zipSummary: null,
    params: DEFAULT_ACTION_PARAMS,
    hasCustomOutputName: false,
    saveDirectoryUri: null,
    saveDirectoryLabel: null,
    activeFileName: "",
    totalInputBytes: 0,
    outputs: [],
    totalOutputBytes: 0,
    errorMessage: null,
    statusNotice: null,
  };
}

export const WorkspaceDef = Native.component({
  name: "Workspace",
  props: WorkspacePropsSchema,
  model: WorkspaceModel,
  message: WorkspaceMessage,
  events: WorkspaceEvents,
});

export const initWorkspace = WorkspaceDef.init(($) => {
  const props: WorkspacePropsType = $.props;
  const initialFiles = props.initialFiles ?? [];
  const themeId = props.themeId ?? getCurrentThemeId();
  const baseEmpty: WorkspaceModelType = {
    ...makeEmptyWorkspaceModel(themeId),
    saveDirectoryUri: props.defaultSaveDirectoryUri ?? null,
    saveDirectoryLabel: props.defaultSaveDirectoryLabel ?? null,
  };

  const baseParams = {
    ...DEFAULT_ACTION_PARAMS,
    ...(props.defaultQuality !== undefined
      ? { compressQuality: props.defaultQuality }
      : {}),
    ...(props.defaultPageSize !== undefined
      ? { pdfPageSize: props.defaultPageSize }
      : {}),
  };

  if (initialFiles.length === 0) {
    if (props.preselectedAction === "qr-generate") {
      return $.set({
        ...baseEmpty,
        status: "configuring",
        availableActions: ["qr-generate"],
        selectedAction: "qr-generate",
        lockedToolMode: true,
        params: {
          ...baseParams,
          outputFileName: suggestDefaultOutputName("qr-generate", []),
        },
      });
    }
    return $.set({
      ...baseEmpty,
      params: baseParams,
    });
  }

  const availableActions = getAvailableActions(initialFiles);
  const preselected = props.preselectedAction ?? null;
  const selectedAction =
    preselected !== null && availableActions.includes(preselected)
      ? preselected
      : (availableActions[0] ?? null);

  const model: WorkspaceModelType = {
    ...baseEmpty,
    status: availableActions.length > 0 ? "configuring" : "idle",
    files: [...initialFiles],
    availableActions: [...availableActions],
    selectedAction,
    lockedToolMode: preselected !== null,
    params: {
      ...baseParams,
      outputFileName: suggestDefaultOutputName(selectedAction, initialFiles),
    },
    totalInputBytes: computeTotalBytes(initialFiles),
    errorMessage:
      availableActions.length === 0
        ? "Unsupported file type selected. Choose PDF, Image, ZIP, or Markdown/HTML files."
        : null,
  };

  const singleFile = initialFiles.length === 1 ? initialFiles[0] : undefined;
  if (singleFile?.category === "pdf") {
    return $.set(model).run(
      InspectPdfPagesCommand.make({ uri: singleFile.uri }),
    );
  }
  if (singleFile?.category === "image" && selectedAction === "image-strip-exif") {
    return $.set(model).run(
      InspectExifCommand.make({
        uri: singleFile.uri,
        fileName: singleFile.name,
      }),
    );
  }
  if (singleFile?.category === "archive" && selectedAction === "zip-extract") {
    return $.set(model).run(InspectZipCommand.make({ uri: singleFile.uri }));
  }

  return $.set(model);
});

export const updateWorkspace = WorkspaceDef.update(($, message) =>
  WorkspaceMessage.match(message, {
    ThemeChanged: ({ themeId }) => $.evolve({ themeId }),

    ClickedPickDocuments: ({ append }) =>
      $.evolve({ errorMessage: null, statusNotice: null }).run(
        PickDocumentsCommand.make({ append }),
      ),

    ClickedPickImages: ({ append }) =>
      $.evolve({ errorMessage: null, statusNotice: null }).run(
        PickImagesCommand.make({ append }),
      ),

    SucceededPickFiles: ({ files, append }) => {
      const merged = append ? [...$.model.files, ...files] : [...files];
      if (merged.length === 0) {
        return $.model;
      }
      const { availableActions, selectedAction } = resolveNextSelection(
        merged,
        $.model.selectedAction,
      );
      if (availableActions.length === 0) {
        return $.evolve({
          errorMessage:
            "Unsupported file type selected. Choose PDF, Image, ZIP, or Markdown/HTML files.",
          statusNotice: null,
        });
      }

      const nextStep = $.evolve({
        status: "configuring",
        files: merged,
        availableActions: [...availableActions],
        selectedAction,
        pdfPageCount:
          merged.length === 1 && merged[0]?.category === "pdf"
            ? $.model.pdfPageCount
            : null,
        pdfThumbnails:
          merged.length === 1 && merged[0]?.category === "pdf"
            ? [...$.model.pdfThumbnails]
            : [],
        exifSummary: null,
        zipSummary: null,
        params: $.model.hasCustomOutputName
          ? $.model.params
          : {
              ...$.model.params,
              outputFileName: suggestDefaultOutputName(selectedAction, merged),
            },
        totalInputBytes: computeTotalBytes(merged),
        outputs: [],
        totalOutputBytes: 0,
        errorMessage: null,
        statusNotice: null,
      });

      const singleFile = merged.length === 1 ? merged[0] : undefined;
      if (singleFile?.category === "pdf") {
        return nextStep.run(
          InspectPdfPagesCommand.make({ uri: singleFile.uri }),
        );
      }
      if (
        singleFile?.category === "image" &&
        selectedAction === "image-strip-exif"
      ) {
        return nextStep.run(
          InspectExifCommand.make({
            uri: singleFile.uri,
            fileName: singleFile.name,
          }),
        );
      }
      if (singleFile?.category === "archive" && selectedAction === "zip-extract") {
        return nextStep.run(InspectZipCommand.make({ uri: singleFile.uri }));
      }
      return nextStep;
    },

    CanceledPickFiles: () => $.model,

    FailedPickFiles: ({ reason }) =>
      $.evolve({ errorMessage: reason }),

    LoadedPdfPageCount: ({ pageCount }) =>
      $.evolve({
        pdfPageCount: pageCount,
        pdfThumbnails:
          $.model.pdfThumbnails.length > 0
            ? [...$.model.pdfThumbnails]
            : pageCount !== null && pageCount > 0
              ? Array.from({ length: pageCount }, (_, index) => ({
                  pageNumber: index + 1,
                  uri: null,
                  width: 120,
                  height: 160,
                }))
              : [],
      }),

    LoadedPdfPreview: ({ pageCount, thumbnails }) =>
      $.evolve({
        pdfPageCount: pageCount,
        pdfThumbnails: [...thumbnails],
      }),

    ToggledPreviewPage: ({ pageNumber }) => {
      const current = parseSelectedPages(
        $.model.params.splitPageRange,
        $.model.pdfPageCount,
      );
      const exists = current.includes(pageNumber);
      const nextPages = exists
        ? current.filter((p) => p !== pageNumber)
        : [...current, pageNumber];
      return $.evolve({
        params: UiStruct.evolve({
          splitPageRange: formatPageRange(nextPages),
        }),
        errorMessage: null,
      });
    },

    ClickedSelectAllPages: () => {
      const total = $.model.pdfPageCount ?? $.model.pdfThumbnails.length;
      if (total <= 0) {
        return $.model;
      }
      return $.evolve({
        params: UiStruct.evolve({
          splitPageRange: total === 1 ? "1" : `1-${total}`,
        }),
        errorMessage: null,
      });
    },

    ClickedClearPageSelection: () =>
      $.evolve({
        params: UiStruct.evolve({
          splitPageRange: "",
        }),
      }),

    LoadedExifSummary: ({ summary }) =>
      $.evolve({ exifSummary: summary }),

    LoadedZipSummary: ({ summary }) =>
      $.evolve({ zipSummary: summary }),

    RemovedFile: ({ id }) => {
      const remaining = $.model.files.filter((file) => file.id !== id);
      if (remaining.length === 0) {
        return $.set({
          ...makeEmptyWorkspaceModel($.model.themeId),
          params: $.model.params,
        });
      }
      const { availableActions, selectedAction } = resolveNextSelection(
        remaining,
        $.model.selectedAction,
      );
      const step = $.evolve({
        status: "configuring",
        files: remaining,
        availableActions: [...availableActions],
        selectedAction,
        pdfPageCount:
          remaining.length === 1 && remaining[0]?.category === "pdf"
            ? $.model.pdfPageCount
            : null,
        pdfThumbnails:
          remaining.length === 1 && remaining[0]?.category === "pdf"
            ? [...$.model.pdfThumbnails]
            : [],
        exifSummary: null,
        zipSummary: null,
        totalInputBytes: computeTotalBytes(remaining),
        errorMessage: null,
      });

      const singleFile = remaining.length === 1 ? remaining[0] : undefined;
      if (singleFile?.category === "pdf") {
        return step.run(
          InspectPdfPagesCommand.make({ uri: singleFile.uri }),
        );
      }
      if (
        singleFile?.category === "image" &&
        selectedAction === "image-strip-exif"
      ) {
        return step.run(
          InspectExifCommand.make({
            uri: singleFile.uri,
            fileName: singleFile.name,
          }),
        );
      }
      if (singleFile?.category === "archive" && selectedAction === "zip-extract") {
        return step.run(InspectZipCommand.make({ uri: singleFile.uri }));
      }
      return step;
    },

    ReorderedFiles: ({ fromIndex, toIndex }) => {
      const reordered = moveItem($.model.files, fromIndex, toIndex);
      return $.evolve({ files: [...reordered] });
    },

    SelectedAction: ({ action }) => {
      const step = $.evolve({
        selectedAction: action,
        params: $.model.hasCustomOutputName
          ? $.model.params
          : {
              ...$.model.params,
              outputFileName: suggestDefaultOutputName(action, $.model.files),
            },
        errorMessage: null,
      });
      const singleFile = $.model.files.length === 1 ? $.model.files[0] : undefined;
      if (action === "image-strip-exif" && singleFile?.category === "image") {
        return step.run(
          InspectExifCommand.make({
            uri: singleFile.uri,
            fileName: singleFile.name,
          }),
        );
      }
      if (action === "zip-extract" && singleFile?.category === "archive") {
        return step.run(InspectZipCommand.make({ uri: singleFile.uri }));
      }
      return step;
    },

    UpdatedCompressQuality: ({ quality }) =>
      $.evolve({
        params: UiStruct.evolve({
          compressQuality: Math.min(95, Math.max(10, Math.round(quality))),
        }),
      }),

    SelectedConvertFormat: ({ format }) =>
      $.evolve({
        params: UiStruct.evolve({ convertFormat: format }),
      }),

    UpdatedSplitPageRange: ({ range }) =>
      $.evolve({
        params: UiStruct.evolve({ splitPageRange: range }),
      }),

    SelectedRotateAngle: ({ angle }) =>
      $.evolve({
        params: UiStruct.evolve({ rotateAngle: angle }),
      }),

    SelectedPdfPageSize: ({ pageSize }) =>
      $.evolve({
        params: UiStruct.evolve({ pdfPageSize: pageSize }),
      }),

    SelectedPdfToImagesFormat: ({ format }) =>
      $.evolve({
        params: UiStruct.evolve({ pdfToImagesFormat: format }),
      }),

    SelectedCropAspect: ({ aspect }) =>
      $.evolve({
        params: UiStruct.evolve({ cropAspect: aspect }),
      }),

    UpdatedResizeWidth: ({ width }) =>
      $.evolve({
        params: UiStruct.evolve({ resizeWidth: width }),
      }),

    UpdatedWatermarkText: ({ text }) =>
      $.evolve({
        params: UiStruct.evolve({ watermarkText: text }),
      }),

    UpdatedWatermarkOpacity: ({ opacity }) =>
      $.evolve({
        params: UiStruct.evolve({
          watermarkOpacity: Math.min(80, Math.max(10, Math.round(opacity))),
        }),
      }),

    SelectedWatermarkPosition: ({ position }) =>
      $.evolve({
        params: UiStruct.evolve({ watermarkPosition: position }),
      }),

    UpdatedZipOutputName: ({ name }) =>
      $.evolve({
        params: UiStruct.evolve({ zipOutputName: name }),
      }),

    UpdatedQrContent: ({ content }) =>
      $.evolve({
        params: UiStruct.evolve({ qrContent: content }),
      }),

    SelectedQrFormat: ({ format }) =>
      $.evolve({
        params: UiStruct.evolve({ qrFormat: format }),
      }),

    UpdatedOutputFileName: ({ name }) =>
      $.evolve({
        hasCustomOutputName: name.trim().length > 0,
        params: UiStruct.evolve({ outputFileName: name }),
      }),

    ClickedPickSaveDirectory: () =>
      $.evolve({ errorMessage: null, statusNotice: null }).run(
        PickWorkspaceSaveDirectoryCommand.make(),
      ),

    ClickedResetSaveDirectory: () =>
      $.evolve({ errorMessage: null, statusNotice: null }).run(
        ResetWorkspaceSaveDirectoryCommand.make(),
      ),

    SucceededUpdateSaveDirectory: ({ uri, label }) =>
      $.evolve({
        saveDirectoryUri: uri,
        saveDirectoryLabel: label,
        statusNotice:
          label !== null
            ? `Save folder set to ${label}.`
            : "Save folder reset to Default Downloads.",
      }),

    FailedPickSaveDirectory: ({ reason }) =>
      $.evolve({ errorMessage: reason }),

    ClickedProcess: () => {
      const action = $.model.selectedAction;
      if (action === null) {
        return $.evolve({
          errorMessage: "Select an action first.",
        });
      }
      if (action !== "qr-generate" && $.model.files.length === 0) {
        return $.evolve({
          errorMessage: "Select at least one file first.",
        });
      }
      if (action === "qr-generate" && $.model.params.qrContent.trim().length === 0) {
        return $.evolve({
          errorMessage: "Enter text or a URL to generate a QR code.",
        });
      }

      const activeFileName =
        action === "qr-generate"
          ? `qr-code.${$.model.params.qrFormat}`
          : $.model.files.length > 1
            ? `${$.model.files[0]?.name ?? "File"} (+${$.model.files.length - 1})`
            : ($.model.files[0]?.name ?? "File");

      return $.evolve({
        activeFileName,
        errorMessage: null,
        statusNotice: null,
      }).run(
        ProcessFilesCommand.make({
          action,
          files: $.model.files,
          params: $.model.params,
        }),
      );
    },

    ClickedCancelProcessing: () =>
      $.evolve({
        activeFileName: "",
      }).run(Command.interrupt(ProcessFilesCommand)),

    SucceededProcess: ({ outputs, totalOutputBytes }) =>
      $.evolve({
        status: "completed",
        outputs: [...outputs],
        totalOutputBytes,
        errorMessage: null,
      }),

    FailedProcess: ({ reason }) =>
      $.evolve({
        status: "configuring",
        errorMessage: reason,
      }),

    ClickedShareOutput: ({ uri, mimeType }) =>
      $.evolve({ errorMessage: null }).run(
        ShareOutputCommand.make({ uri, mimeType }),
      ),

    SucceededShareOutput: () => $.model,

    FailedShareOutput: ({ reason }) =>
      $.evolve({ errorMessage: reason }),

    ClickedSaveOutput: ({ id, uri, name, mimeType, targetDirUri }) =>
      $.evolve({ errorMessage: null, statusNotice: null }).run(
        SaveOutputCommand.make({
          id,
          uri,
          name,
          ...(mimeType !== undefined ? { mimeType } : {}),
          targetDirUri:
            targetDirUri !== undefined ? targetDirUri : $.model.saveDirectoryUri,
        }),
      ),

    SucceededSaveOutput: ({ id, savedUri }) =>
      $.evolve({
        outputs: $.model.outputs.map((out) =>
          out.id === id ? { ...out, savedUri } : out,
        ),
        statusNotice:
          $.model.saveDirectoryLabel !== null
            ? `Saved to ${$.model.saveDirectoryLabel}.`
            : "Saved to Default Downloads.",
      }),

    FailedSaveOutput: ({ reason }) =>
      $.evolve({ errorMessage: reason }),

    ClickedReset: () =>
      $.set({
        ...makeEmptyWorkspaceModel($.model.themeId),
        saveDirectoryUri: $.model.saveDirectoryUri,
        saveDirectoryLabel: $.model.saveDirectoryLabel,
        params: {
          ...$.model.params,
          outputFileName: "",
        },
      }),

    ClickedClose: () => $.emit(WorkspaceEvents.Closed()),

    DismissedError: () =>
      $.evolve({ errorMessage: null, statusNotice: null }),
  }),
);
