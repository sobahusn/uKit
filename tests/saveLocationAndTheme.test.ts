import { Effect, Layer } from "effect";
import { describe, expect, it, vi } from "vitest";

vi.mock("react-native", () => ({
  Platform: {
    OS: "android",
    select: (obj: Record<string, unknown>) => obj.android ?? obj.default,
  },
}));

let mockSettingsText = JSON.stringify({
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
});

vi.mock("expo-file-system", () => ({
  Directory: class {},
  File: class {
    readonly uri: string;
    readonly exists = true;
    constructor(...parts: unknown[]) {
      const joined = parts
        .map((p) =>
          typeof p === "string"
            ? p
            : typeof p === "object" && p !== null && "uri" in p
              ? String((p as { uri: string }).uri)
              : "",
        )
        .filter((s) => s.length > 0)
        .join("/");
      this.uri = joined;
    }
  },
  Paths: {
    document: "file:///docs",
    cache: "file:///cache",
  },
}));

vi.mock("expo-file-system/legacy", () => ({
  StorageAccessFramework: {},
}));

vi.mock("expo-sharing", () => ({
  isAvailableAsync: async () => false,
  shareAsync: async () => {},
}));

import {
  FileSystemService,
  type FileSystemServiceShape,
} from "../src/core/FileSystemLayer";
import {
  getCurrentThemeId,
  publishThemeId,
  SettingsLive,
  SettingsService,
  subscribeTheme,
} from "../src/core/SettingsLayer";
import {
  DEFAULT_EXPORT_SUBDIR,
  DEFAULT_SAVE_DIRECTORY_LABEL,
  ensureSafUkitSubdirectory,
  formatSaveDirectoryLabel,
  isRootDownloadsSafUri,
  isUkitSubdirSafUri,
} from "../src/core/storage/saveLocation";

describe("saveLocation (Downloads/ukit)", () => {
  it("formats default, Download/ukit, and custom SAF URIs cleanly", () => {
    expect(formatSaveDirectoryLabel(null)).toBe(DEFAULT_SAVE_DIRECTORY_LABEL);
    expect(formatSaveDirectoryLabel("")).toBe("Downloads/ukit");
    expect(
      formatSaveDirectoryLabel(
        "content://com.android.externalstorage.documents/tree/primary%3ADownload%2Fukit",
      ),
    ).toBe("Downloads/ukit");
    expect(
      formatSaveDirectoryLabel(
        "content://com.android.externalstorage.documents/tree/primary%3ADownload",
      ),
    ).toBe("Downloads");
    expect(
      formatSaveDirectoryLabel(
        "content://com.android.externalstorage.documents/tree/primary%3ADocuments%2FWork",
      ),
    ).toBe("Documents/Work");
  });

  it("identifies root Downloads SAF URIs and resolves or creates ukit subfolder", async () => {
    const rootDownloadUri =
      "content://com.android.externalstorage.documents/tree/primary%3ADownload";
    const existingUkitUri =
      "content://com.android.externalstorage.documents/tree/primary%3ADownload/document/primary%3ADownload%2Fukit";

    expect(isRootDownloadsSafUri(rootDownloadUri)).toBe(true);
    expect(isRootDownloadsSafUri(existingUkitUri)).toBe(false);
    expect(isUkitSubdirSafUri(existingUkitUri)).toBe(true);

    // Case 1: ukit subfolder already exists
    const makeExisting = vi.fn(async () => "should-not-be-called");
    const resolvedExisting = await ensureSafUkitSubdirectory(rootDownloadUri, {
      readDirectoryAsync: async () => [existingUkitUri],
      makeDirectoryAsync: makeExisting,
    });
    expect(resolvedExisting).toBe(existingUkitUri);
    expect(makeExisting).not.toHaveBeenCalled();

    // Case 2: ukit subfolder does not exist -> creates it
    const createdUkitUri = `${rootDownloadUri}%2F${DEFAULT_EXPORT_SUBDIR}`;
    const makeCreated = vi.fn(async () => createdUkitUri);
    const resolvedCreated = await ensureSafUkitSubdirectory(rootDownloadUri, {
      readDirectoryAsync: async () => [],
      makeDirectoryAsync: makeCreated,
    });
    expect(resolvedCreated).toBe(createdUkitUri);
    expect(makeCreated).toHaveBeenCalledWith(
      rootDownloadUri,
      DEFAULT_EXPORT_SUBDIR,
    );

    // Case 3: custom folder -> returned unchanged
    const customUri =
      "content://com.android.externalstorage.documents/tree/primary%3ADocuments%2FWork";
    const makeCustom = vi.fn(async () => "unused");
    const resolvedCustom = await ensureSafUkitSubdirectory(customUri, {
      readDirectoryAsync: async () => [],
      makeDirectoryAsync: makeCustom,
    });
    expect(resolvedCustom).toBe(customUri);
    expect(makeCustom).not.toHaveBeenCalled();
  });
});

describe("non-reentrant theme persistence", () => {
  it("applies theme synchronously without bouncing back to stale disk theme", async () => {
    publishThemeId("charcoal");
    const observedThemes: string[] = [];
    const unsubscribe = subscribeTheme((themeId) => {
      observedThemes.push(themeId);
    });

    const mockFs: FileSystemServiceShape = {
      ensureWorkDir: Effect.succeed("file:///cache/ukit"),
      createTempFileUri: (name) => Effect.succeed(`file:///cache/ukit/${name}`),
      readBytes: () => Effect.succeed(new Uint8Array()),
      readText: () => Effect.succeed(mockSettingsText),
      readBase64: () => Effect.succeed(""),
      writeBytes: (uri) => Effect.succeed(uri),
      writeText: (uri, content) =>
        Effect.sync(() => {
          mockSettingsText = content;
          return uri;
        }),
      copyFile: (_source, target) => Effect.succeed(target),
      pickDownloadDirectory: Effect.succeed(null),
      saveToDevice: () =>
        Effect.succeed({ uri: "file:///docs/ukit/out.pdf", size: 1, fileName: "out.pdf" }),
      saveToDocuments: () =>
        Effect.succeed({ uri: "file:///docs/ukit/out.pdf", size: 1, fileName: "out.pdf" }),
      getFileSize: () => Effect.succeed(1),
      deleteFile: () => Effect.void,
      getCacheSize: Effect.succeed(0),
      clearCache: Effect.succeed({ deletedFiles: 0, freedBytes: 0 }),
      getExportsSize: Effect.succeed(0),
      clearExports: Effect.succeed({ deletedFiles: 0, freedBytes: 0 }),
      shareFile: () => Effect.void,
    };

    const layer = SettingsLive.pipe(
      Layer.provide(Layer.succeed(FileSystemService, mockFs)),
    );

    try {
      const updated = await Effect.gen(function* () {
        const settings = yield* SettingsService;
        // Simulate immediate UI-side synchronous update followed by persistence
        publishThemeId("sage-forest");
        publishThemeId("sage-forest"); // duplicate tap ignored
        return yield* settings.setTheme("sage-forest");
      }).pipe(Effect.provide(layer), Effect.runPromise);

      expect(updated.themeId).toBe("sage-forest");
      expect(getCurrentThemeId()).toBe("sage-forest");
      expect(observedThemes).toEqual(["sage-forest"]);
      expect(JSON.parse(mockSettingsText).themeId).toBe("sage-forest");
    } finally {
      unsubscribe();
    }
  });
});
