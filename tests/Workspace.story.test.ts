import { Story } from "effect/ui/testing";
import { Effect } from "effect";
import { describe, expect, it, vi } from "vitest";

vi.mock("react-native", () => ({
  Platform: {
    OS: "android",
    select: (map: Record<string, unknown>) => map.android ?? map.default,
  },
}));

vi.mock("expo-image-manipulator", () => ({
  FlipType: { Horizontal: "horizontal", Vertical: "vertical" },
  SaveFormat: { JPEG: "jpeg", PNG: "png", WEBP: "webp" },
  ImageManipulator: { manipulate: vi.fn() },
}));

vi.mock("expo-linking", () => ({
  openURL: vi.fn(async () => true),
}));

vi.mock("expo-image-picker", () => ({
  launchImageLibraryAsync: vi.fn(async () => ({ canceled: true, assets: [] })),
}));

vi.mock("expo-print", () => ({
  printToFileAsync: vi.fn(),
}));

vi.mock("expo-crypto", () => ({
  CryptoDigestAlgorithm: { SHA256: "SHA-256" },
  digestStringAsync: vi.fn(async () => "0".repeat(64)),
}));

vi.mock("../src/core/pdf/pdfJsBridge", () => ({
  renderPdfPageViaWebView: vi.fn(),
}));

vi.mock("expo-file-system", () => ({
  Directory: class {},
  File: class {},
  Paths: { cache: {}, document: {} },
}));

vi.mock("expo-file-system/legacy", () => ({
  readAsStringAsync: vi.fn(),
  writeAsStringAsync: vi.fn(),
  copyAsync: vi.fn(),
  getInfoAsync: vi.fn(async () => ({ exists: false })),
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
  requestCameraPermissionsAsync: vi.fn(),
  launchCameraAsync: vi.fn(),
}));

vi.mock("expo-web-browser", () => ({
  maybeCompleteAuthSession: vi.fn(),
}));

vi.mock("expo-secure-store", () => ({
  isAvailableAsync: vi.fn(async () => false),
  getItemAsync: vi.fn(async () => null),
  setItemAsync: vi.fn(async () => undefined),
  deleteItemAsync: vi.fn(async () => undefined),
}));

vi.mock("expo-auth-session", () => ({
  ResponseType: { Code: "code" },
  makeRedirectUri: vi.fn(() => "ukit://auth/callback"),
  AuthRequest: class {
    codeVerifier = "verifier";
    promptAsync = vi.fn();
  },
  exchangeCodeAsync: vi.fn(),
  fetchUserInfoAsync: vi.fn(),
}));

vi.mock("expo-haptics", () => ({
  ImpactFeedbackStyle: { Light: "light" },
  NotificationFeedbackType: { Success: "success" },
  impactAsync: vi.fn(async () => undefined),
  selectionAsync: vi.fn(async () => undefined),
  notificationAsync: vi.fn(async () => undefined),
}));

import {
  ClearCacheCommand,
  LoadHistoryCommand,
} from "../src/features/history/History.commands";
import { HistoryMessage } from "../src/features/history/History.schema";
import { HistoryComponent } from "../src/features/history/History.view";
import {
  LoadHomeDefaultsCommand,
  PickForToolCommand,
} from "../src/features/home/Home.commands";
import { HomeEvents, HomeMessage } from "../src/features/home/Home.schema";
import { HomeComponent } from "../src/features/home/Home.view";
import {
  ClearSavedOutputsCommand,
  ClearTempCacheCommand,
  LoadSettingsCommand,
  PickSaveDirectoryCommand,
  ResetSaveDirectoryCommand,
  SaveSettingsCommand,
  SetThemeCommand,
  SignInGoogleCommand,
  SignOutCommand,
} from "../src/features/settings/Settings.commands";
import { SettingsMessage } from "../src/features/settings/Settings.schema";
import { SettingsComponent } from "../src/features/settings/Settings.view";
import {
  CaptureCameraScanCommand,
  EnhanceScanPageCommand,
  ExportScannedPdfCommand,
  LoadUCamDefaultsCommand,
  OpenScansInWorkspaceCommand,
} from "../src/features/ucam/UCam.commands";
import { UCamEvents, UCamMessage } from "../src/features/ucam/UCam.schema";
import { UCamComponent } from "../src/features/ucam/UCam.view";
import {
  InspectExifCommand,
  InspectPdfPagesCommand,
  InspectZipCommand,
  PickImagesCommand,
  PickWorkspaceSaveDirectoryCommand,
  ProcessFilesCommand,
  SaveOutputCommand,
  ShareOutputCommand,
} from "../src/features/workspace/Workspace.commands";
import {
  DEFAULT_ACTION_PARAMS,
  estimateOutputSizeSummary,
  resolveLockedOutputExtension,
  WorkspaceEvents,
  WorkspaceMessage,
} from "../src/features/workspace/Workspace.schema";
import { WorkspaceComponent } from "../src/features/workspace/Workspace.view";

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
        "image-strip-exif",
        "images-to-pdf",
        "zip-compress",
      ]);

      s.send(WorkspaceMessage.UpdatedCompressQuality({ quality: 40 }));
      expect(s.model.params.compressQuality).toBe(40);

      s.send(WorkspaceMessage.ClickedProcess()).expectExact(
        ProcessFilesCommand,
      );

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
      expect(s.model.statusNotice).toBe("Conversion Complete");
      expect(s.model.statusRevision).toBe(1);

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
      expect(s.model.statusNotice).toBe("Saved");
      expect(s.model.statusRevision).toBe(2);

      s.send(WorkspaceMessage.ClickedReset());
      expect(s.model.status).toBe("idle");
      expect(s.model.files).toEqual([]);

      s.send(WorkspaceMessage.ClickedClose()).emitted(
        WorkspaceEvents.Closed(),
      );
    }).pipe(Effect.scoped, Effect.runSync);
  });

  it("inspects page count when seeded with a single PDF for split mode", () => {
    Effect.gen(function* () {
      const s = yield* Story.make(WorkspaceComponent, {
        initialFiles: [
          {
            id: "pdf-1",
            uri: "file:///cache/report.pdf",
            name: "report.pdf",
            size: 120_000,
            mimeType: "application/pdf",
            category: "pdf",
          },
        ],
        preselectedAction: "pdf-split",
      });

      s.expectExact(InspectPdfPagesCommand).resolve(
        InspectPdfPagesCommand,
        WorkspaceMessage.LoadedPdfPageCount({ pageCount: 12 }),
      );

      expect(s.model.status).toBe("configuring");
      expect(s.model.selectedAction).toBe("pdf-split");
      expect(s.model.lockedToolMode).toBe(true);
      expect(s.model.pdfPageCount).toBe(12);
      expect(s.model.pdfThumbnails).toHaveLength(12);
    }).pipe(Effect.scoped, Effect.runSync);
  });

  it("syncs tappable PDF preview thumbnails with Split PDF page range", () => {
    Effect.gen(function* () {
      const s = yield* Story.make(WorkspaceComponent, {
        initialFiles: [
          {
            id: "pdf-preview-1",
            uri: "file:///cache/manual.pdf",
            name: "manual.pdf",
            size: 240_000,
            mimeType: "application/pdf",
            category: "pdf",
          },
        ],
        preselectedAction: "pdf-split",
      });

      s.expectExact(InspectPdfPagesCommand).resolve(
        InspectPdfPagesCommand,
        WorkspaceMessage.LoadedPdfPreview({
          pageCount: 5,
          thumbnails: [
            { pageNumber: 1, uri: "file:///cache/t1.jpg", width: 200, height: 280 },
            { pageNumber: 2, uri: "file:///cache/t2.jpg", width: 200, height: 280 },
            { pageNumber: 3, uri: "file:///cache/t3.jpg", width: 200, height: 280 },
            { pageNumber: 4, uri: "file:///cache/t4.jpg", width: 200, height: 280 },
            { pageNumber: 5, uri: "file:///cache/t5.jpg", width: 200, height: 280 },
          ],
        }),
      );

      expect(s.model.pdfThumbnails).toHaveLength(5);
      expect(s.model.params.splitPageRange).toBe("1");

      s.send(WorkspaceMessage.ToggledPreviewPage({ pageNumber: 2 }));
      s.send(WorkspaceMessage.ToggledPreviewPage({ pageNumber: 3 }));
      s.send(WorkspaceMessage.ToggledPreviewPage({ pageNumber: 5 }));
      expect(s.model.params.splitPageRange).toBe("1-3, 5");

      s.send(WorkspaceMessage.ToggledPreviewPage({ pageNumber: 2 }));
      expect(s.model.params.splitPageRange).toBe("1, 3, 5");

      s.send(WorkspaceMessage.ClickedSelectAllPages());
      expect(s.model.params.splitPageRange).toBe("1-5");

      s.send(WorkspaceMessage.ClickedClearPageSelection());
      expect(s.model.params.splitPageRange).toBe("");

      // Output filename input strips typed extensions and locks extension per tool/format
      expect(s.model.params.outputFileName).toBe("manual-split");
      s.send(
        WorkspaceMessage.UpdatedOutputFileName({ name: "chapter-one.pdf" }),
      );
      expect(s.model.params.outputFileName).toBe("chapter-one");
      expect(s.model.hasCustomOutputName).toBe(true);
      expect(
        resolveLockedOutputExtension(s.model.selectedAction, s.model.files, s.model.params),
      ).toBe("pdf");
      expect(
        resolveLockedOutputExtension("image-convert", [], {
          convertFormat: "webp",
          pdfToImagesFormat: "jpeg",
          qrFormat: "png",
        }),
      ).toBe("webp");
      expect(
        resolveLockedOutputExtension("zip-compress", [], {
          convertFormat: "jpeg",
          pdfToImagesFormat: "jpeg",
          qrFormat: "png",
        }),
      ).toBe("zip");

      const mergeEstimate = estimateOutputSizeSummary(
        "pdf-merge",
        [
          {
            id: "a",
            uri: "file:///a.pdf",
            name: "a.pdf",
            size: 1_048_576,
            mimeType: "application/pdf",
            category: "pdf",
          },
          {
            id: "b",
            uri: "file:///b.pdf",
            name: "b.pdf",
            size: 1_048_576,
            mimeType: "application/pdf",
            category: "pdf",
          },
        ],
        DEFAULT_ACTION_PARAMS,
        null,
        null,
      );
      expect(mergeEstimate.isExact).toBe(true);
      expect(mergeEstimate.bytes).toBe(2_097_152);
      expect(mergeEstimate.label).toBe("2.00 MB");

      const compressEstimate = estimateOutputSizeSummary(
        "image-compress",
        [
          {
            id: "img",
            uri: "file:///photo.jpg",
            name: "photo.jpg",
            size: 2_000_000,
            mimeType: "image/jpeg",
            category: "image",
          },
        ],
        { ...DEFAULT_ACTION_PARAMS, compressQuality: 50 },
        null,
        null,
      );
      expect(compressEstimate.isExact).toBe(false);
      expect(compressEstimate.label).toContain("(Est.)");
      expect(compressEstimate.bytes).toBeLessThan(2_000_000);

      s.send(WorkspaceMessage.ClickedPickSaveDirectory())
        .expectExact(PickWorkspaceSaveDirectoryCommand)
        .resolve(
          PickWorkspaceSaveDirectoryCommand,
          WorkspaceMessage.SucceededUpdateSaveDirectory({
            uri: "content://tree/primary%3ADownload%2FuKit",
            label: "Download/uKit",
          }),
        );
      expect(s.model.saveDirectoryLabel).toBe("Download/uKit");
    }).pipe(Effect.scoped, Effect.runSync);
  });

  it("reorders files via ReorderedFiles and closes cleanly on ClosedDrawer", () => {
    Effect.gen(function* () {
      const s = yield* Story.make(WorkspaceComponent, {
        initialFiles: [
          {
            id: "pdf-a",
            uri: "file:///a.pdf",
            name: "a.pdf",
            size: 1000,
            mimeType: "application/pdf",
            category: "pdf",
          },
          {
            id: "pdf-b",
            uri: "file:///b.pdf",
            name: "b.pdf",
            size: 1000,
            mimeType: "application/pdf",
            category: "pdf",
          },
          {
            id: "pdf-c",
            uri: "file:///c.pdf",
            name: "c.pdf",
            size: 1000,
            mimeType: "application/pdf",
            category: "pdf",
          },
        ],
        preselectedAction: "pdf-merge",
      });

      expect(s.model.files.map((f) => f.id)).toEqual([
        "pdf-a",
        "pdf-b",
        "pdf-c",
      ]);

      s.send(WorkspaceMessage.ReorderedFiles({ fromIndex: 2, toIndex: 0 }));
      expect(s.model.files.map((f) => f.id)).toEqual([
        "pdf-c",
        "pdf-a",
        "pdf-b",
      ]);

      s.send(WorkspaceMessage.ReorderedFiles({ fromIndex: 0, toIndex: 1 }));
      expect(s.model.files.map((f) => f.id)).toEqual([
        "pdf-a",
        "pdf-c",
        "pdf-b",
      ]);

      s.expectExact(InspectPdfPagesCommand).resolve(
        InspectPdfPagesCommand,
        WorkspaceMessage.LoadedPdfPreview({
          pageCount: 3,
          thumbnails: [
            {
              pageNumber: 1,
              uri: "file:///cache/a-1.jpg",
              width: 720,
              height: 960,
              sourceName: "a.pdf",
              sourcePageNumber: 1,
            },
            {
              pageNumber: 2,
              uri: "file:///cache/c-1.jpg",
              width: 720,
              height: 960,
              sourceName: "c.pdf",
              sourcePageNumber: 1,
            },
            {
              pageNumber: 3,
              uri: "file:///cache/b-1.jpg",
              width: 720,
              height: 960,
              sourceName: "b.pdf",
              sourcePageNumber: 1,
            },
          ],
        }),
      );

      s.send(WorkspaceMessage.InspectedPdfPage({ pageNumber: 2 }));
      expect(s.model.inspectedPdfPage).toBe(2);
      s.send(WorkspaceMessage.InspectedPdfPage({ pageNumber: 2 }));
      expect(s.model.inspectedPdfPage).toBeNull();

      expect(s.model.isDrawerFullscreen).toBe(false);
      s.send(WorkspaceMessage.ToggledDrawerFullscreen({}));
      expect(s.model.isDrawerFullscreen).toBe(true);
      s.send(WorkspaceMessage.ToggledDrawerFullscreen({ fullscreen: false }));
      expect(s.model.isDrawerFullscreen).toBe(false);

      s.send(WorkspaceMessage.ClosedDrawer()).emitted(WorkspaceEvents.Closed());
    }).pipe(Effect.scoped, Effect.runSync);
  });

  it("tracks interactive custom image crop rectangles and aspect-ratio locks", () => {
    Effect.gen(function* () {
      const s = yield* Story.make(WorkspaceComponent, {
        initialFiles: [
          {
            id: "crop-img-1",
            uri: "file:///cache/landscape.jpg",
            name: "landscape.jpg",
            size: 320_000,
            mimeType: "image/jpeg",
            category: "image",
            width: 1600,
            height: 1200,
          },
        ],
        preselectedAction: "image-resize-crop",
      });

      expect(s.model.params.cropAspect).toBe("free");
      expect(s.model.params.customCropRect).toBeNull();

      s.send(
        WorkspaceMessage.UpdatedCropRect({
          rect: { originX: 120, originY: 80, width: 900, height: 700 },
          sourceWidth: 1600,
          sourceHeight: 1200,
        }),
      );
      expect(s.model.params.customCropRect).toEqual({
        originX: 120,
        originY: 80,
        width: 900,
        height: 700,
      });
      expect(s.model.params.cropSourceWidth).toBe(1600);
      expect(s.model.params.cropSourceHeight).toBe(1200);

      s.send(WorkspaceMessage.SelectedCropAspect({ aspect: "1:1" }));
      expect(s.model.params.cropAspect).toBe("1:1");
      expect(s.model.params.customCropRect).toEqual({
        originX: 200,
        originY: 0,
        width: 1200,
        height: 1200,
      });

      s.send(WorkspaceMessage.ClickedResetCropRect());
      expect(s.model.params.cropAspect).toBe("free");
      expect(s.model.params.customCropRect).toBeNull();
      expect(s.model.params.cropSourceWidth).toBeNull();
      expect(s.model.params.cropSourceHeight).toBeNull();

      // Inspects image in full-screen viewer overlay and switches/closes cleanly
      expect(s.model.inspectedImageIndex).toBeNull();
      s.send(WorkspaceMessage.InspectedImage({ index: 0 }));
      expect(s.model.inspectedImageIndex).toBe(0);
      s.send(WorkspaceMessage.InspectedImage({ index: 0 }));
      expect(s.model.inspectedImageIndex).toBeNull();
    }).pipe(Effect.scoped, Effect.runSync);
  });

  it("supports mixed PDF+image files for ZIP compression, EXIF inspection, ZIP inspection, and zero-file QR generation", () => {
    Effect.gen(function* () {
      const s = yield* Story.make(WorkspaceComponent, {});

      // Mixed files allow zip-compress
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
      expect(s.model.status).toBe("configuring");
      expect(s.model.selectedAction).toBe("zip-compress");

      // Rejects unsupported binaries cleanly
      s.send(WorkspaceMessage.ClickedReset());
      s.send(
        WorkspaceMessage.SucceededPickFiles({
          files: [
            {
              id: "f3",
              uri: "file:///c.exe",
              name: "c.exe",
              size: 500,
              mimeType: "application/octet-stream",
              category: "unsupported",
            },
          ],
          append: false,
        }),
      );
      expect(s.model.status).toBe("idle");
      expect(s.model.errorMessage).toContain("Unsupported file type");

      // Inspect EXIF metadata when seeded for image-strip-exif
      const exifStory = yield* Story.make(WorkspaceComponent, {
        initialFiles: [
          {
            id: "img-exif",
            uri: "file:///cam.jpg",
            name: "cam.jpg",
            size: 12_000,
            mimeType: "image/jpeg",
            category: "image",
          },
        ],
        preselectedAction: "image-strip-exif",
      });
      exifStory.expectExact(InspectExifCommand).resolve(
        InspectExifCommand,
        WorkspaceMessage.LoadedExifSummary({
          summary: {
            hasMetadata: true,
            hasGps: true,
            formatLabel: "JPEG",
            tags: [{ key: "GPS Location", value: "Embedded IFD" }],
          },
        }),
      );
      expect(exifStory.model.exifSummary?.hasGps).toBe(true);

      // Inspect ZIP manifest when seeded with .zip
      const zipStory = yield* Story.make(WorkspaceComponent, {
        initialFiles: [
          {
            id: "zip-1",
            uri: "file:///bundle.zip",
            name: "bundle.zip",
            size: 5_000,
            mimeType: "application/zip",
            category: "archive",
          },
        ],
        preselectedAction: "zip-extract",
      });
      zipStory.expectExact(InspectZipCommand).resolve(
        InspectZipCommand,
        WorkspaceMessage.LoadedZipSummary({
          summary: {
            totalFiles: 2,
            totalUncompressedSize: 9_000,
            entries: [{ name: "readme.md", uncompressedSize: 1_200 }],
          },
        }),
      );
      expect(zipStory.model.zipSummary?.totalFiles).toBe(2);

      // Zero-file QR generator mode
      const qrStory = yield* Story.make(WorkspaceComponent, {
        preselectedAction: "qr-generate",
      });
      expect(qrStory.model.status).toBe("configuring");
      qrStory.send(
        WorkspaceMessage.UpdatedQrContent({ content: "https://ukit.local" }),
      );
      qrStory
        .send(WorkspaceMessage.ClickedProcess())
        .expectExact(ProcessFilesCommand)
        .resolve(
          ProcessFilesCommand,
          WorkspaceMessage.SucceededProcess({
            outputs: [
              {
                id: "qr-1",
                uri: "file:///cache/ukit/qr-1.png",
                name: "qr-1.png",
                size: 1_536,
                mimeType: "image/png",
                savedUri: null,
              },
            ],
            totalOutputBytes: 1_536,
          }),
        );
      expect(qrStory.model.status).toBe("completed");
      expect(qrStory.model.outputs[0]?.mimeType).toBe("image/png");
    }).pipe(Effect.scoped, Effect.runSync);
  });
});

describe("HomeComponent story", () => {
  it("handles category filter, profile navigation, direct QR launch, and tool picking without any drawer", () => {
    Effect.gen(function* () {
      const s = yield* Story.make(HomeComponent, {});
      s.expectExact(LoadHomeDefaultsCommand).resolve(
        LoadHomeDefaultsCommand,
        HomeMessage.LoadedHomeDefaults({
          themeId: "nordic-slate",
          authUser: null,
          defaultQuality: 85,
          defaultPageSize: "Letter",
          saveDirectoryUri: null,
          saveDirectoryLabel: null,
        }),
      );

      expect(s.model.themeId).toBe("nordic-slate");
      expect(s.model.defaultQuality).toBe(85);
      expect(s.model.defaultPageSize).toBe("Letter");

      s.send(HomeMessage.ClickedProfileChip()).emitted(
        HomeEvents.RequestedOpenSettings(),
      );

      s.send(HomeMessage.SelectedCategory({ category: "ARCHIVE_UTILS" }));
      expect(s.model.activeCategory).toBe("ARCHIVE_UTILS");

      // Direct QR generator tool opens workspace without picker command
      s.send(HomeMessage.ClickedTool({ action: "qr-generate" }));
      expect(s.model.workspaceSession?.preselectedAction).toBe("qr-generate");
      expect(s.model.workspaceSession?.files).toEqual([]);

      s.send(HomeMessage.ClosedWorkspace())
        .expectExact(LoadHomeDefaultsCommand)
        .resolve(
          LoadHomeDefaultsCommand,
          HomeMessage.LoadedHomeDefaults({
            themeId: "nordic-slate",
            authUser: null,
            defaultQuality: 85,
            defaultPageSize: "Letter",
            saveDirectoryUri: null,
            saveDirectoryLabel: null,
          }),
        );

      s.send(HomeMessage.SelectedCategory({ category: "PDF" }));
      s.send(HomeMessage.ClickedTool({ action: "pdf-merge" }))
        .expectExact(PickForToolCommand)
        .resolve(
          PickForToolCommand,
          HomeMessage.SucceededPickForHome({
            files: [
              {
                id: "p1",
                uri: "file:///1.pdf",
                name: "1.pdf",
                size: 500,
                mimeType: "application/pdf",
                category: "pdf",
              },
              {
                id: "p2",
                uri: "file:///2.pdf",
                name: "2.pdf",
                size: 600,
                mimeType: "application/pdf",
                category: "pdf",
              },
            ],
            preselectedAction: "pdf-merge",
          }),
        );

      expect(s.model.workspaceSession?.preselectedAction).toBe("pdf-merge");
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
      expect(s.model.noticeMessage).toContain("Cache Cleared");
      expect(s.model.noticeMessage).toContain("2.00 KB freed");
      expect(s.model.noticeRevision).toBe(1);
    }).pipe(Effect.scoped, Effect.runSync);
  });
});

describe("SettingsComponent story", () => {
  it("switches themes, handles Google OAuth sign-in/out, and persists defaults", () => {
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
          tempCacheBytes: 4096,
          savedOutputsBytes: 8192,
          saveDirectoryUri: null,
          saveDirectoryLabel: null,
          exportDirectoryUri: "file:///docs/ukit-exports",
        }),
      );

      expect(s.model.savedRevision).toBe(0);
      expect(s.model.tempCacheBytes).toBe(4096);
      expect(s.model.savedOutputsBytes).toBe(8192);

      s.send(SettingsMessage.ClickedPickSaveDirectory())
        .expectExact(PickSaveDirectoryCommand)
        .resolve(
          PickSaveDirectoryCommand,
          SettingsMessage.SucceededUpdateSaveDirectory({
            saveDirectoryUri: "content://tree/primary%3ADownload%2FuKit",
            saveDirectoryLabel: "Download/uKit",
            exportDirectoryUri: "content://tree/primary%3ADownload%2FuKit",
          }),
        );
      expect(s.model.saveDirectoryLabel).toBe("Download/uKit");
      expect(s.model.savedRevision).toBe(1);

      s.send(SettingsMessage.ClickedResetSaveDirectory())
        .expectExact(ResetSaveDirectoryCommand)
        .resolve(
          ResetSaveDirectoryCommand,
          SettingsMessage.SucceededUpdateSaveDirectory({
            saveDirectoryUri: null,
            saveDirectoryLabel: null,
            exportDirectoryUri: "file:///docs/ukit-exports",
          }),
        );
      expect(s.model.saveDirectoryUri).toBeNull();
      expect(s.model.savedRevision).toBe(2);

      s.send(SettingsMessage.SelectedTheme({ themeId: "sage-forest" }))
        .expectExact(SetThemeCommand)
        .resolve(SetThemeCommand, SettingsMessage.SucceededSaveSettings());
      expect(s.model.themeId).toBe("sage-forest");
      expect(s.model.savedRevision).toBe(3);

      s.send(SettingsMessage.UpdatedWorkspaceLabel({ value: "Studio Tablet" }))
        .expectExact(SaveSettingsCommand)
        .resolve(
          SaveSettingsCommand,
          SettingsMessage.SucceededSaveSettings(),
        );
      expect(s.model.workspaceLabel).toBe("Studio Tablet");
      expect(s.model.savedRevision).toBe(4);

      s.send(SettingsMessage.ClickedSignInGoogle())
        .expectExact(SignInGoogleCommand)
        .resolve(
          SignInGoogleCommand,
          SettingsMessage.SucceededSignIn({
            user: {
              provider: "google",
              id: "g-123",
              displayName: "Alex Mercer",
              email: "alex@example.com",
              avatarUrl: null,
              signedInAt: 1700000000000,
            },
          }),
        );
      expect(s.model.authUser?.provider).toBe("google");
      expect(s.model.authUser?.displayName).toBe("Alex Mercer");

      s.send(SettingsMessage.ClickedSignOut())
        .expectExact(SignOutCommand)
        .resolve(SignOutCommand, SettingsMessage.SucceededSignOut());
      expect(s.model.authUser).toBeNull();

      s.send(SettingsMessage.ToggledAutoDeleteTemp({ checked: true }))
        .expectExact(SaveSettingsCommand)
        .resolve(
          SaveSettingsCommand,
          SettingsMessage.SucceededSaveSettings(),
        );

      expect(s.model.autoDeleteTempAfterShare).toBe(true);
      expect(s.model.savedRevision).toBe(5);

      s.send(SettingsMessage.ToggledHaptics({ checked: false }))
        .expectExact(SaveSettingsCommand)
        .resolve(
          SaveSettingsCommand,
          SettingsMessage.SucceededSaveSettings(),
        );
      expect(s.model.hapticsEnabled).toBe(false);
      expect(s.model.savedRevision).toBe(6);

      s.send(
        SettingsMessage.SelectedMaxImageResolution({ resolution: "1080" }),
      )
        .expectExact(SaveSettingsCommand)
        .resolve(
          SaveSettingsCommand,
          SettingsMessage.SucceededSaveSettings(),
        );
      expect(s.model.defaultMaxImageResolution).toBe("1080");
      expect(s.model.savedRevision).toBe(7);

      s.send(SettingsMessage.SelectedFilenamePattern({ pattern: "ukit" }))
        .expectExact(SaveSettingsCommand)
        .resolve(
          SaveSettingsCommand,
          SettingsMessage.SucceededSaveSettings(),
        );
      expect(s.model.filenamePattern).toBe("ukit");
      expect(s.model.savedRevision).toBe(8);

      s.send(SettingsMessage.ClickedClearTempCache())
        .expectExact(ClearTempCacheCommand)
        .resolve(
          ClearTempCacheCommand,
          SettingsMessage.SucceededClearTempCache({ freedBytes: 4096 }),
        );
      expect(s.model.tempCacheBytes).toBe(0);
      expect(s.model.noticeMessage).toContain("Cache Cleared");

      s.send(SettingsMessage.ClickedClearSavedOutputs())
        .expectExact(ClearSavedOutputsCommand)
        .resolve(
          ClearSavedOutputsCommand,
          SettingsMessage.SucceededClearSavedOutputs({ freedBytes: 8192 }),
        );
      expect(s.model.savedOutputsBytes).toBe(0);
      expect(s.model.noticeMessage).toContain("Outputs Cleared");

      expect(s.model.expandedSection).toBeNull();
      s.send(SettingsMessage.ToggledSettingsSection({ section: "theme" }));
      expect(s.model.expandedSection).toBe("theme");
      s.send(SettingsMessage.ToggledSettingsSection({ section: "quality" }));
      expect(s.model.expandedSection).toBe("quality");
      s.send(SettingsMessage.ToggledSettingsSection({ section: "quality" }));
      expect(s.model.expandedSection).toBeNull();
    }).pipe(Effect.scoped, Effect.runSync);
  });
});

describe("UCamComponent story", () => {
  it("captures scan batch, switches enhancement preset, exports PDF, and hands off to Workspace", () => {
    Effect.gen(function* () {
      const s = yield* Story.make(UCamComponent, {});
      s.expectExact(LoadUCamDefaultsCommand).resolve(
        LoadUCamDefaultsCommand,
        UCamMessage.LoadedDefaults({
          themeId: "charcoal",
          pdfPageSize: "A4",
          saveDirectoryUri: null,
          saveDirectoryLabel: null,
        }),
      );

      s.send(UCamMessage.ClickedScanCamera({ preset: "magic-color" }))
        .expectExact(CaptureCameraScanCommand)
        .resolve(
          CaptureCameraScanCommand,
          UCamMessage.SucceededAddScannedPages({
            pages: [
              {
                id: "scan-1",
                originalUri: "file:///cache/raw-1.jpg",
                enhancedUri: "file:///cache/scan-magic-1.png",
                name: "receipt-1.jpg",
                size: 420_000,
                mimeType: "image/png",
                preset: "magic-color",
                cropMode: "full",
                width: 1200,
                height: 1600,
              },
            ],
          }),
        );

      expect(s.model.pages).toHaveLength(1);
      expect(s.model.activePreset).toBe("magic-color");

      s.send(UCamMessage.SelectedPreset({ preset: "bw-document" }))
        .expectExact(EnhanceScanPageCommand)
        .resolve(
          EnhanceScanPageCommand,
          UCamMessage.SucceededEnhancePage({
            pageId: "scan-1",
            enhancedUri: "file:///cache/scan-bw-1.jpg",
            size: 185_000,
            mimeType: "image/jpeg",
            preset: "bw-document",
            cropMode: "full",
            width: 1200,
            height: 1600,
          }),
        );

      expect(s.model.pages[0]?.preset).toBe("bw-document");
      expect(s.model.pages[0]?.enhancedUri).toBe("file:///cache/scan-bw-1.jpg");

      expect(s.model.outputFileName).toBe("ukit-scan");
      s.send(UCamMessage.UpdatedOutputFileName({ name: "tax-receipt.pdf" }));
      expect(s.model.outputFileName).toBe("tax-receipt");
      s.send(UCamMessage.ClickedExportPdf())
        .expectExact(ExportScannedPdfCommand)
        .resolve(
          ExportScannedPdfCommand,
          UCamMessage.SucceededExportPdf({
            pdf: {
              id: "ucam-pdf-1",
              uri: "file:///cache/ukit/tax-receipt.pdf",
              name: "tax-receipt.pdf",
              size: 210_000,
              savedUri: "file:///docs/ukit-exports/tax-receipt.pdf",
            },
          }),
        );
      expect(s.model.exportedPdf?.name).toBe("tax-receipt.pdf");
      expect(s.model.noticeMessage).toBe("Saved · tax-receipt.pdf");
      expect(s.model.noticeRevision).toBeGreaterThan(0);

      s.send(UCamMessage.ClickedOpenInWorkspace())
        .expectExact(OpenScansInWorkspaceCommand)
        .resolve(
          OpenScansInWorkspaceCommand,
          UCamMessage.SucceededOpenInWorkspace(),
        )
        .emitted(UCamEvents.RequestedOpenWorkspace());
    }).pipe(Effect.scoped, Effect.runSync);
  });
});
