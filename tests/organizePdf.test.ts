import { PDFDocument } from "pdf-lib";
import { describe, expect, it, vi } from "vitest";

vi.mock("react-native-pdf-thumbnail", () => ({
  default: {
    generateAllPages: vi.fn(async () => []),
  },
}));

vi.mock("../src/core/FileSystemLayer", () => ({
  FileSystemService: {},
}));

import { buildOrganizedPdfBytes } from "../src/core/pdf/organizePdf";

async function makeMultiPagePdf(widths: readonly number[]): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  for (const width of widths) {
    doc.addPage([width, 400]);
  }
  return doc.save();
}

describe("organizePdfPages / buildOrganizedPdfBytes", () => {
  it("reorders and filters kept pages accurately via pdf-lib", async () => {
    const sourceBytes = await makeMultiPagePdf([200, 300, 400, 500]);

    // Keep pages 3, 1, 4 (0-based indices 2, 0, 3) and drop page 2 (index 1)
    const organizedBytes = await buildOrganizedPdfBytes(sourceBytes, [2, 0, 3]);
    const outDoc = await PDFDocument.load(organizedBytes);

    expect(outDoc.getPageCount()).toBe(3);
    const outWidths = outDoc.getPages().map((page) => page.getWidth());
    expect(outWidths).toEqual([400, 200, 500]);
  });

  it("rejects empty keptPageIndices and out-of-range indices", async () => {
    const sourceBytes = await makeMultiPagePdf([200, 300]);

    await expect(buildOrganizedPdfBytes(sourceBytes, [])).rejects.toThrow(
      /At least one page/,
    );
    await expect(buildOrganizedPdfBytes(sourceBytes, [0, 5])).rejects.toThrow(
      /Invalid page index 5/,
    );
    await expect(buildOrganizedPdfBytes(sourceBytes, [-1])).rejects.toThrow(
      /Invalid page index -1/,
    );
  });
});
