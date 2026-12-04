import { Native } from "@effect/ui-native";
import { Schema } from "effect";
import { getCurrentAuthSession } from "../../core/AuthLayer";
import { getCurrentThemeId } from "../../core/SettingsLayer";
import { getGuestProfileState } from "../../core/storage/guestProfile";
import { consumePendingWorkspaceHandoff } from "../../core/WorkspaceHandoff";
import { getAvailableActions } from "../../utils/mimeDetector";
import {
  LoadHomeDefaultsCommand,
  PickDropzoneDocumentsCommand,
  PickDropzoneGalleryCommand,
  PickForToolCommand,
} from "./Home.commands";
import {
  HomeEvents,
  HomeMessage,
  HomeModel,
  type HomeModelType,
} from "./Home.schema";

function makeInitialHomeModel(): HomeModelType {
  return {
    themeId: getCurrentThemeId(),
    authUser: getCurrentAuthSession(),
    guestDisplayName: getGuestProfileState().displayName,
    activeCategory: "ALL",
    defaultQuality: 70,
    defaultPageSize: "A4",
    defaultMaxImageResolution: "original",
    filenamePattern: "original",
    saveDirectoryUri: null,
    saveDirectoryLabel: null,
    workspaceSession: null,
    errorMessage: null,
    noticeMessage: null,
  };
}

export const HomeDef = Native.component({
  name: "Home",
  props: Schema.Struct({}),
  model: HomeModel,
  message: HomeMessage,
  events: HomeEvents,
});

export const initHome = HomeDef.init(($) => {
  const handoff = consumePendingWorkspaceHandoff();
  const base = makeInitialHomeModel();
  return $.set(
    handoff !== null ? { ...base, workspaceSession: handoff } : base,
  ).run(LoadHomeDefaultsCommand.make());
});

export const updateHome = HomeDef.update(($, message) =>
  HomeMessage.match(message, {
    ThemeChanged: ({ themeId }) => $.evolve({ themeId }),

    AuthChanged: ({ authUser }) => $.evolve({ authUser }),

    GuestProfileChanged: ({ displayName }) =>
      $.evolve({ guestDisplayName: displayName }),

    SelectedCategory: ({ category }) =>
      $.evolve({ activeCategory: category }),

    LoadedHomeDefaults: ({
      themeId,
      authUser,
      defaultQuality,
      defaultPageSize,
      defaultMaxImageResolution,
      filenamePattern,
      saveDirectoryUri,
      saveDirectoryLabel,
    }) =>
      $.evolve({
        themeId,
        authUser,
        defaultQuality,
        defaultPageSize,
        defaultMaxImageResolution:
          defaultMaxImageResolution ?? $.model.defaultMaxImageResolution,
        filenamePattern: filenamePattern ?? $.model.filenamePattern,
        saveDirectoryUri,
        saveDirectoryLabel,
      }),

    ClickedProfileChip: () => $.emit(HomeEvents.RequestedOpenSettings()),

    ClickedDropzoneDocuments: () =>
      $.evolve({ errorMessage: null, noticeMessage: null }).run(
        PickDropzoneDocumentsCommand.make(),
      ),

    ClickedDropzoneGallery: () =>
      $.evolve({ errorMessage: null, noticeMessage: null }).run(
        PickDropzoneGalleryCommand.make(),
      ),

    ClickedScannerCta: () => $.emit(HomeEvents.RequestedOpenScanner()),

    ClickedTool: ({ action }) => {
      if (action === "qr-generate") {
        return $.evolve({
          errorMessage: null,
          noticeMessage: null,
          workspaceSession: {
            id: `ws-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            files: [],
            preselectedAction: "qr-generate",
          },
        });
      }
      return $.evolve({
        errorMessage: null,
        noticeMessage: null,
      }).run(PickForToolCommand.make({ action }));
    },

    SucceededPickForHome: ({ files, preselectedAction }) => {
      if (files.length === 0) {
        return $.model;
      }
      const actions = getAvailableActions(files);
      if (actions.length === 0) {
        return $.evolve({
          errorMessage:
            "Unsupported file type selected. Choose PDF, Image, ZIP, or Markdown/HTML files.",
        });
      }
      return $.evolve({
        workspaceSession: {
          id: `ws-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          files: [...files],
          preselectedAction,
        },
        errorMessage: null,
      });
    },

    ReceivedWorkspaceHandoff: ({ id, files, preselectedAction }) =>
      $.evolve({
        workspaceSession: {
          id,
          files: [...files],
          preselectedAction,
        },
        errorMessage: null,
      }),

    CanceledPickForHome: () => $.model,

    FailedPickForHome: ({ reason }) => $.evolve({ errorMessage: reason }),

    ClosedWorkspace: () =>
      $.evolve({ workspaceSession: null }).run(LoadHomeDefaultsCommand.make()),

    DismissedNotice: () =>
      $.evolve({ errorMessage: null, noticeMessage: null }),
  }),
);
