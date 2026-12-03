import { createHash } from "node:crypto";
import { Effect } from "effect";
import { PDFDocument } from "pdf-lib";
import { describe, expect, it, vi } from "vitest";

vi.mock("expo-crypto", () => ({
  CryptoDigestAlgorithm: { SHA256: "SHA-256" },
  digestStringAsync: vi.fn(async (_alg: string, input: string) =>
    createHash("sha256").update(input, "utf8").digest("hex"),
  ),
}));

vi.mock("../src/core/FileSystemLayer", async () => {
  const { Context } = await import("effect");
  return {
    FileSystemService: Context.Service("FileSystemService"),
  };
});

import { FileSystemService } from "../src/core/FileSystemLayer";
import { applyProofSeal, verifyProofSeal } from "../src/core/pdf/proofSeal";

async function makeSamplePdf(): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const page = doc.addPage([595, 842]);
  page.drawText("Contract Agreement v1", { x: 48, y: 760, size: 16 });
  return doc.save();
}

describe("ProofSeal", () => {
  it("seals a PDF and verifies as authentic, then detects tampering when modified", async () => {
    const sourceBytes = await makeSamplePdf();
    const store = new Map<string, Uint8Array>([
      ["file:///input/contract.pdf", sourceBytes],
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
    const sealed = await Effect.runPromise(
      applyProofSeal(
        "file:///input/contract.pdf",
        {
          issuerName: "Alice Legal",
          corner: "bottom-right",
          stampAllPages: true,
        },
        "file:///cache/contract-sealed.pdf",
        (p) => {
          progressValues.push(p);
        },
      ).pipe(Effect.provideService(FileSystemService, mockFs as never)),
    );

    expect(sealed.uri).toBe("file:///cache/contract-sealed.pdf");
    expect(sealed.sha256).toMatch(/^[a-f0-9]{64}$/);
    expect(sealed.issuerName).toBe("Alice Legal");

    expect(progressValues.length).toBeGreaterThanOrEqual(4);
    expect(progressValues[0]).toBeLessThan(0.1);
    expect(progressValues[progressValues.length - 1]).toBe(1);
    for (let i = 1; i < progressValues.length; i += 1) {
      expect(progressValues[i]!).toBeGreaterThanOrEqual(progressValues[i - 1]!);
    }

    // Verify unmodified sealed PDF -> authentic
    const authenticResult = await Effect.runPromise(
      verifyProofSeal("file:///cache/contract-sealed.pdf").pipe(
        Effect.provideService(FileSystemService, mockFs as never),
      ),
    );
    expect(authenticResult.status).toBe("authentic");
    expect(authenticResult.recordedHash).toBe(sealed.sha256);
    expect(authenticResult.computedHash).toBe(sealed.sha256);
    expect(authenticResult.issuerName).toBe("Alice Legal");

    // Tamper with page content after sealing -> tampered
    const sealedBytes = store.get("file:///cache/contract-sealed.pdf")!;
    const tamperedDoc = await PDFDocument.load(sealedBytes, {
      updateMetadata: false,
    });
    tamperedDoc.getPages()[0]?.drawText("FORGED AMOUNT", {
      x: 50,
      y: 680,
      size: 14,
    });
    const tamperedBytes = await tamperedDoc.save({ useObjectStreams: false });
    store.set("file:///cache/contract-tampered.pdf", tamperedBytes);

    const tamperedResult = await Effect.runPromise(
      verifyProofSeal("file:///cache/contract-tampered.pdf").pipe(
        Effect.provideService(FileSystemService, mockFs as never),
      ),
    );
    expect(tamperedResult.status).toBe("tampered");
    expect(tamperedResult.recordedHash).toBe(sealed.sha256);
    expect(tamperedResult.computedHash).not.toBe(sealed.sha256);
  });

  it("returns unsealed for a plain PDF without ProofSeal metadata", async () => {
    const sourceBytes = await makeSamplePdf();
    const store = new Map<string, Uint8Array>([
      ["file:///input/plain.pdf", sourceBytes],
    ]);
    const mockFs = {
      readBytes: (uri: string) =>
        Effect.sync(() => {
          const data = store.get(uri);
          if (!data) throw new Error(`Missing file: ${uri}`);
          return data;
        }),
    };

    const result = await Effect.runPromise(
      verifyProofSeal("file:///input/plain.pdf").pipe(
        Effect.provideService(FileSystemService, mockFs as never),
      ),
    );
    expect(result.status).toBe("unsealed");
    expect(result.recordedHash).toBeNull();
  });
});
