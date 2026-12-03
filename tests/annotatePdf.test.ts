import { Effect } from "effect";
import { PDFDocument } from "pdf-lib";
import { describe, expect, it, vi } from "vitest";

vi.mock("../src/core/FileSystemLayer", async () => {
  const { Context } = await import("effect");
  return {
    FileSystemService: Context.Service("FileSystemService"),
  };
});

import { FileSystemService } from "../src/core/FileSystemLayer";
import {
  type PdfAnnotation,
  applyPdfAnnotations,
} from "../src/core/pdf/annotatePdf";

async function makeBlankPdf(pageCount = 2): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  for (let i = 0; i < pageCount; i += 1) {
    doc.addPage([595, 842]);
  }
  return doc.save();
}

describe("applyPdfAnnotations", () => {
  it("embeds text, highlight rectangles, and freehand paths into a valid PDF", async () => {
    const sourceBytes = await makeBlankPdf(2);
    const store = new Map<string, Uint8Array>([
      ["file:///input/doc.pdf", sourceBytes],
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

    const annotations: readonly PdfAnnotation[] = [
      {
        id: "ann-text-1",
        type: "text",
        pageIndex: 0,
        x: 0.15,
        y: 0.2,
        text: "Approved",
        color: "#EF4444",
        fontSize: 22,
      },
      {
        id: "ann-hl-1",
        type: "highlight",
        pageIndex: 0,
        x: 0.1,
        y: 0.4,
        width: 0.5,
        height: 0.06,
        color: "#F59E0B",
      },
      {
        id: "ann-draw-1",
        type: "draw",
        pageIndex: 1,
        points: [
          { x: 0.2, y: 0.3 },
          { x: 0.4, y: 0.35 },
          { x: 0.6, y: 0.3 },
        ],
        color: "#2563EB",
        strokeWidth: 4,
      },
    ];

    const progressValues: number[] = [];
    const result = await Effect.runPromise(
      applyPdfAnnotations(
        "file:///input/doc.pdf",
        annotations,
        "file:///cache/doc-annotated.pdf",
        (p) => {
          progressValues.push(p);
        },
      ).pipe(Effect.provideService(FileSystemService, mockFs as never)),
    );

    expect(result.uri).toBe("file:///cache/doc-annotated.pdf");
    expect(result.name).toBe("doc-annotated.pdf");
    expect(result.mimeType).toBe("application/pdf");
    expect(result.pageCount).toBe(2);
    expect(result.size).toBeGreaterThan(sourceBytes.byteLength);

    const outBytes = store.get("file:///cache/doc-annotated.pdf");
    expect(outBytes).toBeDefined();
    const outDoc = await PDFDocument.load(outBytes!);
    expect(outDoc.getPageCount()).toBe(2);

    expect(progressValues.length).toBeGreaterThanOrEqual(4);
    expect(progressValues[0]).toBeLessThan(0.1);
    expect(progressValues[progressValues.length - 1]).toBe(1);
    for (let i = 1; i < progressValues.length; i += 1) {
      expect(progressValues[i]!).toBeGreaterThanOrEqual(progressValues[i - 1]!);
    }
  });
});
