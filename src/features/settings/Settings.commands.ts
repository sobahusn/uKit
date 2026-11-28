import { Command } from "@effect/ui";
import { Effect, Schema } from "effect";
import { FileSystemService } from "../../core/FileSystemLayer";
import { HistoryService } from "../../core/HistoryLayer";
import { SettingsService } from "../../core/SettingsLayer";
import { PdfPageSizeSchema } from "../workspace/Workspace.schema";
import { SettingsMessage } from "./Settings.schema";

export class LoadSettingsCommand extends Command.Service<LoadSettingsCommand>()(
  "settings/LoadSettings",
  {
    success: SettingsMessage,
    mode: "switch",
  },
) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const settings = yield* SettingsService;
      return () =>
        Effect.all([settings.loadSettings, settings.getExportDirectoryUri]).pipe(
          Effect.match({
            onSuccess: ([prefs, exportDirectoryUri]) =>
              SettingsMessage.LoadedSettings({
                displayName: prefs.displayName,
                workspaceLabel: prefs.workspaceLabel,
                defaultCompressQuality: prefs.defaultCompressQuality,
                defaultPdfPageSize: prefs.defaultPdfPageSize,
                autoDeleteTempAfterShare: prefs.autoDeleteTempAfterShare,
                exportDirectoryUri,
              }),
            onFailure: (error) =>
              SettingsMessage.FailedSettings({ reason: error.message }),
          }),
        );
    }),
  );
}

export class SaveSettingsCommand extends Command.Service<SaveSettingsCommand>()(
  "settings/SaveSettings",
  {
    args: {
      displayName: Schema.String,
      workspaceLabel: Schema.String,
      defaultCompressQuality: Schema.Number,
      defaultPdfPageSize: PdfPageSizeSchema,
      autoDeleteTempAfterShare: Schema.Boolean,
    },
    success: SettingsMessage,
    mode: "switch",
  },
) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const settings = yield* SettingsService;
      return (args) =>
        settings.saveSettings(args).pipe(
          Effect.match({
            onSuccess: () => SettingsMessage.SucceededSaveSettings(),
            onFailure: (error) =>
              SettingsMessage.FailedSettings({ reason: error.message }),
          }),
        );
    }),
  );
}

export class PurgeAllDataCommand extends Command.Service<PurgeAllDataCommand>()(
  "settings/PurgeAllData",
  {
    success: SettingsMessage,
  },
) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const fs = yield* FileSystemService;
      const history = yield* HistoryService;
      return () =>
        Effect.gen(function* () {
          const cleanup = yield* fs.clearCache;
          yield* history.clearAllEntries;
          return cleanup.freedBytes;
        }).pipe(
          Effect.match({
            onSuccess: (freedBytes) =>
              SettingsMessage.SucceededPurgeAll({ freedBytes }),
            onFailure: (error) =>
              SettingsMessage.FailedSettings({ reason: error.message }),
          }),
        );
    }),
  );
}
