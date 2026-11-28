import { Context, Effect, Layer } from "effect";
import { File, Paths } from "expo-file-system";
import { FileSystemError, FileSystemService } from "./FileSystemLayer";

export type DefaultPdfPageSize = "Fit" | "A4" | "Letter";

export interface LocalSettings {
  readonly displayName: string;
  readonly workspaceLabel: string;
  readonly defaultCompressQuality: number;
  readonly defaultPdfPageSize: DefaultPdfPageSize;
  readonly autoDeleteTempAfterShare: boolean;
}

export const DEFAULT_LOCAL_SETTINGS: LocalSettings = {
  displayName: "Local Operator",
  workspaceLabel: "On-Device Workspace",
  defaultCompressQuality: 70,
  defaultPdfPageSize: "A4",
  autoDeleteTempAfterShare: false,
};

export interface SettingsServiceShape {
  readonly loadSettings: Effect.Effect<LocalSettings, FileSystemError>;
  readonly saveSettings: (
    next: LocalSettings,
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
              message: "Failed to check settings file existence",
              cause,
            }),
        });
        if (!exists) {
          return DEFAULT_LOCAL_SETTINGS;
        }
        const rawText = yield* fs.readText(uri);
        try {
          return normalizeSettings(JSON.parse(rawText));
        } catch {
          return DEFAULT_LOCAL_SETTINGS;
        }
      });

    return {
      loadSettings,
      saveSettings: (next) =>
        Effect.gen(function* () {
          const normalized = normalizeSettings(next);
          yield* fs.writeText(
            getSettingsFileUri(),
            JSON.stringify(normalized),
          );
          return normalized;
        }),
      getExportDirectoryUri: Effect.sync(
        () => new File(Paths.document, "ukit-exports").uri,
      ),
    };
  }),
);
