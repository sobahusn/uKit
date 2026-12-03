import { Effect, Exit, Layer } from "effect";
import { PDFDocument } from "pdf-lib";
import QRCode from "qrcode";
import { describe, expect, it, vi } from "vitest";

const mockLegacyRead = vi.hoisted(() => vi.fn());
const mockFileBytes = vi.hoisted(() => vi.fn());
const mockRenderPageAsync = vi.hoisted(() => vi.fn());
const mockSafCreate = vi.hoisted(() =>
  vi.fn(async (_dir: string, stem: string, _mime: string) => `content://saved/${stem}`),
);
const mockLegacyWrite = vi.hoisted(() => vi.fn(async () => undefined));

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

vi.mock("expo-print", () => ({
  printToFileAsync: vi.fn(),
}));

vi.mock("../modules/ukit-pdf-renderer", () => ({
  renderPageAsync: mockRenderPageAsync,
  isPdfRendererAvailable: vi.fn(() => true),
}));

vi.mock("expo-file-system", () => ({
  Directory: class {},
  File: class {
    uri: string;
    constructor(uri: string) {
      this.uri = uri;
    }
    bytes() {
      return mockFileBytes(this.uri);
    }
    base64() {
      return Promise.reject(new Error("base64 disabled in test"));
    }
  },
  Paths: { cache: {}, document: {} },
}));

vi.mock("expo-file-system/legacy", () => ({
  readAsStringAsync: mockLegacyRead,
  writeAsStringAsync: mockLegacyWrite,
  copyAsync: vi.fn(),
  getInfoAsync: vi.fn(async () => ({ exists: false })),
  StorageAccessFramework: {
    createFileAsync: mockSafCreate,
  },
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

vi.mock("expo-haptics", () => ({
  ImpactFeedbackStyle: { Light: "light" },
  NotificationFeedbackType: { Success: "success" },
  impactAsync: vi.fn(async () => undefined),
  selectionAsync: vi.fn(async () => undefined),
  notificationAsync: vi.fn(async () => undefined),
}));

import { ImageManipulator } from "expo-image-manipulator";
import {
  computeAspectCropRect,
  computeContainBounds,
  computeFitResizeDimensions,
  deduplicateArchiveName,
  encodeQrMatrixToPng,
  EnginesLive,
  EnginesService,
  formatPageRange,
  inspectImageBytesMetadata,
  mapPreviewCropToSourcePixels,
  markdownToHtml,
  parsePageRange,
  parseSelectedPages,
  sanitizeCropRect,
  sanitizeExtractedEntryName,
} from "../src/core/EnginesLayer";
import {
  base64ToBytes,
  buildUriCandidates,
  bytesToBase64,
  FileSystemLive,
  FileSystemService,
  formatSaveDirectoryLabel,
  resolveOutputFileName,
  stripOutputExtensionInput,
} from "../src/core/FileSystemLayer";
import {
  formatBaseFilenameWithPattern,
  resolveMaxDimensionPixels,
} from "../src/core/SettingsLayer";
import { computeDocumentCropRect } from "../src/features/ucam/UCam.commands";
import {
  getThemeStatusBarStyle,
  resolveThemeTokenForColor,
  THEMES,
} from "../src/theme/themes";

describe("EnginesLayer helpers", () => {
  it("parses valid 1-based page ranges into deduplicated 0-based indices", () => {
    const result = Effect.runSync(parsePageRange("1-3, 5, 2", 6));
    expect(result).toEqual([0, 1, 2, 4]);
  });

  it("fails with InvalidPageRangeError on out-of-bounds or reversed ranges", () => {
    const outOfBounds = Effect.runSyncExit(parsePageRange("1-8", 5));
    expect(Exit.isFailure(outOfBounds)).toBe(true);

    const reversed = Effect.runSyncExit(parsePageRange("4-2", 5));
    expect(Exit.isFailure(reversed)).toBe(true);

    const empty = Effect.runSyncExit(parsePageRange("   ", 5));
    expect(Exit.isFailure(empty)).toBe(true);
  });

  it("converts markdown to clean printable HTML with escaped entities", () => {
    const html = markdownToHtml(
      "# Hello **uKit**\n\n- Item `one`\n- <script>alert(1)</script>",
      "Sample",
    );
    expect(html).toContain("<title>Sample</title>");
    expect(html).toContain("<h1>Hello <strong>uKit</strong></h1>");
    expect(html).toContain("<li>Item <code>one</code></li>");
    expect(html).toContain("&lt;script&gt;alert(1)&lt;/script&gt;");
    expect(html).not.toContain("<script>");
  });

  it("detects JPEG EXIF APP1 headers and GPS pointers", () => {
    // Construct a minimal JPEG header with APP1 Exif + little-endian IFD0 containing GPS tag (0x8825)
    const jpeg = new Uint8Array([
      0xff, 0xd8, // SOI
      0xff, 0xe1, 0x00, 0x20, // APP1 length 32
      0x45, 0x78, 0x69, 0x66, 0x00, 0x00, // Exif\0\0
      0x49, 0x49, 0x2a, 0x00, // Little-endian TIFF
      0x08, 0x00, 0x00, 0x00, // IFD0 offset = 8
      0x01, 0x00, // 1 entry
      0x25, 0x88, // tag GPSInfoIFDPointer (0x8825)
      0x04, 0x00, // LONG
      0x01, 0x00, 0x00, 0x00, // count 1
      0x1a, 0x00, 0x00, 0x00, // value
      0xff, 0xda, // SOS
    ]);
    const summary = inspectImageBytesMetadata(jpeg, "photo.jpg");
    expect(summary.formatLabel).toBe("JPEG");
    expect(summary.hasMetadata).toBe(true);
    expect(summary.hasGps).toBe(true);
    expect(summary.tags.some((t) => t.key === "EXIF Segment")).toBe(true);
    expect(summary.tags.some((t) => t.key === "GPS Location")).toBe(true);
  });

  it("rejects zip-slip traversal paths and deduplicates names safely", () => {
    const used = new Set<string>();
    expect(sanitizeExtractedEntryName("../../etc/passwd", used)).toBeNull();
    expect(sanitizeExtractedEntryName("/abs/path.txt", used)).toBeNull();
    expect(sanitizeExtractedEntryName("docs/report.pdf", used)).toBe(
      "report.pdf",
    );
    expect(sanitizeExtractedEntryName("nested/report.pdf", used)).toBe(
      "report-2.pdf",
    );
    expect(deduplicateArchiveName("photo.png", used)).toBe("photo.png");
    expect(deduplicateArchiveName("photo.png", used)).toBe("photo-2.png");
  });

  it("encodes a QR matrix to a valid offline PNG image buffer", () => {
    const qr = QRCode.create("https://ukit.local", { errorCorrectionLevel: "M" });
    const { bytes, dimension } = encodeQrMatrixToPng(qr.modules, 256, 2);

    // Valid PNG magic bytes 89 50 4E 47 0D 0A 1A 0A
    expect(Array.from(bytes.slice(0, 8))).toEqual([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
    ]);
    // IHDR chunk follows right after signature
    const ihdrType = String.fromCharCode(bytes[12]!, bytes[13]!, bytes[14]!, bytes[15]!);
    expect(ihdrType).toBe("IHDR");
    const widthFromIhdr =
      ((bytes[16]! << 24) |
        (bytes[17]! << 16) |
        (bytes[18]! << 8) |
        bytes[19]!) >>>
      0;
    expect(widthFromIhdr).toBe(dimension);
    expect(dimension).toBeGreaterThan(0);
  });

  it("round-trips base64 bytes and builds decoded URI candidates", () => {
    const sample = new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x37]);
    const encoded = bytesToBase64(sample);
    expect(base64ToBytes(encoded)).toEqual(sample);

    const candidates = buildUriCandidates("file:///cache/my%20doc.pdf");
    expect(candidates).toContain("file:///cache/my%20doc.pdf");
    expect(candidates).toContain("file:///cache/my doc.pdf");
  });

  it("falls back to legacy readAsStringAsync when File.bytes throws", async () => {
    const pdfHeader = new Uint8Array([0x25, 0x50, 0x44, 0x46]); // %PDF
    mockFileBytes.mockRejectedValueOnce(new Error("Native File.bytes failed"));
    mockLegacyRead.mockResolvedValueOnce(bytesToBase64(pdfHeader));

    const result = await Effect.runPromise(
      Effect.gen(function* () {
        const fs = yield* FileSystemService;
        return yield* fs.readBytes("file:///cache/test.pdf");
      }).pipe(Effect.provide(FileSystemLive)),
    );

    expect(result).toEqual(pdfHeader);
    expect(mockLegacyRead).toHaveBeenCalledWith("file:///cache/test.pdf", {
      encoding: "base64",
    });
  });

  it("formats and parses 1-based page selections bidirectionally", () => {
    expect(formatPageRange([5, 1, 3, 2, 3])).toBe("1-3, 5");
    expect(formatPageRange([])).toBe("");
    expect(parseSelectedPages("1-3, 5, 99", 6)).toEqual([1, 2, 3, 5]);
    expect(parseSelectedPages("   ", 6)).toEqual([]);
  });

  it("generates indexed PDF page preview thumbnails via UkitPdfRenderer", async () => {
    const sampleDoc = await PDFDocument.create();
    sampleDoc.addPage([200, 300]);
    sampleDoc.addPage([200, 300]);
    const sampleBytes = await sampleDoc.save();
    mockFileBytes.mockResolvedValueOnce(sampleBytes);
    mockRenderPageAsync
      .mockResolvedValueOnce({ uri: "file:///cache/p1.jpg", width: 240, height: 320 })
      .mockResolvedValueOnce({ uri: "file:///cache/p2.jpg", width: 240, height: 320 });

    const thumbs = await Effect.runPromise(
      Effect.gen(function* () {
        const engines = yield* EnginesService;
        return yield* engines.getPdfPageThumbnails("file:///cache/doc.pdf", {
          maxWidth: 320,
          maxHeight: 420,
        });
      }).pipe(Effect.provide(EnginesLive), Effect.provide(FileSystemLive)),
    );

    expect(thumbs).toEqual([
      { pageNumber: 1, uri: "file:///cache/p1.jpg", width: 240, height: 320 },
      { pageNumber: 2, uri: "file:///cache/p2.jpg", width: 240, height: 320 },
    ]);
  });

  it("sanitizes custom output filenames while preserving extension and formats save directory labels", () => {
    expect(resolveOutputFileName("my final report", "ukit-merged.pdf")).toBe(
      "my_final_report.pdf",
    );
    expect(resolveOutputFileName("my-report.pdf", "ukit-merged.pdf")).toBe(
      "my-report.pdf",
    );
    expect(resolveOutputFileName("   ", "ukit-merged.pdf")).toBe(
      "ukit-merged.pdf",
    );

    expect(formatSaveDirectoryLabel(null)).toBe("Default Downloads");
    expect(
      formatSaveDirectoryLabel(
        "content://com.android.externalstorage.documents/tree/primary%3ADownload%2FuKit",
      ),
    ).toBe("Download/uKit");
  });

  it("computes portrait A4 crop rectangles for UCam document framing", () => {
    expect(computeDocumentCropRect(2000, 1500, "full")).toBeUndefined();
    const cropped = computeDocumentCropRect(2000, 1500, "a4-crop");
    expect(cropped).toBeDefined();
    expect(cropped?.height).toBe(1500);
    expect(cropped?.width).toBeLessThan(2000);
    expect(cropped?.originX).toBeGreaterThan(0);
  });

  it("sanitizes custom image crop rects and computes aspect-locked crop rectangles", () => {
    expect(
      sanitizeCropRect(
        { originX: -10.4, originY: 12.6, width: 5000, height: 400.2 },
        1600,
        1200,
      ),
    ).toEqual({
      originX: 0,
      originY: 13,
      width: 1600,
      height: 400,
    });

    expect(computeAspectCropRect(1600, 1200, "free")).toBeUndefined();
    expect(computeAspectCropRect(1600, 1200, "1:1")).toEqual({
      originX: 200,
      originY: 0,
      width: 1200,
      height: 1200,
    });
    expect(computeAspectCropRect(1600, 1200, "16:9")).toEqual({
      originX: 0,
      originY: 150,
      width: 1600,
      height: 900,
    });
  });

  it("computes letterboxed contain bounds and maps preview crop boxes to exact source pixels", () => {
    // 4000x2000 (2:1) inside a 320x340 viewport -> width 320, height 160, centered vertically at y=90
    const landscapeBounds = computeContainBounds(320, 340, 4000, 2000);
    expect(landscapeBounds).toEqual({
      renderedWidth: 320,
      renderedHeight: 160,
      offsetX: 0,
      offsetY: 90,
      scale: 0.08,
    });

    // Portrait 1500x3000 (1:2) inside 320x340 -> height 340, width 170, centered horizontally at x=75
    const portraitBounds = computeContainBounds(320, 340, 1500, 3000);
    expect(portraitBounds.renderedWidth).toBeCloseTo(170, 5);
    expect(portraitBounds.renderedHeight).toBeCloseTo(340, 5);
    expect(portraitBounds.offsetX).toBeCloseTo(75, 5);
    expect(portraitBounds.offsetY).toBeCloseTo(0, 5);

    // Crop box spanning originX=40, originY=20, width=160, height=80 in 320x160 rendered box -> half scale of 4000x2000
    expect(
      mapPreviewCropToSourcePixels({
        cropBox: { originX: 40, originY: 20, width: 160, height: 80 },
        renderedWidth: 320,
        renderedHeight: 160,
        naturalWidth: 4000,
        naturalHeight: 2000,
      }),
    ).toEqual({
      originX: 500,
      originY: 250,
      width: 2000,
      height: 1000,
    });

    // Handles out-of-bounds floating-point edges cleanly without exceeding image dimensions
    expect(
      mapPreviewCropToSourcePixels({
        cropBox: { originX: -12, originY: 80, width: 350, height: 95 },
        renderedWidth: 320,
        renderedHeight: 160,
        naturalWidth: 4000,
        naturalHeight: 2000,
      }),
    ).toEqual({
      originX: 0,
      originY: 1000,
      width: 4000,
      height: 1000,
    });
  });

  it("rescales and clamps custom crop rects against actual decoded bitmap dimensions in manipulateImage", async () => {
    const mockCrop = vi.fn();
    const mockSaveAsync = vi.fn(async () => ({
      uri: "file:///cache/cropped.jpg",
      width: 1000,
      height: 500,
    }));
    const mockRelease = vi.fn();
    const manipulateSpy = vi.mocked(ImageManipulator.manipulate);
    manipulateSpy.mockReset();

    // First call probes true bitmap size (2000x1000); second applies crop & saves
    let callIndex = 0;
    manipulateSpy.mockImplementation(() => {
      callIndex += 1;
      if (callIndex === 1) {
        return {
          renderAsync: async () => ({
            width: 2000,
            height: 1000,
            release: mockRelease,
          }),
        } as unknown as ReturnType<typeof ImageManipulator.manipulate>;
      }
      const ctx = {
        crop: vi.fn((rect) => {
          mockCrop(rect);
          return ctx;
        }),
        resize: vi.fn(() => ctx),
        renderAsync: vi.fn(async () => ({
          saveAsync: mockSaveAsync,
          release: mockRelease,
        })),
      };
      return ctx as unknown as ReturnType<typeof ImageManipulator.manipulate>;
    });

    const mockFsLayer = Layer.mock(FileSystemService)({
      createTempFileUri: (fileName) =>
        Effect.succeed(`file:///cache/ukit/${fileName}`),
      copyFile: (_sourceUri, targetUri) => Effect.succeed(targetUri),
      getFileSize: () => Effect.succeed(24_576),
    });

    const result = await Effect.runPromise(
      Effect.gen(function* () {
        const engines = yield* EnginesService;
        return yield* engines.manipulateImage("file:///cache/source.jpg", {
          format: "jpeg",
          quality: 90,
          outputName: "cropped.jpg",
          sourceWidth: 1000,
          sourceHeight: 500,
          crop: { originX: 100, originY: 50, width: 500, height: 250 },
        });
      }).pipe(
        Effect.provide(EnginesLive),
        Effect.provide(mockFsLayer),
      ),
    );

    // Since decoded bitmap is 2000x1000 (2x reported 1000x500), crop scales accurately to 2x pixels
    expect(mockCrop).toHaveBeenCalledWith({
      originX: 200,
      originY: 100,
      width: 1000,
      height: 500,
    });
    expect(mockSaveAsync).toHaveBeenCalled();
    expect(mockRelease).toHaveBeenCalledTimes(2);
    expect(result.uri).toBe("file:///cache/ukit/cropped.jpg");
    expect(result.size).toBe(24_576);
  });

  it("strips typed extensions from base filename input and enforces locked extensions on resolve & saveToDevice", async () => {
    expect(stripOutputExtensionInput("my-report.pdf")).toBe("my-report");
    expect(stripOutputExtensionInput("holiday-photo.PNG")).toBe("holiday-photo");
    expect(stripOutputExtensionInput("release.v1.2")).toBe("release.v1.2");
    expect(stripOutputExtensionInput("archive.jpg.zip")).toBe("archive");

    // Replacing mismatched extensions & preserving locked extension
    expect(
      resolveOutputFileName("my-photo.png", "converted.jpg", "jpg"),
    ).toBe("my-photo.jpg");
    expect(
      resolveOutputFileName("annual-summary", "ukit-merged.pdf", "pdf"),
    ).toBe("annual-summary.pdf");
    expect(
      resolveOutputFileName("   ", "ukit-archive.zip", "zip"),
    ).toBe("ukit-archive.zip");

    // Enforces locked extension inside saveToDevice even if customFileName lacks or mismatches extension
    mockFileBytes.mockResolvedValueOnce(new Uint8Array([1, 2, 3, 4]));
    mockSafCreate.mockClear();
    mockLegacyWrite.mockClear();

    const savedPdf = await Effect.runPromise(
      Effect.gen(function* () {
        const fs = yield* FileSystemService;
        return yield* fs.saveToDevice(
          "file:///cache/ukit/doc-tmp",
          "invoice.png",
          "content://com.android.externalstorage.documents/tree/primary%3ADownload",
          "application/pdf",
        );
      }).pipe(Effect.provide(FileSystemLive)),
    );

    expect(savedPdf.fileName).toBe("invoice.pdf");
    expect(mockSafCreate).toHaveBeenCalledWith(
      "content://com.android.externalstorage.documents/tree/primary%3ADownload",
      "invoice",
      "application/pdf",
    );

    mockFileBytes.mockResolvedValueOnce(new Uint8Array([5, 6, 7, 8]));
    const savedWebp = await Effect.runPromise(
      Effect.gen(function* () {
        const fs = yield* FileSystemService;
        return yield* fs.saveToDevice(
          "file:///cache/ukit/photo-tmp.webp",
          "portrait-shot",
          "content://com.android.externalstorage.documents/tree/primary%3ADownload",
          "image/webp",
        );
      }).pipe(Effect.provide(FileSystemLive)),
    );
    expect(savedWebp.fileName).toBe("portrait-shot.webp");
  });

  it("computes theme tokens, status bar contrast, filename patterns, and max-resolution downscaling", async () => {
    expect(getThemeStatusBarStyle(THEMES.charcoal)).toBe("light");
    expect(getThemeStatusBarStyle(THEMES["material-light"])).toBe("dark");
    expect(getThemeStatusBarStyle(THEMES["amoled-obsidian"])).toBe("light");
    expect(
      resolveThemeTokenForColor(THEMES.charcoal, THEMES.charcoal.colors.bg.surface),
    ).toBe("bgSurface");
    expect(
      resolveThemeTokenForColor(
        THEMES["sage-forest"],
        THEMES["sage-forest"].colors.ink.primary,
      ),
    ).toBe("inkPrimary");

    expect(formatBaseFilenameWithPattern("report-split", "original")).toBe(
      "report-split",
    );
    expect(formatBaseFilenameWithPattern("report-split", "ukit")).toBe(
      "uKit_report-split",
    );
    expect(formatBaseFilenameWithPattern("ukit-merged", "ukit")).toBe(
      "uKit_merged",
    );
    expect(
      formatBaseFilenameWithPattern(
        "receipt",
        "date",
        new Date(2026, 10, 29),
      ),
    ).toBe("2026-11-29_receipt");

    expect(resolveMaxDimensionPixels("original")).toBeUndefined();
    expect(resolveMaxDimensionPixels("2048")).toBe(2048);
    expect(resolveMaxDimensionPixels("1080")).toBe(1080);

    expect(computeFitResizeDimensions(4000, 2000, 1080)).toEqual({
      width: 1080,
      height: 540,
    });
    expect(computeFitResizeDimensions(800, 600, 1080)).toBeUndefined();

    const mockResize = vi.fn();
    const mockSaveAsync = vi.fn(async () => ({
      uri: "file:///cache/resized.jpg",
      width: 1080,
      height: 540,
    }));
    const mockRelease = vi.fn();
    const manipulateSpy = vi.mocked(ImageManipulator.manipulate);
    manipulateSpy.mockReset();

    let step = 0;
    manipulateSpy.mockImplementation(() => {
      step += 1;
      if (step === 1) {
        return {
          renderAsync: async () => ({
            width: 4000,
            height: 2000,
            release: mockRelease,
          }),
        } as unknown as ReturnType<typeof ImageManipulator.manipulate>;
      }
      const ctx = {
        crop: vi.fn(() => ctx),
        resize: vi.fn((opts) => {
          mockResize(opts);
          return ctx;
        }),
        renderAsync: vi.fn(async () => ({
          saveAsync: mockSaveAsync,
          release: mockRelease,
        })),
      };
      return ctx as unknown as ReturnType<typeof ImageManipulator.manipulate>;
    });

    const mockFsLayer = Layer.mock(FileSystemService)({
      createTempFileUri: (name) => Effect.succeed(`file:///cache/ukit/${name}`),
      copyFile: (_src, target) => Effect.succeed(target),
      getFileSize: () => Effect.succeed(18_432),
    });

    await Effect.runPromise(
      Effect.gen(function* () {
        const engines = yield* EnginesService;
        return yield* engines.manipulateImage("file:///cache/photo.jpg", {
          format: "jpeg",
          quality: 80,
          maxDimension: 1080,
          outputName: "downscaled.jpg",
        });
      }).pipe(Effect.provide(EnginesLive), Effect.provide(mockFsLayer)),
    );

    expect(mockResize).toHaveBeenCalledWith({ width: 1080, height: 540 });
  });
});
