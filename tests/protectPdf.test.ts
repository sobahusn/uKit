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
  evaluatePasswordStrength,
  protectPdf,
} from "../src/core/pdf/protectPdf";

async function makeSamplePdf(): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.setTitle("Confidential Report");
  const page = doc.addPage([595, 842]);
  page.drawText("Secret content", { x: 48, y: 760, size: 16 });
  return doc.save();
}

describe("protectPdf", () => {
  it("encrypts PDF with /Encrypt dictionary and emits progress 0 -> 1", async () => {
    const sourceBytes = await makeSamplePdf();
    const store = new Map<string, Uint8Array>([
      ["file:///input/report.pdf", sourceBytes],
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

    const progressValues: number[] = [];
    const result = await Effect.runPromise(
      protectPdf(
        "file:///input/report.pdf",
        "uKit@2026!",
        "file:///cache/report-protected.pdf",
        (p) => {
          progressValues.push(p);
        },
      ).pipe(Effect.provideService(FileSystemService, mockFs as never)),
    );

    expect(result.uri).toBe("file:///cache/report-protected.pdf");
    expect(result.name).toBe("report-protected.pdf");
    expect(result.mimeType).toBe("application/pdf");
    expect(result.pageCount).toBe(1);
    expect(result.size).toBeGreaterThan(0);

    const encryptedBytes = store.get("file:///cache/report-protected.pdf");
    expect(encryptedBytes).toBeDefined();

    const rawText = Buffer.from(encryptedBytes!).toString("latin1");
    expect(rawText).toContain("/Encrypt");
    expect(rawText).toContain("/Filter /Standard");

    // Standard pdf-lib load without ignoreEncryption must reject encrypted PDFs
    await expect(PDFDocument.load(encryptedBytes!)).rejects.toThrow(/encrypted/i);

    expect(progressValues.length).toBeGreaterThanOrEqual(4);
    expect(progressValues[0]).toBeLessThan(0.1);
    expect(progressValues[progressValues.length - 1]).toBe(1);
    for (let i = 1; i < progressValues.length; i += 1) {
      expect(progressValues[i]!).toBeGreaterThanOrEqual(progressValues[i - 1]!);
    }
  });

  it("rejects empty passwords", async () => {
    const mockFs = {
      readBytes: () => Effect.succeed(new Uint8Array()),
      writeBytes: (uri: string) => Effect.succeed(uri),
      getFileSize: () => Effect.succeed(0),
    };

    await expect(
      Effect.runPromise(
        protectPdf(
          "file:///input/report.pdf",
          "",
          "file:///cache/report-protected.pdf",
        ).pipe(Effect.provideService(FileSystemService, mockFs as never)),
      ),
    ).rejects.toThrow(/Password cannot be empty/);
  });

  it("evaluates password strength levels accurately", () => {
    expect(evaluatePasswordStrength("123").label).toBe("Weak");
    expect(evaluatePasswordStrength("abc123").label).toBe("Good");
    expect(evaluatePasswordStrength("My$ecurePDF99").label).toBe("Strong");
  });
});
