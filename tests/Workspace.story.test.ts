import { Story } from "@effect/ui/testing";
import { Effect } from "effect";
import { describe, expect, it, vi } from "vitest";

vi.mock("expo-image-manipulator", () => ({
  FlipType: { Horizontal: "horizontal", Vertical: "vertical" },
  SaveFormat: { JPEG: "jpeg", PNG: "png", WEBP: "webp" },
  ImageManipulator: { manipulate: vi.fn() },
}));

vi.mock("expo-print", () => ({
  printToFileAsync: vi.fn(),
}));

vi.mock("react-native-pdf-thumbnail", () => ({
  default: { generateAllPages: vi.fn() },
}));

vi.mock("expo-file-system", () => ({
  Directory: class {},
  File: class {},
  Paths: { cache: {}, document: {} },
}));

vi.mock("expo-sharing", () => ({
  isAvailableAsync: vi.fn(),
  shareAsync: vi.fn(),
}));

vi.mock("expo-document-picker", () => ({
  getDocumentAsync: vi.fn(),
}));

vi.mock("expo-image-picker", () => ({
  requestMediaLibraryPermissionsAsync: vi.fn(),
  launchImageLibraryAsync: vi.fn(),
}));

import {
  ClearCacheCommand,
  LoadHistoryCommand,
} from "../src/features/history/History.commands";
import { HistoryMessage } from "../src/features/history/History.schema";
import { HistoryComponent } from "../src/features/history/History.update";
import {
  PickImagesCommand,
  ProcessFilesCommand,
  SaveOutputCommand,
  ShareOutputCommand,
} from "../src/features/workspace/Workspace.commands";
import { WorkspaceMessage } from "../src/features/workspace/Workspace.schema";
import { WorkspaceComponent } from "../src/features/workspace/Workspace.update";

describe("WorkspaceComponent story", () => {
  it("transitions from idle -> configuring -> processing -> completed -> idle", () => {
    Effect.gen(function* () {
      const s = yield* Story.make(WorkspaceComponent, {});
      expect(s.model.status).toBe("idle");

      s.send(WorkspaceMessage.ClickedPickImages({ append: false }))
        .expectExact(PickImagesCommand)
        .resolve(
          PickImagesCommand,
          WorkspaceMessage.SucceededPickFiles({
            files: [
              {
                id: "img-1",
                uri: "file:///cache/photo.jpg",
                name: "photo.jpg",
                size: 4_800_000,
                mimeType: "image/jpeg",
                category: "image",
                width: 2400,
                height: 1600,
              },
            ],
            append: false,
          }),
        );

      expect(s.model.status).toBe("configuring");
      expect(s.model.selectedAction).toBe("image-compress");
      expect(s.model.availableActions).toEqual([
        "image-compress",
        "image-convert",
        "image-resize-crop",
        "images-to-pdf",
      ]);

      s.send(WorkspaceMessage.UpdatedCompressQuality({ quality: 40 }));
      expect(s.model.params.compressQuality).toBe(40);

      s.send(WorkspaceMessage.ClickedProcess())
        .expectExact(ProcessFilesCommand);
      expect(s.model.status).toBe("processing");

      s.resolve(
        ProcessFilesCommand,
        WorkspaceMessage.SucceededProcess({
          outputs: [
            {
              id: "out-1",
              uri: "file:///cache/ukit/photo-q40.jpg",
              name: "photo-q40.jpg",
              size: 1_100_000,
              mimeType: "image/jpeg",
              savedUri: null,
            },
          ],
          totalOutputBytes: 1_100_000,
        }),
      );

      expect(s.model.status).toBe("completed");
      expect(s.model.totalOutputBytes).toBe(1_100_000);

      s.send(
        WorkspaceMessage.ClickedShareOutput({
          uri: "file:///cache/ukit/photo-q40.jpg",
          mimeType: "image/jpeg",
        }),
      )
        .expectExact(ShareOutputCommand)
        .resolve(ShareOutputCommand, WorkspaceMessage.SucceededShareOutput());

      s.send(
        WorkspaceMessage.ClickedSaveOutput({
          id: "out-1",
          uri: "file:///cache/ukit/photo-q40.jpg",
          name: "photo-q40.jpg",
        }),
      )
        .expectExact(SaveOutputCommand)
        .resolve(
          SaveOutputCommand,
          WorkspaceMessage.SucceededSaveOutput({
            id: "out-1",
            savedUri: "file:///docs/ukit-exports/photo-q40.jpg",
          }),
        );

      expect(s.model.outputs[0]?.savedUri).toBe(
        "file:///docs/ukit-exports/photo-q40.jpg",
      );

      s.send(WorkspaceMessage.ClickedReset());
      expect(s.model.status).toBe("idle");
      expect(s.model.files).toEqual([]);
    }).pipe(Effect.scoped, Effect.runSync);
  });

  it("handles mixed/unsupported files cleanly without leaving configuring state", () => {
    Effect.gen(function* () {
      const s = yield* Story.make(WorkspaceComponent, {});
      s.send(
        WorkspaceMessage.SucceededPickFiles({
          files: [
            {
              id: "f1",
              uri: "file:///a.pdf",
              name: "a.pdf",
              size: 1000,
              mimeType: "application/pdf",
              category: "pdf",
            },
            {
              id: "f2",
              uri: "file:///b.jpg",
              name: "b.jpg",
              size: 2000,
              mimeType: "image/jpeg",
              category: "image",
            },
          ],
          append: false,
        }),
      );
      expect(s.model.status).toBe("idle");
      expect(s.model.errorMessage).not.toBeNull();
    }).pipe(Effect.scoped, Effect.runSync);
  });
});

describe("HistoryComponent story", () => {
  it("loads local history and clears cache", () => {
    Effect.gen(function* () {
      const s = yield* Story.make(HistoryComponent, {});
      s.expectExact(LoadHistoryCommand).resolve(
        LoadHistoryCommand,
        HistoryMessage.LoadedHistory({
          entries: [
            {
              id: "h1",
              name: "merged.pdf",
              uri: "file:///cache/ukit/merged.pdf",
              size: 2048,
              mimeType: "application/pdf",
              extension: "PDF",
              actionId: "pdf-merge",
              createdAt: 1700000000000,
            },
          ],
          cacheSizeBytes: 2048,
        }),
      );

      expect(s.model.isLoading).toBe(false);
      expect(s.model.entries).toHaveLength(1);
      expect(s.model.cacheSizeBytes).toBe(2048);

      s.send(HistoryMessage.ClickedClearCache())
        .expectExact(ClearCacheCommand)
        .resolve(
          ClearCacheCommand,
          HistoryMessage.SucceededClearCache({ freedBytes: 2048 }),
        );

      expect(s.model.entries).toEqual([]);
      expect(s.model.cacheSizeBytes).toBe(0);
      expect(s.model.noticeMessage).toContain("2.00 KB");
    }).pipe(Effect.scoped, Effect.runSync);
  });
});
