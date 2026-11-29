import { Native } from "@effect/ui-native";
import { Schema } from "effect";
import { stripOutputExtensionInput } from "../../core/FileSystemLayer";
import { getCurrentThemeId } from "../../core/SettingsLayer";
import {
  ApplyPresetToAllPagesCommand,
  CaptureCameraScanCommand,
  EnhanceScanPageCommand,
  ExportScannedPdfCommand,
  ImportScanPhotosCommand,
  LoadUCamDefaultsCommand,
  OpenScansInWorkspaceCommand,
  PickUCamSaveDirectoryCommand,
  ResetUCamSaveDirectoryCommand,
  ShareExportedPdfCommand,
} from "./UCam.commands";
import {
  UCamEvents,
  UCamMessage,
  UCamModel,
  type UCamModelType,
} from "./UCam.schema";

function movePage<T>(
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

function makeInitialUCamModel(): UCamModelType {
  return {
    themeId: getCurrentThemeId(),
    pages: [],
    activeIndex: 0,
    activePreset: "magic-color",
    pdfPageSize: "A4",
    outputFileName: "ukit-scan",
    saveDirectoryUri: null,
    saveDirectoryLabel: null,
    exportedPdf: null,
    errorMessage: null,
    noticeMessage: null,
    noticeRevision: 0,
  };
}

export const UCamDef = Native.component({
  name: "UCam",
  props: Schema.Struct({}),
  model: UCamModel,
  message: UCamMessage,
  events: UCamEvents,
});

export const initUCam = UCamDef.init(($) =>
  $.set(makeInitialUCamModel()).run(LoadUCamDefaultsCommand.make()),
);

export const updateUCam = UCamDef.update(($, message) =>
  UCamMessage.match(message, {
    ThemeChanged: ({ themeId }) => $.evolve({ themeId }),

    LoadedDefaults: ({
      themeId,
      pdfPageSize,
      saveDirectoryUri,
      saveDirectoryLabel,
    }) =>
      $.evolve({
        themeId,
        pdfPageSize,
        saveDirectoryUri,
        saveDirectoryLabel,
      }),

    ClickedScanCamera: ({ preset }) =>
      $.evolve({ errorMessage: null, noticeMessage: null }).run(
        CaptureCameraScanCommand.make({ preset }),
      ),

    ClickedImportPhotos: ({ preset }) =>
      $.evolve({ errorMessage: null, noticeMessage: null }).run(
        ImportScanPhotosCommand.make({ preset }),
      ),

    SucceededAddScannedPages: ({ pages }) => {
      if (pages.length === 0) {
        return $.model;
      }
      const nextPages = [...$.model.pages, ...pages];
      const nextActiveIndex = $.model.pages.length;
      return $.evolve({
        pages: nextPages,
        activeIndex: Math.min(nextPages.length - 1, nextActiveIndex),
        exportedPdf: null,
        errorMessage: null,
        noticeMessage: `Added ${pages.length} page(s) to scan batch.`,
        noticeRevision: $.model.noticeRevision + 1,
      });
    },

    CanceledScanPick: () => $.model,

    FailedScanAction: ({ reason }) => $.evolve({ errorMessage: reason }),

    SelectedPageIndex: ({ index }) => {
      const clamped = Math.max(0, Math.min($.model.pages.length - 1, index));
      const target = $.model.pages[clamped];
      return $.evolve({
        activeIndex: clamped,
        activePreset: target ? target.preset : $.model.activePreset,
        errorMessage: null,
      });
    },

    SelectedPreset: ({ preset }) => {
      const activePage = $.model.pages[$.model.activeIndex];
      const base = $.evolve({
        activePreset: preset,
        exportedPdf: null,
        errorMessage: null,
        noticeMessage: null,
      });
      if (!activePage) {
        return base;
      }
      return base.run(
        EnhanceScanPageCommand.make({
          pageId: activePage.id,
          originalUri: activePage.originalUri,
          preset,
          cropMode: activePage.cropMode,
          ...(activePage.width !== undefined ? { width: activePage.width } : {}),
          ...(activePage.height !== undefined
            ? { height: activePage.height }
            : {}),
        }),
      );
    },

    ToggledCropMode: ({ pageId }) => {
      const target = $.model.pages.find((p) => p.id === pageId);
      if (!target) {
        return $.model;
      }
      const nextCropMode = target.cropMode === "full" ? "a4-crop" : "full";
      return $.evolve({
        exportedPdf: null,
        errorMessage: null,
      }).run(
        EnhanceScanPageCommand.make({
          pageId: target.id,
          originalUri: target.originalUri,
          preset: target.preset,
          cropMode: nextCropMode,
          ...(target.width !== undefined ? { width: target.width } : {}),
          ...(target.height !== undefined ? { height: target.height } : {}),
        }),
      );
    },

    ClickedApplyPresetToAll: () => {
      if ($.model.pages.length === 0) {
        return $.model;
      }
      return $.evolve({
        exportedPdf: null,
        errorMessage: null,
        noticeMessage: null,
      }).run(
        ApplyPresetToAllPagesCommand.make({
          pages: $.model.pages,
          preset: $.model.activePreset,
        }),
      );
    },

    SucceededEnhancePage: ({
      pageId,
      enhancedUri,
      size,
      mimeType,
      preset,
      cropMode,
      width,
      height,
    }) =>
      $.evolve({
        pages: $.model.pages.map((page) =>
          page.id === pageId
            ? {
                ...page,
                enhancedUri,
                size,
                mimeType,
                preset,
                cropMode,
                ...(width !== undefined ? { width } : {}),
                ...(height !== undefined ? { height } : {}),
              }
            : page,
        ),
        activePreset: preset,
      }),

    SucceededEnhanceBatch: ({ pages, preset }) =>
      $.evolve({
        pages: [...pages],
        activePreset: preset,
        noticeMessage: `Applied enhancement preset to ${pages.length} page(s).`,
        noticeRevision: $.model.noticeRevision + 1,
      }),

    RemovedPage: ({ pageId }) => {
      const remaining = $.model.pages.filter((p) => p.id !== pageId);
      const nextIndex =
        remaining.length === 0
          ? 0
          : Math.min($.model.activeIndex, remaining.length - 1);
      const nextActive = remaining[nextIndex];
      return $.evolve({
        pages: remaining,
        activeIndex: nextIndex,
        activePreset: nextActive ? nextActive.preset : $.model.activePreset,
        exportedPdf: null,
      });
    },

    MovedPage: ({ fromIndex, toIndex }) => {
      const reordered = movePage($.model.pages, fromIndex, toIndex);
      return $.evolve({
        pages: [...reordered],
        activeIndex: toIndex,
        exportedPdf: null,
      });
    },

    SelectedPdfPageSize: ({ pageSize }) =>
      $.evolve({ pdfPageSize: pageSize, exportedPdf: null }),

    UpdatedOutputFileName: ({ name }) =>
      $.evolve({ outputFileName: stripOutputExtensionInput(name) }),

    ClickedPickSaveDirectory: () =>
      $.evolve({ errorMessage: null, noticeMessage: null }).run(
        PickUCamSaveDirectoryCommand.make(),
      ),

    ClickedResetSaveDirectory: () =>
      $.evolve({ errorMessage: null, noticeMessage: null }).run(
        ResetUCamSaveDirectoryCommand.make(),
      ),

    SucceededUpdateSaveDirectory: ({ uri, label }) =>
      $.evolve({
        saveDirectoryUri: uri,
        saveDirectoryLabel: label,
        noticeMessage:
          label !== null
            ? `Folder: ${label}`
            : "Default Downloads",
        noticeRevision: $.model.noticeRevision + 1,
      }),

    ClickedExportPdf: () => {
      if ($.model.pages.length === 0) {
        return $.evolve({
          errorMessage: "Scan or import at least one page before exporting.",
        });
      }
      return $.evolve({ errorMessage: null, noticeMessage: null }).run(
        ExportScannedPdfCommand.make({
          pages: $.model.pages,
          pdfPageSize: $.model.pdfPageSize,
          outputFileName: $.model.outputFileName,
          saveDirectoryUri: $.model.saveDirectoryUri,
        }),
      );
    },

    SucceededExportPdf: ({ pdf }) =>
      $.evolve({
        exportedPdf: pdf,
        noticeMessage: `Saved · ${pdf.name}`,
        noticeRevision: $.model.noticeRevision + 1,
      }),

    ClickedShareExportedPdf: ({ uri }) =>
      $.evolve({ errorMessage: null }).run(
        ShareExportedPdfCommand.make({ uri }),
      ),

    SucceededShareExportedPdf: () => $.model,

    ClickedOpenInWorkspace: () => {
      if ($.model.pages.length === 0) {
        return $.evolve({
          errorMessage: "Scan or import at least one page first.",
        });
      }
      return $.evolve({ errorMessage: null, noticeMessage: null }).run(
        OpenScansInWorkspaceCommand.make({ pages: $.model.pages }),
      );
    },

    SucceededOpenInWorkspace: () => $.emit(UCamEvents.RequestedOpenWorkspace()),

    ClickedResetBatch: () =>
      $.evolve({
        pages: [],
        activeIndex: 0,
        exportedPdf: null,
        errorMessage: null,
        noticeMessage: null,
      }),

    DismissedBanner: () =>
      $.evolve({ errorMessage: null, noticeMessage: null }),
  }),
);
