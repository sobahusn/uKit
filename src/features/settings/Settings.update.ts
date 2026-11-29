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
  PickSaveDirectoryCommand,
  PurgeAllDataCommand,
  ResetSaveDirectoryCommand,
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
    saveDirectoryUri: DEFAULT_LOCAL_SETTINGS.saveDirectoryUri,
    saveDirectoryLabel: DEFAULT_LOCAL_SETTINGS.saveDirectoryLabel,
    exportDirectoryUri: "documents/ukit-exports",
    savedRevision: 0,
    errorMessage: null,
    noticeMessage: null,
    noticeRevision: 0,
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
      saveDirectoryUri,
      saveDirectoryLabel,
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
        saveDirectoryUri,
        saveDirectoryLabel,
        exportDirectoryUri,
        errorMessage: null,
      }),

    SelectedTheme: ({ themeId }) =>
      $.evolve({
        themeId,
        errorMessage: null,
        noticeMessage: null,
      }).run(SetThemeCommand.make({ themeId })),

    UpdatedDisplayName: ({ value }) =>
      $.evolve({
        displayName: value,
        errorMessage: null,
      }).run(
        SaveSettingsCommand.make({
          themeId: $.model.themeId,
          displayName: value,
          workspaceLabel: $.model.workspaceLabel,
          defaultCompressQuality: $.model.defaultCompressQuality,
          defaultPdfPageSize: $.model.defaultPdfPageSize,
          autoDeleteTempAfterShare: $.model.autoDeleteTempAfterShare,
          saveDirectoryUri: $.model.saveDirectoryUri,
          saveDirectoryLabel: $.model.saveDirectoryLabel,
        }),
      ),

    UpdatedWorkspaceLabel: ({ value }) =>
      $.evolve({
        workspaceLabel: value,
        errorMessage: null,
      }).run(
        SaveSettingsCommand.make({
          themeId: $.model.themeId,
          displayName: $.model.displayName,
          workspaceLabel: value,
          defaultCompressQuality: $.model.defaultCompressQuality,
          defaultPdfPageSize: $.model.defaultPdfPageSize,
          autoDeleteTempAfterShare: $.model.autoDeleteTempAfterShare,
          saveDirectoryUri: $.model.saveDirectoryUri,
          saveDirectoryLabel: $.model.saveDirectoryLabel,
        }),
      ),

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
          saveDirectoryUri: $.model.saveDirectoryUri,
          saveDirectoryLabel: $.model.saveDirectoryLabel,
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
          saveDirectoryUri: $.model.saveDirectoryUri,
          saveDirectoryLabel: $.model.saveDirectoryLabel,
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
          saveDirectoryUri: $.model.saveDirectoryUri,
          saveDirectoryLabel: $.model.saveDirectoryLabel,
        }),
      ),

    ClickedPickSaveDirectory: () =>
      $.evolve({ errorMessage: null, noticeMessage: null }).run(
        PickSaveDirectoryCommand.make(),
      ),

    ClickedResetSaveDirectory: () =>
      $.evolve({ errorMessage: null, noticeMessage: null }).run(
        ResetSaveDirectoryCommand.make(),
      ),

    SucceededUpdateSaveDirectory: ({
      saveDirectoryUri,
      saveDirectoryLabel,
      exportDirectoryUri,
    }) =>
      $.evolve({
        saveDirectoryUri,
        saveDirectoryLabel,
        exportDirectoryUri,
        savedRevision: $.model.savedRevision + 1,
        errorMessage: null,
      }),

    SucceededSaveSettings: () =>
      $.evolve({
        savedRevision: $.model.savedRevision + 1,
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
        noticeMessage: `Signed in · ${user.provider === "google" ? "Google" : "GitHub"}`,
        noticeRevision: $.model.noticeRevision + 1,
        errorMessage: null,
      }),

    SucceededSignOut: () =>
      $.evolve({
        authUser: null,
        noticeMessage: "Signed out",
        noticeRevision: $.model.noticeRevision + 1,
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
            ? `Cache Cleared · ${formatBytes(freedBytes)} freed`
            : "Cache Cleared",
        noticeRevision: $.model.noticeRevision + 1,
      }),

    DismissedNotice: () =>
      $.evolve({ errorMessage: null, noticeMessage: null }),
  }),
);
