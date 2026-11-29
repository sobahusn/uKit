import { Context, Effect, Layer, Queue, Stream } from "effect";
import { File, Paths } from "expo-file-system";
import { THEME_IDS, type ThemeId } from "../theme/themes";
import { FileSystemError, FileSystemService } from "./FileSystemLayer";

export type DefaultPdfPageSize = "Fit" | "A4" | "Letter";

export interface LocalSettings {
  readonly themeId: ThemeId;
  readonly displayName: string;
  readonly workspaceLabel: string;
  readonly defaultCompressQuality: number;
  readonly defaultPdfPageSize: DefaultPdfPageSize;
  readonly autoDeleteTempAfterShare: boolean;
  readonly saveDirectoryUri: string | null;
  readonly saveDirectoryLabel: string | null;
}

export const DEFAULT_LOCAL_SETTINGS: LocalSettings = {
  themeId: "charcoal",
  displayName: "Local Operator",
  workspaceLabel: "On-Device Workspace",
  defaultCompressQuality: 70,
  defaultPdfPageSize: "A4",
  autoDeleteTempAfterShare: false,
  saveDirectoryUri: null,
  saveDirectoryLabel: null,
};

let activeThemeId: ThemeId = DEFAULT_LOCAL_SETTINGS.themeId;
const themeListeners = new Set<(themeId: ThemeId) => void>();

export function getCurrentThemeId(): ThemeId {
  return activeThemeId;
}

export function subscribeTheme(listener: (themeId: ThemeId) => void): () => void {
  themeListeners.add(listener);
  return () => {
    themeListeners.delete(listener);
  };
}

export function publishThemeId(nextThemeId: ThemeId): void {
  if (activeThemeId === nextThemeId) {
    return;
  }
  activeThemeId = nextThemeId;
  for (const listener of themeListeners) {
    listener(nextThemeId);
  }
}

export const themeChangesStream: Stream.Stream<ThemeId> = Stream.callback<ThemeId>(
  (queue) =>
    Effect.sync(() => {
      const unsubscribe = subscribeTheme((nextThemeId) => {
        Queue.offerUnsafe(queue, nextThemeId);
      });
      return Effect.sync(unsubscribe);
    }),
);

export interface SettingsServiceShape {
  readonly loadSettings: Effect.Effect<LocalSettings, FileSystemError>;
  readonly saveSettings: (
    next: LocalSettings,
  ) => Effect.Effect<LocalSettings, FileSystemError>;
  readonly setTheme: (themeId: ThemeId) => Effect.Effect<LocalSettings, FileSystemError>;
  readonly setSaveDirectory: (
    uri: string | null,
    label: string | null,
  ) => Effect.Effect<LocalSettings, FileSystemError>;
  readonly getExportDirectoryUri: Effect.Effect<string, never>;
}

export class SettingsService extends Context.Service<
  SettingsService,
  SettingsServiceShape
>()("@ukit/core/SettingsService") {}

const SETTINGS_FILE_NAME = "ukit-settings.json";

function getSettingsFileUri(): string {
  return new File(Paths.document, SETTINGS_FILE_NAME).uri;
}

function isValidThemeId(value: unknown): value is ThemeId {
  return typeof value === "string" && (THEME_IDS as readonly string[]).includes(value);
}

function normalizeSettings(raw: unknown): LocalSettings {
  if (typeof raw !== "object" || raw === null) {
    return DEFAULT_LOCAL_SETTINGS;
  }
  const record = raw as Record<string, unknown>;
  const quality =
    typeof record.defaultCompressQuality === "number" &&
    Number.isFinite(record.defaultCompressQuality)
      ? Math.min(95, Math.max(10, Math.round(record.defaultCompressQuality)))
      : DEFAULT_LOCAL_SETTINGS.defaultCompressQuality;

  const pageSize =
    record.defaultPdfPageSize === "Fit" ||
    record.defaultPdfPageSize === "A4" ||
    record.defaultPdfPageSize === "Letter"
      ? record.defaultPdfPageSize
      : DEFAULT_LOCAL_SETTINGS.defaultPdfPageSize;

  return {
    themeId: isValidThemeId(record.themeId)
      ? record.themeId
      : DEFAULT_LOCAL_SETTINGS.themeId,
    displayName:
      typeof record.displayName === "string" && record.displayName.trim().length > 0
        ? record.displayName
        : DEFAULT_LOCAL_SETTINGS.displayName,
    workspaceLabel:
      typeof record.workspaceLabel === "string" &&
      record.workspaceLabel.trim().length > 0
        ? record.workspaceLabel
        : DEFAULT_LOCAL_SETTINGS.workspaceLabel,
    defaultCompressQuality: quality,
    defaultPdfPageSize: pageSize,
    autoDeleteTempAfterShare:
      typeof record.autoDeleteTempAfterShare === "boolean"
        ? record.autoDeleteTempAfterShare
        : DEFAULT_LOCAL_SETTINGS.autoDeleteTempAfterShare,
    saveDirectoryUri:
      typeof record.saveDirectoryUri === "string" &&
      record.saveDirectoryUri.trim().length > 0
        ? record.saveDirectoryUri
        : null,
    saveDirectoryLabel:
      typeof record.saveDirectoryLabel === "string" &&
      record.saveDirectoryLabel.trim().length > 0
        ? record.saveDirectoryLabel
        : null,
  };
}

export const SettingsLive: Layer.Layer<
  SettingsService,
  never,
  FileSystemService
> = Layer.effect(
  SettingsService,
  Effect.gen(function* () {
    const fs = yield* FileSystemService;

    const loadSettings: Effect.Effect<LocalSettings, FileSystemError> =
      Effect.gen(function* () {
        const uri = getSettingsFileUri();
        const exists = yield* Effect.try({
          try: () => new File(uri).exists,
          catch: (cause) =>
            new FileSystemError({
              operation: "loadSettings",
              uri,
              message: "Failed to inspect local settings file",
              cause,
            }),
        });
        if (!exists) {
          publishThemeId(DEFAULT_LOCAL_SETTINGS.themeId);
          return DEFAULT_LOCAL_SETTINGS;
        }
        const rawText = yield* fs.readText(uri);
        try {
          const parsed = normalizeSettings(JSON.parse(rawText));
          publishThemeId(parsed.themeId);
          return parsed;
        } catch {
          publishThemeId(DEFAULT_LOCAL_SETTINGS.themeId);
          return DEFAULT_LOCAL_SETTINGS;
        }
      });

    const saveSettings = (next: LocalSettings) =>
      Effect.gen(function* () {
        const normalized = normalizeSettings(next);
        yield* fs.writeText(getSettingsFileUri(), JSON.stringify(normalized));
        publishThemeId(normalized.themeId);
        return normalized;
      });

    return {
      loadSettings,
      saveSettings,
      setTheme: (themeId) =>
        Effect.gen(function* () {
          publishThemeId(themeId);
          const current = yield* loadSettings.pipe(
            Effect.catch(() => Effect.succeed(DEFAULT_LOCAL_SETTINGS)),
          );
          return yield* saveSettings({
            ...current,
            themeId,
          });
        }),
      setSaveDirectory: (saveDirectoryUri, saveDirectoryLabel) =>
        Effect.gen(function* () {
          const current = yield* loadSettings.pipe(
            Effect.catch(() => Effect.succeed(DEFAULT_LOCAL_SETTINGS)),
          );
          return yield* saveSettings({
            ...current,
            saveDirectoryUri,
            saveDirectoryLabel,
          });
        }),
      getExportDirectoryUri: Effect.gen(function* () {
        const current = yield* loadSettings.pipe(
          Effect.catch(() => Effect.succeed(DEFAULT_LOCAL_SETTINGS)),
        );
        return (
          current.saveDirectoryUri ??
          new File(Paths.document, "ukit-exports").uri
        );
      }),
    };
  }),
);
