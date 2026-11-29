import { Context, Effect, Layer, Queue, Stream } from "effect";
import { File, Paths } from "expo-file-system";
import { THEME_IDS, type ThemeId } from "../theme/themes";
import { FileSystemError, FileSystemService } from "./FileSystemLayer";

export type DefaultPdfPageSize = "Fit" | "A4" | "Letter";
export type DefaultMaxImageResolution = "original" | "2048" | "1080";
export type FilenamePrefixPattern = "original" | "ukit" | "date";

export interface LocalSettings {
  readonly themeId: ThemeId;
  readonly displayName: string;
  readonly workspaceLabel: string;
  readonly defaultCompressQuality: number;
  readonly defaultPdfPageSize: DefaultPdfPageSize;
  readonly autoDeleteTempAfterShare: boolean;
  readonly hapticsEnabled: boolean;
  readonly defaultMaxImageResolution: DefaultMaxImageResolution;
  readonly filenamePattern: FilenamePrefixPattern;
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
  hapticsEnabled: true,
  defaultMaxImageResolution: "original",
  filenamePattern: "original",
  saveDirectoryUri: null,
  saveDirectoryLabel: null,
};

let activeThemeId: ThemeId = DEFAULT_LOCAL_SETTINGS.themeId;
let previousThemeId: ThemeId = DEFAULT_LOCAL_SETTINGS.themeId;
let activeHapticsEnabled: boolean = DEFAULT_LOCAL_SETTINGS.hapticsEnabled;
const themeListeners = new Set<(themeId: ThemeId) => void>();

export function getPreviousThemeId(): ThemeId {
  return previousThemeId;
}

export function getHapticsEnabled(): boolean {
  return activeHapticsEnabled;
}

export function publishHapticsEnabled(enabled: boolean): void {
  activeHapticsEnabled = enabled;
}

export function resolveMaxDimensionPixels(
  resolution: DefaultMaxImageResolution | undefined,
): number | undefined {
  switch (resolution) {
    case "2048":
      return 2048;
    case "1080":
      return 1080;
    case "original":
    case undefined:
      return undefined;
  }
}

export function formatBaseFilenameWithPattern(
  baseName: string,
  pattern: FilenamePrefixPattern | undefined,
  now: Date = new Date(),
): string {
  const clean = baseName.trim();
  if (clean.length === 0 || !pattern || pattern === "original") {
    return clean;
  }
  if (pattern === "ukit") {
    if (/^uKit_/i.test(clean)) {
      return `uKit_${clean.slice(5)}`;
    }
    if (/^ukit-/i.test(clean)) {
      return `uKit_${clean.slice(5)}`;
    }
    return `uKit_${clean}`;
  }
  const yyyy = String(now.getFullYear());
  const mm = String(now.getMonth() + 1).padStart(2, "0");
  const dd = String(now.getDate()).padStart(2, "0");
  const datePrefix = `${yyyy}-${mm}-${dd}_`;
  if (clean.startsWith(datePrefix)) {
    return clean;
  }
  return `${datePrefix}${clean}`;
}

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
  previousThemeId = activeThemeId;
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

  const defaultMaxImageResolution: DefaultMaxImageResolution =
    record.defaultMaxImageResolution === "2048" ||
    record.defaultMaxImageResolution === "1080" ||
    record.defaultMaxImageResolution === "original"
      ? record.defaultMaxImageResolution
      : DEFAULT_LOCAL_SETTINGS.defaultMaxImageResolution;

  const filenamePattern: FilenamePrefixPattern =
    record.filenamePattern === "ukit" ||
    record.filenamePattern === "date" ||
    record.filenamePattern === "original"
      ? record.filenamePattern
      : DEFAULT_LOCAL_SETTINGS.filenamePattern;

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
    hapticsEnabled:
      typeof record.hapticsEnabled === "boolean"
        ? record.hapticsEnabled
        : DEFAULT_LOCAL_SETTINGS.hapticsEnabled,
    defaultMaxImageResolution,
    filenamePattern,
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
          publishHapticsEnabled(DEFAULT_LOCAL_SETTINGS.hapticsEnabled);
          return DEFAULT_LOCAL_SETTINGS;
        }
        const rawText = yield* fs.readText(uri);
        try {
          const parsed = normalizeSettings(JSON.parse(rawText));
          publishThemeId(parsed.themeId);
          publishHapticsEnabled(parsed.hapticsEnabled);
          return parsed;
        } catch {
          publishThemeId(DEFAULT_LOCAL_SETTINGS.themeId);
          publishHapticsEnabled(DEFAULT_LOCAL_SETTINGS.hapticsEnabled);
          return DEFAULT_LOCAL_SETTINGS;
        }
      });

    const saveSettings = (next: LocalSettings) =>
      Effect.gen(function* () {
        const normalized = normalizeSettings(next);
        yield* fs.writeText(getSettingsFileUri(), JSON.stringify(normalized));
        publishThemeId(normalized.themeId);
        publishHapticsEnabled(normalized.hapticsEnabled);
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
