import { Command, UiStruct } from "effect/ui";
import { Native } from "@effect/ui-native";
import {
  computeAspectCropRect,
  formatPageRange,
  parseSelectedPages,
} from "../../core/EnginesLayer";
import { stripOutputExtensionInput } from "../../core/FileSystemLayer";
import {
  type FilenamePrefixPattern,
  formatBaseFilenameWithPattern,
  getCurrentThemeId,
} from "../../core/SettingsLayer";
import {
  getAvailableActions,
  type UkitActionId,
} from "../../utils/mimeDetector";
import { splitFileNameAndExtension } from "../../utils/pathSanitizer";
import {
  InspectExifCommand,
  InspectPdfPagesCommand,
  InspectZipCommand,
  PickDocumentsCommand,
  PickImagesCommand,
  PickPdfStampImageCommand,
  PickWorkspaceSaveDirectoryCommand,
  ProcessFilesCommand,
  ResetWorkspaceSaveDirectoryCommand,
  SaveOutputCommand,
  ShareOutputCommand,
  VerifyProofSealCommand,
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

function makeInspectPdfCommand(files: readonly WorkspaceFile[]) {
  if (files.length === 0 || !files.every((file) => file.category === "pdf")) {
    return null;
  }
  const first = files[0];
  if (!first) {
    return null;
  }
  if (files.length === 1) {
    return InspectPdfPagesCommand.make({ uri: first.uri });
  }
  return InspectPdfPagesCommand.make({
    uri: first.uri,
    sources: files.map((file) => ({ uri: file.uri, name: file.name })),
  });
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

export function suggestDefaultOutputName(
  action: UkitActionId | null,
  files: readonly WorkspaceFile[],
  pattern: FilenamePrefixPattern = "original",
): string {
  const first = files[0];
  const stem = first ? splitFileNameAndExtension(first.name).stem : "ukit-output";

  let base = "";
  switch (action) {
    case "pdf-merge":
      base = "ukit-merged";
      break;
    case "pdf-split":
      base = `${stem}-split`;
      break;
    case "organize-pdf":
      base = `${stem}-organized`;
      break;
    case "compress-pdf":
      base = `${stem}-compressed`;
      break;
    case "protect-pdf":
      base = `${stem}-protected`;
      break;
    case "edit-pdf":
      base = `${stem}-annotated`;
      break;
    case "ghost-redact":
      base = `${stem}-redacted`;
      break;
    case "proof-seal":
      base = `${stem}-sealed`;
      break;
    case "pdf-rotate":
      base = `${stem}-rotated`;
      break;
    case "pdf-watermark":
      base = `${stem}-watermarked`;
      break;
    case "pdf-to-images":
      base = `${stem}-pages`;
      break;
    case "images-to-pdf":
      base = "ukit-images";
      break;
    case "image-compress":
      base = `${stem}-compressed`;
      break;
    case "image-convert":
      base = `${stem}-converted`;
      break;
    case "image-resize-crop":
      base = `${stem}-edited`;
      break;
    case "image-strip-exif":
      base = `${stem}-no-exif`;
      break;
    case "markup-to-pdf":
      base = stem;
      break;
    case "zip-compress":
      base = "ukit-archive";
      break;
    case "zip-extract":
      base = stem;
      break;
    case "qr-generate":
      base = "ukit-qr";
      break;
    case null:
      return "";
  }
  return formatBaseFilenameWithPattern(base, pattern);
}

function makeEmptyWorkspaceModel(themeId = getCurrentThemeId()): WorkspaceModelType {
  return {
    themeId,
    status: "idle",
    files: [],
    availableActions: [],
    selectedAction: null,
    lockedToolMode: false,
    defaultMaxImageResolution: "original",
    defaultFilenamePattern: "original",
    pdfPageCount: null,
    pdfThumbnails: [],
    organizePages: [],
    inspectedPdfPage: null,
    inspectedImageIndex: null,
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
    savingOutputId: null,
    saveErrorId: null,
    saveProgress: 0,
    processProgress: 0,
    isProcessing: false,
    isBackgroundMinimized: false,
    errorMessage: null,
    statusNotice: null,
    statusRevision: 0,
    isDrawerFullscreen: false,
    isOrganizeFullscreen: false,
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
    defaultMaxImageResolution: props.defaultMaxImageResolution ?? "original",
    defaultFilenamePattern: props.defaultFilenamePattern ?? "original",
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
          outputFileName: suggestDefaultOutputName(
            "qr-generate",
            [],
            baseEmpty.defaultFilenamePattern,
          ),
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
      outputFileName: suggestDefaultOutputName(
        selectedAction,
        initialFiles,
        baseEmpty.defaultFilenamePattern,
      ),
    },
    totalInputBytes: computeTotalBytes(initialFiles),
    errorMessage:
      availableActions.length === 0
        ? "Unsupported file type selected. Choose PDF, Image, ZIP, or Markdown/HTML files."
        : null,
  };

  const inspectPdfCmd = makeInspectPdfCommand(initialFiles);
  if (inspectPdfCmd !== null) {
    return $.set(model).run(inspectPdfCmd);
  }
  const singleFile = initialFiles.length === 1 ? initialFiles[0] : undefined;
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

      const allPdf = merged.every((file) => file.category === "pdf");
      const nextStep = $.evolve({
        status: "configuring",
        files: merged,
        availableActions: [...availableActions],
        selectedAction,
        pdfPageCount: allPdf ? $.model.pdfPageCount : null,
        pdfThumbnails: allPdf ? [...$.model.pdfThumbnails] : [],
        organizePages: allPdf ? [...$.model.organizePages] : [],
        inspectedPdfPage: null,
        inspectedImageIndex: null,
        exifSummary: null,
        zipSummary: null,
        params: $.model.hasCustomOutputName
          ? {
              ...$.model.params,
              customCropRect: null,
              cropSourceWidth: null,
              cropSourceHeight: null,
            }
          : {
              ...$.model.params,
              customCropRect: null,
              cropSourceWidth: null,
              cropSourceHeight: null,
              outputFileName: suggestDefaultOutputName(
                selectedAction,
                merged,
                $.model.defaultFilenamePattern,
              ),
            },
        totalInputBytes: computeTotalBytes(merged),
        outputs: [],
        totalOutputBytes: 0,
        errorMessage: null,
        statusNotice: null,
      });

      const inspectPdfCmd = makeInspectPdfCommand(merged);
      if (inspectPdfCmd !== null) {
        return nextStep.run(inspectPdfCmd);
      }
      const singleFile = merged.length === 1 ? merged[0] : undefined;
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

    LoadedPdfPreview: ({ pageCount, thumbnails }) => {
      const organizePages = thumbnails.map((thumb) => ({
        pageIndex: thumb.pageNumber - 1,
        pageNumber: thumb.pageNumber,
        uri: thumb.uri,
        width: thumb.width,
        height: thumb.height,
        ...(thumb.loading !== undefined ? { loading: thumb.loading } : {}),
        kept: true,
      }));
      return $.evolve({
        pdfPageCount: pageCount,
        pdfThumbnails: [...thumbnails],
        organizePages,
        inspectedPdfPage:
          $.model.inspectedPdfPage !== null &&
          pageCount !== null &&
          $.model.inspectedPdfPage <= pageCount
            ? $.model.inspectedPdfPage
            : null,
      });
    },

    UpdatedPdfThumbnailsBatch: ({ updates }) => {
      if (updates.length === 0) {
        return $.model;
      }
      const updateMap = new Map(updates.map((u) => [u.pageNumber, u]));
      const nextThumbnails = $.model.pdfThumbnails.map((thumb) => {
        const hit = updateMap.get(thumb.pageNumber);
        if (!hit) return thumb;
        return {
          ...thumb,
          uri: hit.uri,
          width: hit.width,
          height: hit.height,
          loading: false,
          renderError: hit.error ?? null,
        };
      });
      const nextOrganizePages = $.model.organizePages.map((page) => {
        const hit = updateMap.get(page.pageNumber);
        if (!hit) return page;
        return {
          ...page,
          uri: hit.uri,
          width: hit.width,
          height: hit.height,
          loading: false,
          renderError: hit.error ?? null,
        };
      });
      return $.evolve({
        pdfThumbnails: nextThumbnails,
        organizePages: nextOrganizePages,
      });
    },

    InspectedPdfPage: ({ pageNumber }) =>
      $.evolve({
        inspectedPdfPage:
          pageNumber === null || $.model.inspectedPdfPage === pageNumber
            ? null
            : pageNumber,
        inspectedImageIndex: null,
      }),

    InspectedImage: ({ index }) =>
      $.evolve({
        inspectedImageIndex:
          index === null || $.model.inspectedImageIndex === index ? null : index,
        inspectedPdfPage: null,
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

    ReorderedOrganizePages: ({ fromIndex, toIndex }) => {
      if (
        fromIndex === toIndex ||
        fromIndex < 0 ||
        toIndex < 0 ||
        fromIndex >= $.model.organizePages.length ||
        toIndex >= $.model.organizePages.length
      ) {
        return $.model;
      }
      const next = [...$.model.organizePages];
      const [moved] = next.splice(fromIndex, 1);
      if (!moved) {
        return $.model;
      }
      next.splice(toIndex, 0, moved);
      return $.evolve({
        organizePages: next,
        errorMessage: null,
      });
    },

    ToggledOrganizePage: ({ pageIndex }) =>
      $.evolve({
        organizePages: $.model.organizePages.map((item) =>
          item.pageIndex === pageIndex ? { ...item, kept: !item.kept } : item,
        ),
        errorMessage: null,
      }),

    ClickedOrganizeSelectAll: () =>
      $.evolve({
        organizePages: $.model.organizePages.map((item) => ({
          ...item,
          kept: true,
        })),
        errorMessage: null,
      }),

    ClickedOrganizeResetOrder: () =>
      $.evolve({
        organizePages: $.model.pdfThumbnails.map((thumb) => ({
          pageIndex: thumb.pageNumber - 1,
          pageNumber: thumb.pageNumber,
          uri: thumb.uri,
          width: thumb.width,
          height: thumb.height,
          kept: true,
        })),
        errorMessage: null,
      }),

    ClickedOrganizeDeleteSelected: () => {
      const keptPages = $.model.organizePages.filter((item) => item.kept);
      if (keptPages.length === $.model.organizePages.length) {
        return $.evolve({
          statusNotice: "Tap the check icon on pages to mark them for removal",
          statusRevision: $.model.statusRevision + 1,
        });
      }
      if (keptPages.length === 0) {
        return $.evolve({
          errorMessage: "Keep at least one page in the PDF.",
        });
      }
      return $.evolve({
        organizePages: keptPages,
        errorMessage: null,
      });
    },

    ToggledOrganizeFullscreen: () => {
      const next = !$.model.isOrganizeFullscreen;
      return $.evolve({
        isOrganizeFullscreen: next,
        isDrawerFullscreen: next ? true : $.model.isDrawerFullscreen,
      });
    },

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
      const allPdf = remaining.every((file) => file.category === "pdf");
      const step = $.evolve({
        status: "configuring",
        files: remaining,
        availableActions: [...availableActions],
        selectedAction,
        pdfPageCount: allPdf ? $.model.pdfPageCount : null,
        pdfThumbnails: allPdf ? [...$.model.pdfThumbnails] : [],
        organizePages: allPdf ? [...$.model.organizePages] : [],
        inspectedPdfPage: null,
        inspectedImageIndex: null,
        exifSummary: null,
        zipSummary: null,
        params: UiStruct.evolve({
          customCropRect: null,
          cropSourceWidth: null,
          cropSourceHeight: null,
        }),
        totalInputBytes: computeTotalBytes(remaining),
        errorMessage: null,
      });

      const inspectPdfCmd = makeInspectPdfCommand(remaining);
      if (inspectPdfCmd !== null) {
        return step.run(inspectPdfCmd);
      }
      const singleFile = remaining.length === 1 ? remaining[0] : undefined;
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
      const step = $.evolve({
        files: [...reordered],
        inspectedPdfPage: null,
        inspectedImageIndex: null,
      });
      const inspectPdfCmd = makeInspectPdfCommand(reordered);
      return inspectPdfCmd !== null ? step.run(inspectPdfCmd) : step;
    },

    SelectedAction: ({ action }) => {
      const step = $.evolve({
        selectedAction: action,
        params: $.model.hasCustomOutputName
          ? $.model.params
          : {
              ...$.model.params,
              outputFileName: suggestDefaultOutputName(
                action,
                $.model.files,
                $.model.defaultFilenamePattern,
              ),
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

    SelectedPdfCompressionLevel: ({ level }) =>
      $.evolve({
        params: UiStruct.evolve({ pdfCompressionLevel: level }),
      }),

    UpdatedProtectPassword: ({ password }) =>
      $.evolve({
        errorMessage: null,
        params: UiStruct.evolve({ protectPassword: password }),
      }),

    UpdatedProtectConfirmPassword: ({ password }) =>
      $.evolve({
        errorMessage: null,
        params: UiStruct.evolve({ protectConfirmPassword: password }),
      }),

    ToggledShowProtectPassword: () =>
      $.evolve({
        params: UiStruct.evolve({
          showProtectPassword: !$.model.params.showProtectPassword,
        }),
      }),

    ToggledShowProtectConfirmPassword: () =>
      $.evolve({
        params: UiStruct.evolve({
          showProtectConfirmPassword: !$.model.params.showProtectConfirmPassword,
        }),
      }),

    ChangedPdfEditorPage: ({ pageIndex }) =>
      $.evolve({
        params: UiStruct.evolve({ pdfEditorPageIndex: Math.max(0, pageIndex) }),
      }),

    SelectedPdfEditorTool: ({ tool }) =>
      $.evolve({
        params: UiStruct.evolve({ pdfEditorTool: tool }),
      }),

    SelectedPdfEditorShapeKind: ({ kind }) =>
      $.evolve({
        params: UiStruct.evolve({ pdfEditorShapeKind: kind }),
      }),

    SelectedPdfEditorColor: ({ color }) =>
      $.evolve({
        params: UiStruct.evolve({ pdfEditorColor: color }),
      }),

    SelectedPdfEditorSize: ({ strokeWidth, fontSize }) =>
      $.evolve({
        params: UiStruct.evolve({
          pdfEditorStrokeWidth: strokeWidth,
          pdfEditorFontSize: fontSize,
        }),
      }),

    UpdatedPdfEditorPendingText: ({ text }) =>
      $.evolve({
        params: UiStruct.evolve({ pdfEditorPendingText: text }),
      }),

    AddedPdfAnnotation: ({ annotation }) =>
      $.evolve({
        params: UiStruct.evolve({
          pdfAnnotations: [...$.model.params.pdfAnnotations, annotation],
        }),
      }),

    MovedPdfAnnotation: ({ id, x, y }) =>
      $.evolve({
        params: UiStruct.evolve({
          pdfAnnotations: $.model.params.pdfAnnotations.map((ann) =>
            ann.id === id &&
            (ann.type === "text" ||
              ann.type === "image" ||
              ann.type === "highlight" ||
              ann.type === "shape")
              ? { ...ann, x, y }
              : ann,
          ),
        }),
      }),

    ClickedPickPdfStampImage: () =>
      $.evolve({ errorMessage: null }).run(
        PickPdfStampImageCommand.make({
          pageIndex: $.model.params.pdfEditorPageIndex,
        }),
      ),

    UndidPdfAnnotation: () => {
      const pageIndex = $.model.params.pdfEditorPageIndex;
      const list = $.model.params.pdfAnnotations;
      let removeIdx = -1;
      for (let i = list.length - 1; i >= 0; i -= 1) {
        if (list[i]?.pageIndex === pageIndex) {
          removeIdx = i;
          break;
        }
      }
      if (removeIdx < 0) return $.model;
      return $.evolve({
        params: UiStruct.evolve({
          pdfAnnotations: list.filter((_, idx) => idx !== removeIdx),
        }),
      });
    },

    ClearedPdfPageAnnotations: () => {
      const pageIndex = $.model.params.pdfEditorPageIndex;
      return $.evolve({
        params: UiStruct.evolve({
          pdfAnnotations: $.model.params.pdfAnnotations.filter(
            (ann) => ann.pageIndex !== pageIndex,
          ),
        }),
      });
    },

    ChangedGhostRedactPage: ({ pageIndex }) =>
      $.evolve({
        params: UiStruct.evolve({
          ghostRedactPageIndex: Math.max(0, pageIndex),
        }),
      }),

    AddedGhostRedactRegion: ({ region }) =>
      $.evolve({
        params: UiStruct.evolve({
          ghostRedactRegions: [...$.model.params.ghostRedactRegions, region],
        }),
      }),

    RemovedGhostRedactRegion: ({ id }) =>
      $.evolve({
        params: UiStruct.evolve({
          ghostRedactRegions: $.model.params.ghostRedactRegions.filter(
            (r) => r.id !== id,
          ),
        }),
      }),

    ClearedGhostRedactPage: () => {
      const pageIndex = $.model.params.ghostRedactPageIndex;
      return $.evolve({
        params: UiStruct.evolve({
          ghostRedactRegions: $.model.params.ghostRedactRegions.filter(
            (r) => r.pageIndex !== pageIndex,
          ),
        }),
      });
    },

    ToggledGhostRedactStripMetadata: ({ enabled }) =>
      $.evolve({
        params: UiStruct.evolve({ ghostRedactStripMetadata: enabled }),
      }),

    SelectedProofSealMode: ({ mode }) => {
      const next = $.evolve({
        params: UiStruct.evolve({
          proofSealMode: mode,
          proofSealVerification:
            mode === "verify" ? null : $.model.params.proofSealVerification,
        }),
      });
      const firstPdf = $.model.files.find((f) => f.category === "pdf");
      if (mode === "verify" && firstPdf) {
        return next.run(VerifyProofSealCommand.make({ uri: firstPdf.uri }));
      }
      return next;
    },

    UpdatedProofSealIssuer: ({ issuer }) =>
      $.evolve({
        params: UiStruct.evolve({ proofSealIssuer: issuer }),
      }),

    SelectedProofSealCorner: ({ corner }) =>
      $.evolve({
        params: UiStruct.evolve({ proofSealCorner: corner }),
      }),

    ToggledProofSealStampAllPages: ({ enabled }) =>
      $.evolve({
        params: UiStruct.evolve({ proofSealStampAllPages: enabled }),
      }),

    LoadedProofSealVerification: ({ result }) =>
      $.evolve({
        params: UiStruct.evolve({ proofSealVerification: result }),
      }),

    SelectedPdfToImagesFormat: ({ format }) =>
      $.evolve({
        params: UiStruct.evolve({ pdfToImagesFormat: format }),
      }),

    SelectedCropAspect: ({ aspect }) => {
      const firstImage = $.model.files.find((f) => f.category === "image");
      const srcWidth = firstImage?.width ?? $.model.params.cropSourceWidth ?? undefined;
      const srcHeight =
        firstImage?.height ?? $.model.params.cropSourceHeight ?? undefined;
      const presetCrop = computeAspectCropRect(srcWidth, srcHeight, aspect);
      return $.evolve({
        params: UiStruct.evolve({
          cropAspect: aspect,
          customCropRect: presetCrop ?? null,
          cropSourceWidth: srcWidth ?? null,
          cropSourceHeight: srcHeight ?? null,
        }),
      });
    },

    UpdatedCropRect: ({ rect, sourceWidth, sourceHeight }) =>
      $.evolve({
        params: UiStruct.evolve({
          customCropRect: rect,
          ...(sourceWidth !== undefined ? { cropSourceWidth: sourceWidth } : {}),
          ...(sourceHeight !== undefined ? { cropSourceHeight: sourceHeight } : {}),
        }),
      }),

    ClickedResetCropRect: () =>
      $.evolve({
        params: UiStruct.evolve({
          cropAspect: "free",
          customCropRect: null,
          cropSourceWidth: null,
          cropSourceHeight: null,
        }),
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

    UpdatedQrContent: ({ content }) =>
      $.evolve({
        params: UiStruct.evolve({ qrContent: content }),
      }),

    SelectedQrFormat: ({ format }) =>
      $.evolve({
        params: UiStruct.evolve({ qrFormat: format }),
      }),

    UpdatedOutputFileName: ({ name }) => {
      const cleanBase = stripOutputExtensionInput(name);
      return $.evolve({
        hasCustomOutputName: cleanBase.trim().length > 0,
        params: UiStruct.evolve({ outputFileName: cleanBase }),
      });
    },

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
            ? `Folder: ${label}`
            : "Default Downloads",
        statusRevision: $.model.statusRevision + 1,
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
      if (action === "protect-pdf") {
        if ($.model.params.protectPassword.length === 0) {
          return $.evolve({
            errorMessage: "Enter a password to lock this PDF.",
          });
        }
        if (
          $.model.params.protectPassword !==
          $.model.params.protectConfirmPassword
        ) {
          return $.evolve({
            errorMessage: "Passwords do not match. Confirm the exact password.",
          });
        }
      }
      const organizeKeptIndices =
        action === "organize-pdf"
          ? $.model.organizePages
              .filter((item) => item.kept)
              .map((item) => item.pageIndex)
          : undefined;
      if (
        action === "organize-pdf" &&
        (!organizeKeptIndices || organizeKeptIndices.length === 0)
      ) {
        return $.evolve({
          errorMessage: "Keep at least one page to organize the PDF.",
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
        processProgress: 0,
        isProcessing: true,
        errorMessage: null,
        statusNotice: null,
      }).run(
        ProcessFilesCommand.make({
          action,
          files: $.model.files,
          params: $.model.params,
          maxResolution: $.model.defaultMaxImageResolution,
          ...(organizeKeptIndices !== undefined
            ? { organizePageIndices: organizeKeptIndices }
            : {}),
        }),
      );
    },

    UpdatedProcessProgress: ({ progress }) =>
      $.evolve({ processProgress: progress }),

    ClickedCancelProcessing: () =>
      $.evolve({
        activeFileName: "",
        processProgress: 0,
        isProcessing: false,
        isBackgroundMinimized: false,
      }).run(Command.interrupt(ProcessFilesCommand)),

    SucceededProcess: ({ outputs, totalOutputBytes, ghostRedactReport }) =>
      $.evolve({
        status: "completed",
        outputs: [...outputs],
        totalOutputBytes,
        processProgress: 1,
        isProcessing: false,
        params: UiStruct.evolve({
          ghostRedactReport: ghostRedactReport ?? null,
        }),
        errorMessage: null,
        statusNotice: "Conversion Complete",
        statusRevision: $.model.statusRevision + 1,
      }),

    FailedProcess: ({ reason }) =>
      $.evolve({
        status: "configuring",
        processProgress: 0,
        isProcessing: false,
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
      $.evolve({
        savingOutputId: id,
        saveErrorId: null,
        saveProgress: 0,
        errorMessage: null,
        statusNotice: null,
      }).run(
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
        savingOutputId: null,
        saveErrorId: null,
        saveProgress: 1,
        outputs: $.model.outputs.map((out) =>
          out.id === id ? { ...out, savedUri } : out,
        ),
        statusNotice:
          $.model.saveDirectoryLabel !== null
            ? `Saved · ${$.model.saveDirectoryLabel}`
            : "Saved",
        statusRevision: $.model.statusRevision + 1,
      }),

    FailedSaveOutput: ({ id, reason }) =>
      $.evolve({
        savingOutputId: null,
        saveErrorId: id ?? $.model.savingOutputId,
        saveProgress: 0,
        errorMessage: reason,
      }),

    ClickedReset: () =>
      $.set({
        ...makeEmptyWorkspaceModel($.model.themeId),
        saveDirectoryUri: $.model.saveDirectoryUri,
        saveDirectoryLabel: $.model.saveDirectoryLabel,
        params: {
          ...$.model.params,
          customCropRect: null,
          cropSourceWidth: null,
          cropSourceHeight: null,
          outputFileName: "",
        },
      }),

    ClickedClose: () => {
      if ($.model.isProcessing) {
        return $.evolve({
          isBackgroundMinimized: true,
          isDrawerFullscreen: false,
          isOrganizeFullscreen: false,
        });
      }
      return $.emit(WorkspaceEvents.Closed());
    },

    ClosedDrawer: () => {
      if ($.model.isProcessing) {
        return $.evolve({
          isBackgroundMinimized: true,
          isDrawerFullscreen: false,
          isOrganizeFullscreen: false,
        });
      }
      return $.emit(WorkspaceEvents.Closed());
    },

    RestoredFromBackground: () =>
      $.evolve({
        isBackgroundMinimized: false,
      }),

    DismissedBackgroundPill: () => {
      if ($.model.isProcessing) {
        return $.model;
      }
      return $.emit(WorkspaceEvents.Closed());
    },

    ToggledDrawerFullscreen: ({ fullscreen }) => {
      const next =
        fullscreen !== undefined ? fullscreen : !$.model.isDrawerFullscreen;
      return $.evolve({
        isDrawerFullscreen: next,
        isOrganizeFullscreen: next ? $.model.isOrganizeFullscreen : false,
      });
    },

    DismissedError: () =>
      $.evolve({ errorMessage: null, statusNotice: null }),
  }),
);
