import { Effect } from "effect";
import { PDFDocument, PDFName } from "pdf-lib";
import { describe, expect, it, vi } from "vitest";

vi.mock("../src/core/pdf/pdfJsBridge", () => ({
  renderPdfPageViaWebView: vi.fn(async () => {
    throw new Error("WebView unavailable in headless test");
  }),
  evictPdfFromWebViewCache: vi.fn(),
}));

vi.mock("../src/core/FileSystemLayer", async () => {
  const { Context } = await import("effect");
  return {
    FileSystemService: Context.Service("FileSystemService"),
  };
});

import { FileSystemService } from "../src/core/FileSystemLayer";
import {
  type RedactionBox,
  countPdfMetadataTags,
  ghostRedactPdf,
} from "../src/core/pdf/ghostRedact";

async function makePdfWithMetadata(): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.setTitle("Confidential HR Review");
  doc.setAuthor("Jane Doe");
  doc.setSubject("Salary & SSN");
  doc.setKeywords(["confidential", "hr"]);
  doc.setCreator("Internal System");
  doc.setProducer("uKit Fixture");
  doc.setCreationDate(new Date("2026-01-01T00:00:00Z"));
  doc.setModificationDate(new Date("2026-01-02T00:00:00Z"));

  const xmpStream = doc.context.flateStream(
    "<x:xmpmeta xmlns:x='adobe:ns:meta/'></x:xmpmeta>",
  );
  const xmpRef = doc.context.register(xmpStream);
  doc.catalog.set(PDFName.of("Metadata"), xmpRef);

  const page1 = doc.addPage([595, 842]);
  page1.drawText("SSN: 123-45-6789", { x: 50, y: 740, size: 14 });
  doc.addPage([595, 842]);
  return doc.save();
}

describe("ghostRedactPdf", () => {
  it("burns redaction regions, purges all metadata, and returns accurate GhostRedactReport", async () => {
    const sourceBytes = await makePdfWithMetadata();
    const store = new Map<string, Uint8Array>([
      ["file:///input/hr.pdf", sourceBytes],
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
    };

    const regions: readonly RedactionBox[] = [
      { id: "r1", pageIndex: 0, x: 0.08, y: 0.1, width: 0.35, height: 0.05 },
      { id: "r2", pageIndex: 0, x: 0.08, y: 0.2, width: 0.4, height: 0.05 },
    ];

    const progressValues: number[] = [];
    const result = await Effect.runPromise(
      ghostRedactPdf(
        "file:///input/hr.pdf",
        regions,
        { stripMetadata: true, burnPagesMode: "redacted-only" },
        "file:///cache/hr-redacted.pdf",
        (p) => {
          progressValues.push(p);
        },
      ).pipe(Effect.provideService(FileSystemService, mockFs as never)),
    );

    expect(result.uri).toBe("file:///cache/hr-redacted.pdf");
    expect(result.name).toBe("hr-redacted.pdf");
    expect(result.mimeType).toBe("application/pdf");
    expect(result.pageCount).toBe(2);
    expect(result.report.redactedRegionCount).toBe(2);
    expect(result.report.burnedPageCount).toBe(1);
    expect(result.report.strippedMetadataCount).toBeGreaterThanOrEqual(8);

    const outBytes = store.get("file:///cache/hr-redacted.pdf");
    expect(outBytes).toBeDefined();
    const outDoc = await PDFDocument.load(outBytes!, { updateMetadata: false });
    expect(outDoc.getPageCount()).toBe(2);
    expect(countPdfMetadataTags(outDoc)).toBe(0);
    expect(outDoc.catalog.has(PDFName.of("Metadata"))).toBe(false);

    expect(progressValues.length).toBeGreaterThanOrEqual(4);
    expect(progressValues[0]).toBeLessThan(0.1);
    expect(progressValues[progressValues.length - 1]).toBe(1);
    for (let i = 1; i < progressValues.length; i += 1) {
      expect(progressValues[i]!).toBeGreaterThanOrEqual(progressValues[i - 1]!);
    }
  });
});
