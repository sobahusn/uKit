import { Native } from "@effect/ui-native";
import { Schema } from "effect";
import * as Linking from "expo-linking";
import { getCurrentAuthSession } from "../../core/AuthLayer";
import { replayOnboarding } from "../../core/OnboardingStore";
import {
  getGuestProfileState,
  openAvatarPicker,
} from "../../core/storage/guestProfile";
import {
  DEFAULT_LOCAL_SETTINGS,
  getCurrentThemeId,
  publishHapticsEnabled,
  publishThemeId,
} from "../../core/SettingsLayer";
import { formatBytes } from "../../utils/formatters";
import {
  ClearSavedOutputsCommand,
  ClearTempCacheCommand,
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
    hapticsEnabled: DEFAULT_LOCAL_SETTINGS.hapticsEnabled,
    defaultMaxImageResolution: DEFAULT_LOCAL_SETTINGS.defaultMaxImageResolution,
    filenamePattern: DEFAULT_LOCAL_SETTINGS.filenamePattern,
    tempCacheBytes: 0,
    savedOutputsBytes: 0,
    guestDisplayName: getGuestProfileState().displayName,
    confirmClearCacheVisible: false,
    saveDirectoryUri: DEFAULT_LOCAL_SETTINGS.saveDirectoryUri,
    saveDirectoryLabel: DEFAULT_LOCAL_SETTINGS.saveDirectoryLabel,
    exportDirectoryUri: "documents/ukit",
    expandedSection: null,
    savedRevision: 0,
    errorMessage: null,
    noticeMessage: null,
    noticeRevision: 0,
  };
}

function makeSaveSettingsCommand(
  model: SettingsModelType,
  overrides?: Partial<{
    readonly displayName: string;
    readonly workspaceLabel: string;
    readonly defaultCompressQuality: number;
    readonly defaultPdfPageSize: SettingsModelType["defaultPdfPageSize"];
    readonly autoDeleteTempAfterShare: boolean;
    readonly hapticsEnabled: boolean;
    readonly defaultMaxImageResolution: SettingsModelType["defaultMaxImageResolution"];
    readonly filenamePattern: SettingsModelType["filenamePattern"];
  }>,
) {
  return SaveSettingsCommand.make({
    themeId: model.themeId,
    displayName: overrides?.displayName ?? model.displayName,
    workspaceLabel: overrides?.workspaceLabel ?? model.workspaceLabel,
    defaultCompressQuality:
      overrides?.defaultCompressQuality ?? model.defaultCompressQuality,
    defaultPdfPageSize:
      overrides?.defaultPdfPageSize ?? model.defaultPdfPageSize,
    autoDeleteTempAfterShare:
      overrides?.autoDeleteTempAfterShare ?? model.autoDeleteTempAfterShare,
    hapticsEnabled: overrides?.hapticsEnabled ?? model.hapticsEnabled,
    defaultMaxImageResolution:
      overrides?.defaultMaxImageResolution ?? model.defaultMaxImageResolution,
    filenamePattern: overrides?.filenamePattern ?? model.filenamePattern,
    saveDirectoryUri: model.saveDirectoryUri,
    saveDirectoryLabel: model.saveDirectoryLabel,
  });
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
    ThemeChanged: ({ themeId }) =>
      themeId === $.model.themeId ? $.model : $.evolve({ themeId }),

    AuthChanged: ({ authUser }) => $.evolve({ authUser }),

    GuestProfileChanged: ({ displayName }) =>
      $.evolve({ guestDisplayName: displayName }),

    CacheMetricsUpdated: ({ tempCacheBytes }) =>
      $.evolve({ tempCacheBytes }),

    LoadedSettings: ({
      themeId,
      authUser,
      displayName,
      workspaceLabel,
      defaultCompressQuality,
      defaultPdfPageSize,
      autoDeleteTempAfterShare,
      hapticsEnabled,
      defaultMaxImageResolution,
      filenamePattern,
      tempCacheBytes,
      savedOutputsBytes,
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
        hapticsEnabled: hapticsEnabled ?? $.model.hapticsEnabled,
        defaultMaxImageResolution:
          defaultMaxImageResolution ?? $.model.defaultMaxImageResolution,
        filenamePattern: filenamePattern ?? $.model.filenamePattern,
        tempCacheBytes: tempCacheBytes ?? $.model.tempCacheBytes,
        savedOutputsBytes: savedOutputsBytes ?? $.model.savedOutputsBytes,
        saveDirectoryUri,
        saveDirectoryLabel,
        exportDirectoryUri,
        errorMessage: null,
      }),

    SelectedTheme: ({ themeId }) => {
      if (themeId === $.model.themeId) {
        return $.model;
      }
      publishThemeId(themeId);
      return $.evolve({
        themeId,
        errorMessage: null,
        noticeMessage: null,
      }).run(SetThemeCommand.make({ themeId }));
    },

    UpdatedDisplayName: ({ value }) =>
      $.evolve({
        displayName: value,
        errorMessage: null,
      }).run(makeSaveSettingsCommand($.model, { displayName: value })),

    UpdatedWorkspaceLabel: ({ value }) =>
      $.evolve({
        workspaceLabel: value,
        errorMessage: null,
      }).run(makeSaveSettingsCommand($.model, { workspaceLabel: value })),

    SelectedDefaultQuality: ({ quality }) =>
      $.evolve({
        defaultCompressQuality: quality,
        errorMessage: null,
        noticeMessage: null,
      }).run(makeSaveSettingsCommand($.model, { defaultCompressQuality: quality })),

    SelectedDefaultPageSize: ({ pageSize }) =>
      $.evolve({
        defaultPdfPageSize: pageSize,
        errorMessage: null,
        noticeMessage: null,
      }).run(makeSaveSettingsCommand($.model, { defaultPdfPageSize: pageSize })),

    SelectedMaxImageResolution: ({ resolution }) =>
      $.evolve({
        defaultMaxImageResolution: resolution,
        errorMessage: null,
        noticeMessage: null,
      }).run(
        makeSaveSettingsCommand($.model, {
          defaultMaxImageResolution: resolution,
        }),
      ),

    SelectedFilenamePattern: ({ pattern }) =>
      $.evolve({
        filenamePattern: pattern,
        errorMessage: null,
        noticeMessage: null,
      }).run(makeSaveSettingsCommand($.model, { filenamePattern: pattern })),

    ToggledAutoDeleteTemp: ({ checked }) =>
      $.evolve({
        autoDeleteTempAfterShare: checked,
        errorMessage: null,
        noticeMessage: null,
      }).run(
        makeSaveSettingsCommand($.model, { autoDeleteTempAfterShare: checked }),
      ),

    ToggledHaptics: ({ checked }) => {
      publishHapticsEnabled(checked);
      return $.evolve({
        hapticsEnabled: checked,
        errorMessage: null,
        noticeMessage: null,
      }).run(makeSaveSettingsCommand($.model, { hapticsEnabled: checked }));
    },

    ToggledSettingsSection: ({ section }) =>
      $.evolve({
        expandedSection: $.model.expandedSection === section ? null : section,
      }),

    ClickedRefreshStorage: () =>
      $.evolve({ errorMessage: null }).run(LoadSettingsCommand.make()),

    RequestedClearCacheConfirm: () =>
      $.evolve({ confirmClearCacheVisible: true }),

    CancelledClearCacheConfirm: () =>
      $.evolve({ confirmClearCacheVisible: false }),

    ClickedClearTempCache: () =>
      $.evolve({
        confirmClearCacheVisible: false,
        errorMessage: null,
        noticeMessage: null,
      }).run(ClearTempCacheCommand.make()),

    SucceededClearTempCache: ({ freedBytes }) =>
      $.evolve({
        tempCacheBytes: 0,
        noticeMessage:
          freedBytes > 0
            ? `Cache Cleared · ${formatBytes(freedBytes)} freed`
            : "Cache Cleared",
        noticeRevision: $.model.noticeRevision + 1,
      }),

    ClickedClearSavedOutputs: () =>
      $.evolve({ errorMessage: null, noticeMessage: null }).run(
        ClearSavedOutputsCommand.make(),
      ),

    SucceededClearSavedOutputs: ({ freedBytes }) =>
      $.evolve({
        savedOutputsBytes: 0,
        noticeMessage:
          freedBytes > 0
            ? `Outputs Cleared · ${formatBytes(freedBytes)} freed`
            : "Outputs Cleared",
        noticeRevision: $.model.noticeRevision + 1,
      }),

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
        tempCacheBytes: 0,
        savedOutputsBytes: 0,
        noticeMessage:
          freedBytes > 0
            ? `Cache Cleared · ${formatBytes(freedBytes)} freed`
            : "Cache Cleared",
        noticeRevision: $.model.noticeRevision + 1,
      }),

    ClickedReplayWelcome: () => {
      replayOnboarding();
      return $.model;
    },

    ClickedEditProfile: () => {
      openAvatarPicker();
      return $.model;
    },

    ClickedOpenSupportUrl: ({ url }) => {
      void Linking.openURL(url).catch(() => {});
      return $.model;
    },

    DismissedNotice: () =>
      $.evolve({ errorMessage: null, noticeMessage: null }),
  }),
);
