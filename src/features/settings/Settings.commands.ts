import { Command } from "@effect/ui";
import { Effect, Schema } from "effect";
import { AuthService } from "../../core/AuthLayer";
import { FileSystemService } from "../../core/FileSystemLayer";
import { HistoryService } from "../../core/HistoryLayer";
import { DEFAULT_LOCAL_SETTINGS, SettingsService } from "../../core/SettingsLayer";
import { ThemeIdSchema } from "../../theme/themes";
import { PdfPageSizeSchema } from "../workspace/Workspace.schema";
import {
  FilenamePatternSchema,
  MaxImageResolutionSchema,
  SettingsMessage,
} from "./Settings.schema";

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
      const fs = yield* FileSystemService;
      const history = yield* HistoryService;
      return () =>
        Effect.gen(function* () {
          const prefs = yield* settings.loadSettings.pipe(
            Effect.orElseSucceed(() => DEFAULT_LOCAL_SETTINGS),
          );
          const exportDirectoryUri = yield* settings.getExportDirectoryUri;
          const authUser = yield* auth.getSession.pipe(
            Effect.orElseSucceed(() => null),
          );
          const tempCacheBytes = yield* fs.getCacheSize.pipe(
            Effect.orElseSucceed(() => 0),
          );
          const exportsBytes = yield* fs.getExportsSize.pipe(
            Effect.orElseSucceed(() => 0),
          );
          const historyBytes = yield* history.listEntries.pipe(
            Effect.map((entries) =>
              entries.reduce((sum, entry) => sum + Math.max(0, entry.size), 0),
            ),
            Effect.orElseSucceed(() => 0),
          );
          return SettingsMessage.LoadedSettings({
            themeId: prefs.themeId,
            authUser,
            displayName: prefs.displayName,
            workspaceLabel: prefs.workspaceLabel,
            defaultCompressQuality: prefs.defaultCompressQuality,
            defaultPdfPageSize: prefs.defaultPdfPageSize,
            autoDeleteTempAfterShare: prefs.autoDeleteTempAfterShare,
            hapticsEnabled: prefs.hapticsEnabled,
            defaultMaxImageResolution: prefs.defaultMaxImageResolution,
            filenamePattern: prefs.filenamePattern,
            tempCacheBytes,
            savedOutputsBytes: Math.max(exportsBytes, historyBytes),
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
      hapticsEnabled: Schema.optional(Schema.Boolean),
      defaultMaxImageResolution: Schema.optional(MaxImageResolutionSchema),
      filenamePattern: Schema.optional(FilenamePatternSchema),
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
        settings
          .saveSettings({
            themeId: args.themeId,
            displayName: args.displayName,
            workspaceLabel: args.workspaceLabel,
            defaultCompressQuality: args.defaultCompressQuality,
            defaultPdfPageSize: args.defaultPdfPageSize,
            autoDeleteTempAfterShare: args.autoDeleteTempAfterShare,
            hapticsEnabled:
              args.hapticsEnabled ?? DEFAULT_LOCAL_SETTINGS.hapticsEnabled,
            defaultMaxImageResolution:
              args.defaultMaxImageResolution ??
              DEFAULT_LOCAL_SETTINGS.defaultMaxImageResolution,
            filenamePattern:
              args.filenamePattern ?? DEFAULT_LOCAL_SETTINGS.filenamePattern,
            saveDirectoryUri: args.saveDirectoryUri,
            saveDirectoryLabel: args.saveDirectoryLabel,
          })
          .pipe(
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

export class ClearTempCacheCommand extends Command.Service<ClearTempCacheCommand>()(
  "settings/ClearTempCache",
  {
    success: SettingsMessage,
  },
) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const fs = yield* FileSystemService;
      return () =>
        fs.clearCache.pipe(
          Effect.match({
            onSuccess: (cleanup) =>
              SettingsMessage.SucceededClearTempCache({
                freedBytes: cleanup.freedBytes,
              }),
            onFailure: (error) =>
              SettingsMessage.FailedSettings({ reason: error.message }),
          }),
        );
    }),
  );
}

export class ClearSavedOutputsCommand extends Command.Service<ClearSavedOutputsCommand>()(
  "settings/ClearSavedOutputs",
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
          const entries = yield* history.listEntries.pipe(
            Effect.orElseSucceed(() => []),
          );
          const trackedBytes = entries.reduce(
            (sum, item) => sum + Math.max(0, item.size),
            0,
          );
          const cleanup = yield* fs.clearExports;
          yield* history.clearAllEntries;
          return Math.max(cleanup.freedBytes, trackedBytes);
        }).pipe(
          Effect.match({
            onSuccess: (freedBytes) =>
              SettingsMessage.SucceededClearSavedOutputs({ freedBytes }),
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
          const cacheCleanup = yield* fs.clearCache;
          const exportsCleanup = yield* fs.clearExports;
          yield* history.clearAllEntries;
          return cacheCleanup.freedBytes + exportsCleanup.freedBytes;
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
