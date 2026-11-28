import { Native } from "@effect/ui-native";
import { Schema } from "effect";
import { DEFAULT_LOCAL_SETTINGS } from "../../core/SettingsLayer";
import { formatBytes } from "../../theme/tokens";
import {
  LoadSettingsCommand,
  PurgeAllDataCommand,
  SaveSettingsCommand,
} from "./Settings.commands";
import {
  SettingsMessage,
  SettingsModel,
  type SettingsModelType,
} from "./Settings.schema";

const initialSettingsModel: SettingsModelType = {
  displayName: DEFAULT_LOCAL_SETTINGS.displayName,
  workspaceLabel: DEFAULT_LOCAL_SETTINGS.workspaceLabel,
  defaultCompressQuality: DEFAULT_LOCAL_SETTINGS.defaultCompressQuality,
  defaultPdfPageSize: DEFAULT_LOCAL_SETTINGS.defaultPdfPageSize,
  autoDeleteTempAfterShare: DEFAULT_LOCAL_SETTINGS.autoDeleteTempAfterShare,
  exportDirectoryUri: "documents/ukit-exports",
  errorMessage: null,
  noticeMessage: null,
};

export const SettingsDef = Native.component({
  name: "Settings",
  props: Schema.Struct({}),
  model: SettingsModel,
  message: SettingsMessage,
});

export const initSettings = SettingsDef.init(($) =>
  $.set(initialSettingsModel).run(LoadSettingsCommand.make()),
);

export const updateSettings = SettingsDef.update(($, message) =>
  SettingsMessage.match(message, {
    LoadedSettings: ({
      displayName,
      workspaceLabel,
      defaultCompressQuality,
      defaultPdfPageSize,
      autoDeleteTempAfterShare,
      exportDirectoryUri,
    }) =>
      $.evolve({
        displayName,
        workspaceLabel,
        defaultCompressQuality,
        defaultPdfPageSize,
        autoDeleteTempAfterShare,
        exportDirectoryUri,
        errorMessage: null,
      }),

    UpdatedDisplayName: ({ value }) => $.evolve({ displayName: value }),

    UpdatedWorkspaceLabel: ({ value }) => $.evolve({ workspaceLabel: value }),

    SelectedDefaultQuality: ({ quality }) =>
      $.evolve({
        defaultCompressQuality: quality,
        errorMessage: null,
        noticeMessage: null,
      }).run(
        SaveSettingsCommand.make({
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

    FailedSettings: ({ reason }) => $.evolve({ errorMessage: reason }),

    ClickedPurgeAll: () =>
      $.evolve({ errorMessage: null, noticeMessage: null }).run(
        PurgeAllDataCommand.make(),
      ),

    SucceededPurgeAll: ({ freedBytes }) =>
      $.evolve({
        noticeMessage:
          freedBytes > 0
            ? `Purged all history & cache (${formatBytes(freedBytes)} freed).`
            : "All local history & temp cache purged.",
      }),

    DismissedNotice: () =>
      $.evolve({ errorMessage: null, noticeMessage: null }),
  }),
);
