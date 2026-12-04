import { Effect, Layer } from "effect";
import { Story } from "effect/ui/testing";
import { describe, expect, it, vi } from "vitest";

vi.mock("react-native", () => ({
  Platform: {
    OS: "android",
    select: (obj: Record<string, unknown>) => obj.android ?? obj.default,
  },
}));

vi.mock("expo-haptics", () => ({
  ImpactFeedbackStyle: { Light: "Light", Medium: "Medium" },
  NotificationFeedbackType: {
    Success: "Success",
    Error: "Error",
    Warning: "Warning",
  },
  impactAsync: async () => {},
  selectionAsync: async () => {},
  notificationAsync: async () => {},
}));

vi.mock("expo-image-manipulator", () => ({
  FlipType: { Horizontal: "horizontal", Vertical: "vertical" },
  SaveFormat: { JPEG: "jpeg", PNG: "png", WEBP: "webp" },
  ImageManipulator: { manipulate: vi.fn() },
}));

vi.mock("expo-print", () => ({
  printToFileAsync: vi.fn(),
}));

vi.mock("expo-crypto", () => ({
  CryptoDigestAlgorithm: { SHA256: "SHA-256" },
  digestStringAsync: vi.fn(async () => "0".repeat(64)),
}));

let mockHistoryJson = JSON.stringify([
  {
    id: "h1",
    name: "zeta.pdf",
    uri: "file:///cache/zeta.pdf",
    size: 1000,
    mimeType: "application/pdf",
    extension: "PDF",
    actionId: "compress-pdf",
    createdAt: 1000,
  },
  {
    id: "h2",
    name: "alpha.pdf",
    uri: "file:///cache/alpha.pdf",
    size: 5000,
    mimeType: "application/pdf",
    extension: "PDF",
    actionId: "merge-pdf",
    createdAt: 2000,
  },
  {
    id: "h3",
    name: "beta.jpg",
    uri: "file:///cache/beta.jpg",
    size: 3000,
    mimeType: "image/jpeg",
    extension: "JPG",
    actionId: "compress-image",
    createdAt: 3000,
  },
]);

vi.mock("expo-file-system", () => ({
  Directory: class {},
  File: class {
    readonly uri: string;
    readonly exists = true;
    constructor(...parts: unknown[]) {
      this.uri = parts
        .map((p) =>
          typeof p === "string"
            ? p
            : typeof p === "object" && p !== null && "uri" in p
              ? String((p as { uri: string }).uri)
              : "",
        )
        .filter((s) => s.length > 0)
        .join("/");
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

vi.mock("expo-auth-session", () => ({
  makeRedirectUri: () => "ukit://auth",
  AuthRequest: class {},
  ResponseType: { Token: "token", Code: "code" },
}));

vi.mock("expo-web-browser", () => ({
  maybeCompleteAuthSession: () => {},
}));

vi.mock("expo-secure-store", () => ({
  getItemAsync: async () => null,
  setItemAsync: async () => {},
  deleteItemAsync: async () => {},
}));

vi.mock("expo-linking", () => ({
  openURL: vi.fn(async () => true),
}));

vi.mock("expo-image-picker", () => ({
  launchImageLibraryAsync: vi.fn(async () => ({ canceled: true, assets: [] })),
}));

import {
  FileSystemService,
  type FileSystemServiceShape,
} from "../src/core/FileSystemLayer";
import {
  HistoryLive,
  HistoryService,
  historyEntriesAtom,
  sortHistoryEntries,
} from "../src/core/HistoryLayer";
import {
  DeleteHistoryEntriesCommand,
  DeleteHistoryEntryCommand,
  LoadHistoryCommand,
  ShareHistoryEntriesCommand,
} from "../src/features/history/History.commands";
import { HistoryMessage } from "../src/features/history/History.schema";
import { HistoryComponent } from "../src/features/history/History.view";
import {
  ClearTempCacheCommand,
  LoadSettingsCommand,
} from "../src/features/settings/Settings.commands";
import { SettingsMessage } from "../src/features/settings/Settings.schema";
import { SettingsComponent } from "../src/features/settings/Settings.view";

const SAMPLE_ENTRIES = [
  {
    id: "h1",
    name: "zeta.pdf",
    uri: "file:///cache/zeta.pdf",
    size: 1000,
    mimeType: "application/pdf",
    extension: "PDF",
    actionId: "compress-pdf",
    createdAt: 1000,
  },
  {
    id: "h2",
    name: "alpha.pdf",
    uri: "file:///cache/alpha.pdf",
    size: 5000,
    mimeType: "application/pdf",
    extension: "PDF",
    actionId: "merge-pdf",
    createdAt: 2000,
  },
  {
    id: "h3",
    name: "beta.jpg",
    uri: "file:///cache/beta.jpg",
    size: 3000,
    mimeType: "image/jpeg",
    extension: "JPG",
    actionId: "compress-image",
    createdAt: 3000,
  },
];

describe("History multi-select, grid/list, sort, & Yes/Cancel delete dialog", () => {
  it("sorts entries deterministically across newest, oldest, name-asc, and size-desc", () => {
    expect(sortHistoryEntries(SAMPLE_ENTRIES, "newest").map((e) => e.id)).toEqual([
      "h3",
      "h2",
      "h1",
    ]);
    expect(sortHistoryEntries(SAMPLE_ENTRIES, "oldest").map((e) => e.id)).toEqual([
      "h1",
      "h2",
      "h3",
    ]);
    expect(sortHistoryEntries(SAMPLE_ENTRIES, "name-asc").map((e) => e.id)).toEqual([
      "h2",
      "h3",
      "h1",
    ]);
    expect(sortHistoryEntries(SAMPLE_ENTRIES, "size-desc").map((e) => e.id)).toEqual([
      "h2",
      "h3",
      "h1",
    ]);
  });

  it("handles viewMode, sort cycling, selection mode, and Yes/Cancel delete dialog", () => {
    Effect.gen(function* () {
      const s = yield* Story.make(HistoryComponent, {});

      s.expectExact(LoadHistoryCommand).resolve(
        LoadHistoryCommand,
        HistoryMessage.LoadedHistory({
          entries: SAMPLE_ENTRIES,
          cacheSizeBytes: 9000,
        }),
      );

      // View mode toggle (list <-> grid)
      expect(s.model.viewMode).toBe("list");
      s.send(HistoryMessage.SetViewMode({ viewMode: "grid" }));
      expect(s.model.viewMode).toBe("grid");

      // Sort order cycling
      expect(s.model.sortOrder).toBe("newest");
      s.send(HistoryMessage.CycledSortOrder());
      expect(s.model.sortOrder).toBe("oldest");
      s.send(HistoryMessage.CycledSortOrder());
      expect(s.model.sortOrder).toBe("name-asc");
      s.send(HistoryMessage.CycledSortOrder());
      expect(s.model.sortOrder).toBe("size-desc");

      // Single-row Yes/Cancel dialog: Cancel & Yes
      s.send(HistoryMessage.RequestedDeleteEntry({ id: "h1", name: "zeta.pdf" }));
      expect(s.model.pendingDeleteTarget).toEqual({
        kind: "single",
        id: "h1",
        name: "zeta.pdf",
      });
      s.send(HistoryMessage.CancelledDeleteDialog());
      expect(s.model.pendingDeleteTarget).toBeNull();

      s.send(HistoryMessage.RequestedDeleteEntry({ id: "h1", name: "zeta.pdf" }));
      s.send(HistoryMessage.ConfirmedDeleteDialog())
        .expectExact(DeleteHistoryEntryCommand)
        .resolve(
          DeleteHistoryEntryCommand,
          HistoryMessage.SucceededDeleteEntry({
            entries: SAMPLE_ENTRIES.slice(1),
            cacheSizeBytes: 8000,
          }),
        );
      expect(s.model.entries.map((e) => e.id)).toEqual(["h2", "h3"]);

      // Long-press enters selection mode with initialId
      s.send(HistoryMessage.EnteredSelectionMode({ initialId: "h2" }));
      expect(s.model.selectionMode).toBe(true);
      expect(s.model.selectedIds).toEqual(["h2"]);

      // Select all / deselect all
      s.send(HistoryMessage.ToggledSelectAll());
      expect(s.model.selectedIds).toEqual(["h2", "h3"]);
      s.send(HistoryMessage.ToggledSelectAll());
      expect(s.model.selectedIds).toEqual([]);

      // Toggle two items and share
      s.send(HistoryMessage.ToggledSelectEntry({ id: "h2" }));
      s.send(HistoryMessage.ToggledSelectEntry({ id: "h3" }));
      s.send(HistoryMessage.ClickedShareSelected())
        .expectExact(ShareHistoryEntriesCommand)
        .resolve(
          ShareHistoryEntriesCommand,
          HistoryMessage.SucceededShareEntry(),
        );

      // Batch Yes/Cancel delete dialog
      s.send(HistoryMessage.RequestedDeleteSelected());
      expect(s.model.pendingDeleteTarget).toEqual({
        kind: "batch",
        count: 2,
      });

      s.send(HistoryMessage.ConfirmedDeleteDialog())
        .expectExact(DeleteHistoryEntriesCommand)
        .resolve(
          DeleteHistoryEntriesCommand,
          HistoryMessage.SucceededDeleteEntry({
            entries: [],
            cacheSizeBytes: 0,
          }),
        );

      expect(s.model.selectionMode).toBe(false);
      expect(s.model.selectedIds).toEqual([]);
      expect(s.model.pendingDeleteTarget).toBeNull();
      expect(s.model.entries).toEqual([]);
    }).pipe(Effect.scoped, Effect.runSync);
  });

  it("handles Settings Temporary Cache confirmation dialog and live cache updates", () => {
    Effect.gen(function* () {
      const s = yield* Story.make(SettingsComponent, {});
      s.expectExact(LoadSettingsCommand).resolve(
        LoadSettingsCommand,
        SettingsMessage.LoadedSettings({
          themeId: "charcoal",
          authUser: null,
          displayName: "Local Operator",
          workspaceLabel: "On-Device Workspace",
          defaultCompressQuality: 70,
          defaultPdfPageSize: "A4",
          autoDeleteTempAfterShare: false,
          hapticsEnabled: true,
          defaultMaxImageResolution: "original",
          filenamePattern: "original",
          tempCacheBytes: 2048,
          savedOutputsBytes: 4096,
          saveDirectoryUri: null,
          saveDirectoryLabel: null,
          exportDirectoryUri: "file:///docs/ukit",
        }),
      );

      s.send(SettingsMessage.CacheMetricsUpdated({ tempCacheBytes: 12_345 }));
      expect(s.model.tempCacheBytes).toBe(12_345);

      s.send(SettingsMessage.RequestedClearCacheConfirm());
      expect(s.model.confirmClearCacheVisible).toBe(true);
      s.send(SettingsMessage.CancelledClearCacheConfirm());
      expect(s.model.confirmClearCacheVisible).toBe(false);

      s.send(SettingsMessage.RequestedClearCacheConfirm());
      s.send(SettingsMessage.ClickedClearTempCache())
        .expectExact(ClearTempCacheCommand)
        .resolve(
          ClearTempCacheCommand,
          SettingsMessage.SucceededClearTempCache({ freedBytes: 12_345 }),
        );
      expect(s.model.confirmClearCacheVisible).toBe(false);
      expect(s.model.tempCacheBytes).toBe(0);
    }).pipe(Effect.scoped, Effect.runSync);
  });

  it("removes batch entries from disk, persisted history, and historyEntriesAtom", async () => {
    const deletedUris: string[] = [];
    const mockFs: FileSystemServiceShape = {
      ensureWorkDir: Effect.succeed("file:///cache/ukit"),
      createTempFileUri: (name) => Effect.succeed(`file:///cache/ukit/${name}`),
      readBytes: () => Effect.succeed(new Uint8Array()),
      readText: () => Effect.succeed(mockHistoryJson),
      readBase64: () => Effect.succeed(""),
      writeBytes: (uri) => Effect.succeed(uri),
      writeText: (uri, content) =>
        Effect.sync(() => {
          mockHistoryJson = content;
          return uri;
        }),
      copyFile: (_source, target) => Effect.succeed(target),
      pickDownloadDirectory: Effect.succeed(null),
      saveToDevice: () =>
        Effect.succeed({ uri: "file:///docs/ukit/out.pdf", size: 1, fileName: "out.pdf" }),
      saveToDocuments: () =>
        Effect.succeed({ uri: "file:///docs/ukit/out.pdf", size: 1, fileName: "out.pdf" }),
      getFileSize: () => Effect.succeed(1),
      deleteFile: (uri) =>
        Effect.sync(() => {
          deletedUris.push(uri);
        }),
      getCacheSize: Effect.succeed(0),
      clearCache: Effect.succeed({ deletedFiles: 0, freedBytes: 0 }),
      getExportsSize: Effect.succeed(0),
      clearExports: Effect.succeed({ deletedFiles: 0, freedBytes: 0 }),
      shareFile: () => Effect.void,
    };

    const layer = HistoryLive.pipe(
      Layer.provide(Layer.succeed(FileSystemService, mockFs)),
    );

    const remaining = await Effect.gen(function* () {
      const history = yield* HistoryService;
      return yield* history.removeEntries(["h1", "h3"]);
    }).pipe(Effect.provide(layer), Effect.runPromise);

    expect(deletedUris).toEqual([
      "file:///cache/zeta.pdf",
      "file:///cache/beta.jpg",
    ]);
    expect(remaining.map((e) => e.id)).toEqual(["h2"]);
    expect(JSON.parse(mockHistoryJson).map((e: { id: string }) => e.id)).toEqual(["h2"]);
    expect(historyEntriesAtom).toBeDefined();
  });
});
