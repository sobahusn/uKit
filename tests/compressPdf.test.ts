import { Effect } from "effect";
import { PDFDocument } from "pdf-lib";
import { describe, expect, it, vi } from "vitest";

vi.mock("../src/core/pdf/pdfJsBridge", () => ({
  renderPdfPageViaWebView: vi.fn(async () => {
    throw new Error("WebView unavailable in headless test");
  }),
  evictPdfFromWebViewCache: vi.fn(),
}));

vi.mock("expo-image-manipulator", () => ({
  SaveFormat: { JPEG: "jpeg", PNG: "png" },
  manipulateAsync: vi.fn(async () => ({
    uri: "file:///cache/mock.jpg",
    width: 400,
    height: 600,
    base64: "/9j/4AAQSkZJRg==",
  })),
}));

vi.mock("../src/core/FileSystemLayer", async () => {
  const { Context } = await import("effect");
  return {
    FileSystemService: Context.Service("FileSystemService"),
  };
});

import { FileSystemService } from "../src/core/FileSystemLayer";
import {
  compressPdf,
  estimateCompressedPdfSize,
} from "../src/core/pdf/compressPdf";

async function makeBloatedPdf(): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.setTitle("Test Document With Metadata Bloat");
  doc.setAuthor("uKit Test Runner");
  doc.setSubject("Compression Benchmark");
  doc.setKeywords(["pdf", "compression", "offline", "benchmark"]);
  for (let i = 0; i < 3; i += 1) {
    const page = doc.addPage([595, 842]);
    page.drawText(`Page ${i + 1} content`, { x: 40, y: 760, size: 16 });
  }
  // Save without object streams so structural compression measurably shrinks it
  return doc.save({ useObjectStreams: false });
}

describe("compressPdf", () => {
  it("produces a valid smaller PDF and emits monotonic progress from 0 to 1", async () => {
    const sourceBytes = await makeBloatedPdf();
    const store = new Map<string, Uint8Array>([
      ["file:///input/sample.pdf", sourceBytes],
    ]);

    const mockFs = {
      readBytes: (uri: string) =>
        Effect.sync(() => {
          const data = store.get(uri);
          if (!data) throw new Error(`Missing file: ${uri}`);
          return data;
        }),
      writeBytes: (uri: string, bytes: Uint8Array) =>
        Effect.sync(() => {
          store.set(uri, bytes);
          return uri;
        }),
      getFileSize: (uri: string) =>
        Effect.sync(() => store.get(uri)?.byteLength ?? 0),
      createTempFileUri: (name: string) =>
        Effect.succeed(`file:///cache/${name}`),
    };

    const progressValues: number[] = [];
    const result = await Effect.runPromise(
      compressPdf(
        "file:///input/sample.pdf",
        "recommended",
        "file:///cache/sample-compressed.pdf",
        (p) => {
          progressValues.push(p);
        },
      ).pipe(Effect.provideService(FileSystemService, mockFs as never)),
    );

    expect(result.uri).toBe("file:///cache/sample-compressed.pdf");
    expect(result.name).toBe("sample-compressed.pdf");
    expect(result.mimeType).toBe("application/pdf");
    expect(result.pageCount).toBe(3);
    expect(result.originalSize).toBe(sourceBytes.byteLength);
    expect(result.size).toBeGreaterThan(0);
    expect(result.size).toBeLessThan(result.originalSize);

    const writtenBytes = store.get("file:///cache/sample-compressed.pdf");
    expect(writtenBytes).toBeDefined();
    const outDoc = await PDFDocument.load(writtenBytes!);
    expect(outDoc.getPageCount()).toBe(3);

    expect(progressValues.length).toBeGreaterThanOrEqual(4);
    expect(progressValues[0]).toBeLessThan(0.1);
    expect(progressValues[progressValues.length - 1]).toBe(1);
    for (let i = 1; i < progressValues.length; i += 1) {
      expect(progressValues[i]!).toBeGreaterThanOrEqual(progressValues[i - 1]!);
    }
  });

  it("estimates smaller output sizes for more aggressive presets", () => {
    const light = estimateCompressedPdfSize(1_000_000, "light");
    const recommended = estimateCompressedPdfSize(1_000_000, "recommended");
    const extreme = estimateCompressedPdfSize(1_000_000, "extreme");

    expect(light.estimatedBytes).toBeGreaterThan(recommended.estimatedBytes);
    expect(recommended.estimatedBytes).toBeGreaterThan(extreme.estimatedBytes);
    expect(extreme.reductionPercent).toBeGreaterThan(
      recommended.reductionPercent,
    );
    expect(recommended.reductionPercent).toBeGreaterThan(
      light.reductionPercent,
    );
  });
});
