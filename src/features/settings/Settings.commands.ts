import { Command } from "@effect/ui";
import { Effect, Schema } from "effect";
import { AuthService } from "../../core/AuthLayer";
import { FileSystemService } from "../../core/FileSystemLayer";
import { HistoryService } from "../../core/HistoryLayer";
import { DEFAULT_LOCAL_SETTINGS, SettingsService } from "../../core/SettingsLayer";
import { ThemeIdSchema } from "../../theme/themes";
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
      const auth = yield* AuthService;
      return () =>
        Effect.gen(function* () {
          const prefs = yield* settings.loadSettings.pipe(
            Effect.orElseSucceed(() => DEFAULT_LOCAL_SETTINGS),
          );
          const exportDirectoryUri = yield* settings.getExportDirectoryUri;
          const authUser = yield* auth.getSession.pipe(
            Effect.orElseSucceed(() => null),
          );
          return SettingsMessage.LoadedSettings({
            themeId: prefs.themeId,
            authUser,
            displayName: prefs.displayName,
            workspaceLabel: prefs.workspaceLabel,
            defaultCompressQuality: prefs.defaultCompressQuality,
            defaultPdfPageSize: prefs.defaultPdfPageSize,
            autoDeleteTempAfterShare: prefs.autoDeleteTempAfterShare,
            saveDirectoryUri: prefs.saveDirectoryUri,
            saveDirectoryLabel: prefs.saveDirectoryLabel,
            exportDirectoryUri,
          });
        });
    }),
  );
}

export class SaveSettingsCommand extends Command.Service<SaveSettingsCommand>()(
  "settings/SaveSettings",
  {
    args: {
      themeId: ThemeIdSchema,
      displayName: Schema.String,
      workspaceLabel: Schema.String,
      defaultCompressQuality: Schema.Number,
      defaultPdfPageSize: PdfPageSizeSchema,
      autoDeleteTempAfterShare: Schema.Boolean,
      saveDirectoryUri: Schema.NullOr(Schema.String),
      saveDirectoryLabel: Schema.NullOr(Schema.String),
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

export class SetThemeCommand extends Command.Service<SetThemeCommand>()(
  "settings/SetTheme",
  {
    args: { themeId: ThemeIdSchema },
    success: SettingsMessage,
    mode: "switch",
  },
) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const settings = yield* SettingsService;
      return ({ themeId }) =>
        settings.setTheme(themeId).pipe(
          Effect.match({
            onSuccess: () => SettingsMessage.SucceededSaveSettings(),
            onFailure: (error) =>
              SettingsMessage.FailedSettings({ reason: error.message }),
          }),
        );
    }),
  );
}

export class SignInGoogleCommand extends Command.Service<SignInGoogleCommand>()(
  "settings/SignInGoogle",
  {
    success: SettingsMessage,
  },
) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const auth = yield* AuthService;
      return () =>
        auth.signInWithGoogle.pipe(
          Effect.match({
            onSuccess: (user) => SettingsMessage.SucceededSignIn({ user }),
            onFailure: (error) =>
              SettingsMessage.FailedSettings({ reason: error.message }),
          }),
        );
    }),
  );
}

export class SignInGithubCommand extends Command.Service<SignInGithubCommand>()(
  "settings/SignInGithub",
  {
    success: SettingsMessage,
  },
) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const auth = yield* AuthService;
      return () =>
        auth.signInWithGithub.pipe(
          Effect.match({
            onSuccess: (user) => SettingsMessage.SucceededSignIn({ user }),
            onFailure: (error) =>
              SettingsMessage.FailedSettings({ reason: error.message }),
          }),
        );
    }),
  );
}

export class SignOutCommand extends Command.Service<SignOutCommand>()(
  "settings/SignOut",
  {
    success: SettingsMessage,
  },
) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const auth = yield* AuthService;
      return () =>
        auth.signOut.pipe(
          Effect.match({
            onSuccess: () => SettingsMessage.SucceededSignOut(),
            onFailure: (error) =>
              SettingsMessage.FailedSettings({ reason: error.message }),
          }),
        );
    }),
  );
}

export class PickSaveDirectoryCommand extends Command.Service<PickSaveDirectoryCommand>()(
  "settings/PickSaveDirectory",
  {
    success: SettingsMessage,
  },
) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const fs = yield* FileSystemService;
      const settings = yield* SettingsService;
      return () =>
        Effect.gen(function* () {
          const picked = yield* fs.pickDownloadDirectory;
          if (picked === null) {
            const current = yield* settings.loadSettings.pipe(
              Effect.orElseSucceed(() => DEFAULT_LOCAL_SETTINGS),
            );
            const exportDirectoryUri = yield* settings.getExportDirectoryUri;
            return SettingsMessage.SucceededUpdateSaveDirectory({
              saveDirectoryUri: current.saveDirectoryUri,
              saveDirectoryLabel: current.saveDirectoryLabel,
              exportDirectoryUri,
            });
          }
          const updated = yield* settings.setSaveDirectory(
            picked.uri,
            picked.label,
          );
          const exportDirectoryUri = yield* settings.getExportDirectoryUri;
          return SettingsMessage.SucceededUpdateSaveDirectory({
            saveDirectoryUri: updated.saveDirectoryUri,
            saveDirectoryLabel: updated.saveDirectoryLabel,
            exportDirectoryUri,
          });
        }).pipe(
          Effect.catch((error) =>
            Effect.succeed(
              SettingsMessage.FailedSettings({ reason: error.message }),
            ),
          ),
        );
    }),
  );
}

export class ResetSaveDirectoryCommand extends Command.Service<ResetSaveDirectoryCommand>()(
  "settings/ResetSaveDirectory",
  {
    success: SettingsMessage,
  },
) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const settings = yield* SettingsService;
      return () =>
        Effect.gen(function* () {
          const updated = yield* settings.setSaveDirectory(null, null);
          const exportDirectoryUri = yield* settings.getExportDirectoryUri;
          return SettingsMessage.SucceededUpdateSaveDirectory({
            saveDirectoryUri: updated.saveDirectoryUri,
            saveDirectoryLabel: updated.saveDirectoryLabel,
            exportDirectoryUri,
          });
        }).pipe(
          Effect.catch((error) =>
            Effect.succeed(
              SettingsMessage.FailedSettings({ reason: error.message }),
            ),
          ),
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
