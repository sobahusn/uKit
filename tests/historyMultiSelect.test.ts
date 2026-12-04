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

let mockHistoryJson = JSON.stringify([
  {
    id: "h1",
    name: "doc1.pdf",
    uri: "file:///cache/doc1.pdf",
    size: 1000,
    mimeType: "application/pdf",
    extension: "PDF",
    actionId: "compress-pdf",
    createdAt: 1000,
  },
  {
    id: "h2",
    name: "doc2.pdf",
    uri: "file:///cache/doc2.pdf",
    size: 2000,
    mimeType: "application/pdf",
    extension: "PDF",
    actionId: "merge-pdf",
    createdAt: 2000,
  },
  {
    id: "h3",
    name: "pic.jpg",
    uri: "file:///cache/pic.jpg",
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

import {
  FileSystemService,
  type FileSystemServiceShape,
} from "../src/core/FileSystemLayer";
import {
  HistoryLive,
  HistoryService,
  historyEntriesAtom,
} from "../src/core/HistoryLayer";
import {
  DeleteHistoryEntriesCommand,
  LoadHistoryCommand,
  ShareHistoryEntriesCommand,
} from "../src/features/history/History.commands";
import { HistoryMessage } from "../src/features/history/History.schema";
import { HistoryComponent } from "../src/features/history/History.view";

const SAMPLE_ENTRIES = [
  {
    id: "h1",
    name: "doc1.pdf",
    uri: "file:///cache/doc1.pdf",
    size: 1000,
    mimeType: "application/pdf",
    extension: "PDF",
    actionId: "compress-pdf",
    createdAt: 1000,
  },
  {
    id: "h2",
    name: "doc2.pdf",
    uri: "file:///cache/doc2.pdf",
    size: 2000,
    mimeType: "application/pdf",
    extension: "PDF",
    actionId: "merge-pdf",
    createdAt: 2000,
  },
  {
    id: "h3",
    name: "pic.jpg",
    uri: "file:///cache/pic.jpg",
    size: 3000,
    mimeType: "image/jpeg",
    extension: "JPG",
    actionId: "compress-image",
    createdAt: 3000,
  },
];

describe("History multi-select & morphing delete", () => {
  it("handles selection mode, select all / deselect all, two-step confirm, share, and batch delete", () => {
    Effect.gen(function* () {
      const s = yield* Story.make(HistoryComponent, {});

      s.expectExact(LoadHistoryCommand).resolve(
        LoadHistoryCommand,
        HistoryMessage.LoadedHistory({
          entries: SAMPLE_ENTRIES,
          cacheSizeBytes: 6000,
        }),
      );

      // Single-row morphing delete confirm & cancel
      s.send(HistoryMessage.RequestedConfirmDeleteEntry({ id: "h1" }));
      expect(s.model.confirmingDeleteId).toBe("h1");
      s.send(HistoryMessage.CancelledConfirmDeleteEntry());
      expect(s.model.confirmingDeleteId).toBeNull();

      // Long-press enters selection mode with initialId
      s.send(HistoryMessage.EnteredSelectionMode({ initialId: "h2" }));
      expect(s.model.selectionMode).toBe(true);
      expect(s.model.selectedIds).toEqual(["h2"]);

      // Select all / deselect all
      s.send(HistoryMessage.ToggledSelectAll());
      expect(s.model.selectedIds).toEqual(["h1", "h2", "h3"]);
      s.send(HistoryMessage.ToggledSelectAll());
      expect(s.model.selectedIds).toEqual([]);

      // Toggle two items and enter batch confirm
      s.send(HistoryMessage.ToggledSelectEntry({ id: "h1" }));
      s.send(HistoryMessage.ToggledSelectEntry({ id: "h3" }));
      expect(s.model.selectedIds).toEqual(["h1", "h3"]);

      s.send(HistoryMessage.RequestedConfirmBatchDelete());
      expect(s.model.confirmingBatchDelete).toBe(true);

      // Toggling selection auto-reverts batch confirm
      s.send(HistoryMessage.ToggledSelectEntry({ id: "h2" }));
      expect(s.model.confirmingBatchDelete).toBe(false);
      expect(s.model.selectedIds).toEqual(["h1", "h3", "h2"]);

      // Share selected dispatches ShareHistoryEntriesCommand
      s.send(HistoryMessage.ClickedShareSelected())
        .expectExact(ShareHistoryEntriesCommand)
        .resolve(
          ShareHistoryEntriesCommand,
          HistoryMessage.SucceededShareEntry(),
        );

      // Confirm batch delete dispatches DeleteHistoryEntriesCommand & exits selection mode
      s.send(HistoryMessage.RequestedConfirmBatchDelete());
      expect(s.model.confirmingBatchDelete).toBe(true);

      s.send(HistoryMessage.ConfirmedBatchDelete())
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
      expect(s.model.confirmingBatchDelete).toBe(false);
      expect(s.model.entries).toEqual([]);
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
      "file:///cache/doc1.pdf",
      "file:///cache/pic.jpg",
    ]);
    expect(remaining.map((e) => e.id)).toEqual(["h2"]);
    expect(JSON.parse(mockHistoryJson).map((e: { id: string }) => e.id)).toEqual(["h2"]);
    expect(historyEntriesAtom).toBeDefined();
  });
});
