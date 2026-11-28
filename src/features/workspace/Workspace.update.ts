import { Command, UiStruct } from "@effect/ui";
import { Native } from "@effect/ui-native";
import {
  getAvailableActions,
  type UkitActionId,
} from "../../utils/mimeDetector";
import {
  InspectPdfPagesCommand,
  PickDocumentsCommand,
  PickImagesCommand,
  ProcessFilesCommand,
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

const emptyWorkspaceModel: WorkspaceModelType = {
  status: "idle",
  files: [],
  availableActions: [],
  selectedAction: null,
  lockedToolMode: false,
  pdfPageCount: null,
  params: DEFAULT_ACTION_PARAMS,
  activeFileName: "",
  totalInputBytes: 0,
  outputs: [],
  totalOutputBytes: 0,
  errorMessage: null,
  statusNotice: null,
};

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
  const params = {
    ...DEFAULT_ACTION_PARAMS,
    ...(props.defaultQuality !== undefined
      ? { compressQuality: props.defaultQuality }
      : {}),
    ...(props.defaultPageSize !== undefined
      ? { pdfPageSize: props.defaultPageSize }
      : {}),
  };

  if (initialFiles.length === 0) {
    return $.set({
      ...emptyWorkspaceModel,
      params,
    });
  }

  const availableActions = getAvailableActions(initialFiles);
  const preselected = props.preselectedAction ?? null;
  const selectedAction =
    preselected !== null && availableActions.includes(preselected)
      ? preselected
      : (availableActions[0] ?? null);

  const model: WorkspaceModelType = {
    ...emptyWorkspaceModel,
    status: availableActions.length > 0 ? "configuring" : "idle",
    files: [...initialFiles],
    availableActions: [...availableActions],
    selectedAction,
    lockedToolMode: preselected !== null,
    params,
    totalInputBytes: computeTotalBytes(initialFiles),
    errorMessage:
      availableActions.length === 0
        ? "Incompatible file types selected. Pick PDFs only, images only, or one Markdown/HTML file."
        : null,
  };

  const firstPdf =
    initialFiles.length === 1 && initialFiles[0]?.category === "pdf"
      ? initialFiles[0]
      : undefined;

  if (firstPdf !== undefined) {
    return $.set(model).run(
      InspectPdfPagesCommand.make({ uri: firstPdf.uri }),
    );
  }
  return $.set(model);
});

export const updateWorkspace = WorkspaceDef.update(($, message) =>
  WorkspaceMessage.match(message, {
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
            "Incompatible file types selected. Pick PDFs only, images only, or one Markdown/HTML file.",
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
        totalInputBytes: computeTotalBytes(merged),
        outputs: [],
        totalOutputBytes: 0,
        errorMessage: null,
        statusNotice: null,
      });

      if (merged.length === 1 && merged[0]?.category === "pdf") {
        return nextStep.run(
          InspectPdfPagesCommand.make({ uri: merged[0].uri }),
        );
      }
      return nextStep;
    },

    CanceledPickFiles: () => $.model,

    FailedPickFiles: ({ reason }) =>
      $.evolve({ errorMessage: reason }),

    LoadedPdfPageCount: ({ pageCount }) =>
      $.evolve({ pdfPageCount: pageCount }),

    RemovedFile: ({ id }) => {
      const remaining = $.model.files.filter((file) => file.id !== id);
      if (remaining.length === 0) {
        return $.set({
          ...emptyWorkspaceModel,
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
        totalInputBytes: computeTotalBytes(remaining),
        errorMessage: null,
      });

      if (remaining.length === 1 && remaining[0]?.category === "pdf") {
        return step.run(
          InspectPdfPagesCommand.make({ uri: remaining[0].uri }),
        );
      }
      return step;
    },

    ReorderedFiles: ({ fromIndex, toIndex }) => {
      const reordered = moveItem($.model.files, fromIndex, toIndex);
      return $.evolve({ files: [...reordered] });
    },

    SelectedAction: ({ action }) =>
      $.evolve({
        selectedAction: action,
        errorMessage: null,
      }),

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

    ClickedProcess: () => {
      const action = $.model.selectedAction;
      if (action === null || $.model.files.length === 0) {
        return $.evolve({
          errorMessage: "Select at least one file and an action first.",
        });
      }
      return $.evolve({
        activeFileName:
          $.model.files.length > 1
            ? `${$.model.files[0]?.name ?? "File"} (+${$.model.files.length - 1})`
            : ($.model.files[0]?.name ?? "File"),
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

    ClickedSaveOutput: ({ id, uri, name }) =>
      $.evolve({ errorMessage: null, statusNotice: null }).run(
        SaveOutputCommand.make({ id, uri, name }),
      ),

    SucceededSaveOutput: ({ id, savedUri }) =>
      $.evolve({
        outputs: $.model.outputs.map((out) =>
          out.id === id ? { ...out, savedUri } : out,
        ),
        statusNotice: "Saved to device documents folder.",
      }),

    FailedSaveOutput: ({ reason }) =>
      $.evolve({ errorMessage: reason }),

    ClickedReset: () =>
      $.set({
        ...emptyWorkspaceModel,
        params: $.model.params,
      }),

    ClickedClose: () => $.emit(WorkspaceEvents.Closed()),

    DismissedError: () =>
      $.evolve({ errorMessage: null, statusNotice: null }),
  }),
);
