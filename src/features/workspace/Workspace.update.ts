import { Command, Component, UiStruct } from "@effect/ui";
import { Schema } from "effect";
import {
  getAvailableActions,
  type UkitActionId,
} from "../../utils/mimeDetector";
import {
  PickDocumentsCommand,
  PickImagesCommand,
  ProcessFilesCommand,
  SaveOutputCommand,
  ShareOutputCommand,
} from "./Workspace.commands";
import {
  DEFAULT_ACTION_PARAMS,
  type WorkspaceFile,
  WorkspaceMessage,
  WorkspaceModel,
  type WorkspaceModelType,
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

const initialWorkspaceModel: WorkspaceModelType = {
  status: "idle",
  files: [],
  availableActions: [],
  selectedAction: null,
  params: DEFAULT_ACTION_PARAMS,
  progressPercent: 0,
  activeFileName: "",
  totalInputBytes: 0,
  outputs: [],
  totalOutputBytes: 0,
  errorMessage: null,
  statusNotice: null,
};

export const WorkspaceDef = Component.define({
  name: "Workspace",
  props: Schema.Struct({}),
  model: WorkspaceModel,
  message: WorkspaceMessage,
});

export const WorkspaceComponent = WorkspaceDef.make({
  init: () => initialWorkspaceModel,
  update: ($, message) =>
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
              "Kombinasi tipe berkas tidak kompatibel. Pilih PDF saja, gambar saja, atau satu berkas Markdown/HTML.",
            statusNotice: null,
          });
        }
        return $.evolve({
          status: "configuring",
          files: merged,
          availableActions: [...availableActions],
          selectedAction,
          totalInputBytes: computeTotalBytes(merged),
          outputs: [],
          totalOutputBytes: 0,
          errorMessage: null,
          statusNotice: null,
        });
      },

      CanceledPickFiles: () => $.model,

      FailedPickFiles: ({ reason }) =>
        $.evolve({ errorMessage: reason }),

      RemovedFile: ({ id }) => {
        const remaining = $.model.files.filter((file) => file.id !== id);
        if (remaining.length === 0) {
          return initialWorkspaceModel;
        }
        const { availableActions, selectedAction } = resolveNextSelection(
          remaining,
          $.model.selectedAction,
        );
        return $.evolve({
          status: "configuring",
          files: remaining,
          availableActions: [...availableActions],
          selectedAction,
          totalInputBytes: computeTotalBytes(remaining),
          errorMessage: null,
        });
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
            errorMessage: "Pilih berkas dan aksi terlebih dahulu.",
          });
        }
        return $.evolve({
          status: "processing",
          progressPercent: 45,
          activeFileName:
            $.model.files.length > 1
              ? `${$.model.files[0]?.name ?? "Berkas"} (+${$.model.files.length - 1})`
              : ($.model.files[0]?.name ?? "Berkas"),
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
          status: "configuring",
          progressPercent: 0,
          activeFileName: "",
        }).run(Command.interrupt(ProcessFilesCommand)),

      SucceededProcess: ({ outputs, totalOutputBytes }) =>
        $.evolve({
          status: "completed",
          progressPercent: 100,
          outputs: [...outputs],
          totalOutputBytes,
          errorMessage: null,
        }),

      FailedProcess: ({ reason }) =>
        $.evolve({
          status: "configuring",
          progressPercent: 0,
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
          statusNotice: "Tersimpan ke folder dokumen perangkat.",
        }),

      FailedSaveOutput: ({ reason }) =>
        $.evolve({ errorMessage: reason }),

      ClickedReset: () => initialWorkspaceModel,

      DismissedError: () =>
        $.evolve({ errorMessage: null, statusNotice: null }),
    }),
  view: (h) => h.text(""),
});
