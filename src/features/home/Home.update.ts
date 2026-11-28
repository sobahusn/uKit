import { Native } from "@effect/ui-native";
import { Schema } from "effect";
import { formatBytes } from "../../theme/tokens";
import { getAvailableActions } from "../../utils/mimeDetector";
import {
  ClearTempCacheFromDrawerCommand,
  LoadHomeDefaultsCommand,
  PickDropzoneDocumentsCommand,
  PickDropzoneGalleryCommand,
  PickForToolCommand,
} from "./Home.commands";
import { HomeMessage, HomeModel, type HomeModelType } from "./Home.schema";

const initialHomeModel: HomeModelType = {
  drawerOpen: false,
  aboutOpen: false,
  activeCategory: "ALL",
  defaultQuality: 70,
  defaultPageSize: "A4",
  workspaceSession: null,
  errorMessage: null,
  noticeMessage: null,
};

export const HomeDef = Native.component({
  name: "Home",
  props: Schema.Struct({}),
  model: HomeModel,
  message: HomeMessage,
});

export const initHome = HomeDef.init(($) =>
  $.set(initialHomeModel).run(LoadHomeDefaultsCommand.make()),
);

export const updateHome = HomeDef.update(($, message) =>
  HomeMessage.match(message, {
    OpenedDrawer: () =>
      $.evolve({ drawerOpen: true, errorMessage: null, noticeMessage: null }),

    ClosedDrawer: () => $.evolve({ drawerOpen: false }),

    OpenedAbout: () => $.evolve({ drawerOpen: false, aboutOpen: true }),

    ClosedAbout: () => $.evolve({ aboutOpen: false }),

    SelectedCategory: ({ category }) =>
      $.evolve({ activeCategory: category }),

    LoadedHomeDefaults: ({ defaultQuality, defaultPageSize }) =>
      $.evolve({ defaultQuality, defaultPageSize }),

    ClickedDropzoneDocuments: () =>
      $.evolve({ errorMessage: null, noticeMessage: null }).run(
        PickDropzoneDocumentsCommand.make(),
      ),

    ClickedDropzoneGallery: () =>
      $.evolve({ errorMessage: null, noticeMessage: null }).run(
        PickDropzoneGalleryCommand.make(),
      ),

    ClickedTool: ({ action }) =>
      $.evolve({
        drawerOpen: false,
        errorMessage: null,
        noticeMessage: null,
      }).run(PickForToolCommand.make({ action })),

    SucceededPickForHome: ({ files, preselectedAction }) => {
      if (files.length === 0) {
        return $.model;
      }
      const actions = getAvailableActions(files);
      if (actions.length === 0) {
        return $.evolve({
          errorMessage:
            "Unsupported or mixed file types selected. Pick PDFs, images, or a Markdown/HTML file.",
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

    CanceledPickForHome: () => $.model,

    FailedPickForHome: ({ reason }) => $.evolve({ errorMessage: reason }),

    ClosedWorkspace: () =>
      $.evolve({ workspaceSession: null }).run(LoadHomeDefaultsCommand.make()),

    ClickedClearTempCache: () =>
      $.evolve({ drawerOpen: false, errorMessage: null, noticeMessage: null }).run(
        ClearTempCacheFromDrawerCommand.make(),
      ),

    SucceededClearTempCache: ({ freedBytes }) =>
      $.evolve({
        noticeMessage:
          freedBytes > 0
            ? `Temp cache cleared (${formatBytes(freedBytes)} freed).`
            : "Temp cache is already empty.",
      }),

    FailedClearTempCache: ({ reason }) => $.evolve({ errorMessage: reason }),

    DismissedNotice: () =>
      $.evolve({ errorMessage: null, noticeMessage: null }),
  }),
);
