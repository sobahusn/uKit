import { Native } from "@effect/ui-native";
import { Schema } from "effect";
import { getCurrentAuthSession } from "../../core/AuthLayer";
import {
  DEFAULT_LOCAL_SETTINGS,
  getCurrentThemeId,
} from "../../core/SettingsLayer";
import { formatBytes } from "../../theme/themes";
import {
  LoadSettingsCommand,
  PurgeAllDataCommand,
  SaveSettingsCommand,
  SetThemeCommand,
  SignInGithubCommand,
  SignInGoogleCommand,
  SignOutCommand,
} from "./Settings.commands";
import {
  SettingsMessage,
  SettingsModel,
  type SettingsModelType,
} from "./Settings.schema";

function makeInitialSettingsModel(): SettingsModelType {
  return {
    themeId: getCurrentThemeId(),
    authUser: getCurrentAuthSession(),
    displayName: DEFAULT_LOCAL_SETTINGS.displayName,
    workspaceLabel: DEFAULT_LOCAL_SETTINGS.workspaceLabel,
    defaultCompressQuality: DEFAULT_LOCAL_SETTINGS.defaultCompressQuality,
    defaultPdfPageSize: DEFAULT_LOCAL_SETTINGS.defaultPdfPageSize,
    autoDeleteTempAfterShare: DEFAULT_LOCAL_SETTINGS.autoDeleteTempAfterShare,
    exportDirectoryUri: "documents/ukit-exports",
    errorMessage: null,
    noticeMessage: null,
  };
}

export const SettingsDef = Native.component({
  name: "Settings",
  props: Schema.Struct({}),
  model: SettingsModel,
  message: SettingsMessage,
});

export const initSettings = SettingsDef.init(($) =>
  $.set(makeInitialSettingsModel()).run(LoadSettingsCommand.make()),
);

export const updateSettings = SettingsDef.update(($, message) =>
  SettingsMessage.match(message, {
    ThemeChanged: ({ themeId }) => $.evolve({ themeId }),

    AuthChanged: ({ authUser }) => $.evolve({ authUser }),

    LoadedSettings: ({
      themeId,
      authUser,
      displayName,
      workspaceLabel,
      defaultCompressQuality,
      defaultPdfPageSize,
      autoDeleteTempAfterShare,
      exportDirectoryUri,
    }) =>
      $.evolve({
        themeId,
        authUser,
        displayName,
        workspaceLabel,
        defaultCompressQuality,
        defaultPdfPageSize,
        autoDeleteTempAfterShare,
        exportDirectoryUri,
        errorMessage: null,
      }),

    SelectedTheme: ({ themeId }) =>
      $.evolve({
        themeId,
        errorMessage: null,
        noticeMessage: null,
      }).run(SetThemeCommand.make({ themeId })),

    UpdatedDisplayName: ({ value }) => $.evolve({ displayName: value }),

    UpdatedWorkspaceLabel: ({ value }) => $.evolve({ workspaceLabel: value }),

    SelectedDefaultQuality: ({ quality }) =>
      $.evolve({
        defaultCompressQuality: quality,
        errorMessage: null,
        noticeMessage: null,
      }).run(
        SaveSettingsCommand.make({
          themeId: $.model.themeId,
          displayName: $.model.displayName,
          workspaceLabel: $.model.workspaceLabel,
          defaultCompressQuality: quality,
          defaultPdfPageSize: $.model.defaultPdfPageSize,
          autoDeleteTempAfterShare: $.model.autoDeleteTempAfterShare,
        }),
      ),

    SelectedDefaultPageSize: ({ pageSize }) =>
      $.evolve({
        defaultPdfPageSize: pageSize,
        errorMessage: null,
        noticeMessage: null,
      }).run(
        SaveSettingsCommand.make({
          themeId: $.model.themeId,
          displayName: $.model.displayName,
          workspaceLabel: $.model.workspaceLabel,
          defaultCompressQuality: $.model.defaultCompressQuality,
          defaultPdfPageSize: pageSize,
          autoDeleteTempAfterShare: $.model.autoDeleteTempAfterShare,
        }),
      ),

    ToggledAutoDeleteTemp: ({ checked }) =>
      $.evolve({
        autoDeleteTempAfterShare: checked,
        errorMessage: null,
        noticeMessage: null,
      }).run(
        SaveSettingsCommand.make({
          themeId: $.model.themeId,
          displayName: $.model.displayName,
          workspaceLabel: $.model.workspaceLabel,
          defaultCompressQuality: $.model.defaultCompressQuality,
          defaultPdfPageSize: $.model.defaultPdfPageSize,
          autoDeleteTempAfterShare: checked,
        }),
      ),

    ClickedSaveProfile: () =>
      $.evolve({ errorMessage: null, noticeMessage: null }).run(
        SaveSettingsCommand.make({
          themeId: $.model.themeId,
          displayName: $.model.displayName,
          workspaceLabel: $.model.workspaceLabel,
          defaultCompressQuality: $.model.defaultCompressQuality,
          defaultPdfPageSize: $.model.defaultPdfPageSize,
          autoDeleteTempAfterShare: $.model.autoDeleteTempAfterShare,
        }),
      ),

    SucceededSaveSettings: () =>
      $.evolve({
        noticeMessage: "Preferences saved locally.",
        errorMessage: null,
      }),

    ClickedSignInGoogle: () =>
      $.evolve({ errorMessage: null, noticeMessage: null }).run(
        SignInGoogleCommand.make(),
      ),

    ClickedSignInGithub: () =>
      $.evolve({ errorMessage: null, noticeMessage: null }).run(
        SignInGithubCommand.make(),
      ),

    ClickedSignOut: () =>
      $.evolve({ errorMessage: null, noticeMessage: null }).run(
        SignOutCommand.make(),
      ),

    SucceededSignIn: ({ user }) =>
      $.evolve({
        authUser: user,
        displayName: user.displayName,
        noticeMessage: `Signed in with ${user.provider === "google" ? "Google" : "GitHub"}.`,
        errorMessage: null,
      }),

    SucceededSignOut: () =>
      $.evolve({
        authUser: null,
        noticeMessage: "Signed out. All local file tools remain available offline.",
        errorMessage: null,
      }),

    FailedSettings: ({ reason }) => $.evolve({ errorMessage: reason }),

    ClickedPurgeAll: () =>
      $.evolve({ errorMessage: null, noticeMessage: null }).run(
        PurgeAllDataCommand.make(),
      ),

    SucceededPurgeAll: ({ freedBytes }) =>
      $.evolve({
        noticeMessage:
          freedBytes > 0
            ? `Purged all history and cache (${formatBytes(freedBytes)} freed).`
            : "All local history and cache purged.",
      }),

    DismissedNotice: () =>
      $.evolve({ errorMessage: null, noticeMessage: null }),
  }),
);
