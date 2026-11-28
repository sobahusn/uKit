import { describe, expect, it } from "vitest";
import {
  detectFileType,
  extractExtension,
  getAvailableActions,
  isActionSupportedForFiles,
} from "../src/utils/mimeDetector";

describe("mimeDetector", () => {
  it("extracts lowercase extensions ignoring query strings and hashes", () => {
    expect(extractExtension("report.PDF?v=1#page=2")).toBe("pdf");
    expect(extractExtension("file:///cache/photo.JPEG")).toBe("jpeg");
    expect(extractExtension("README")).toBe("");
    expect(extractExtension(".hidden")).toBe("");
  });

  it("detects pdf, image, markup, and unsupported files", () => {
    expect(
      detectFileType({ name: "doc.pdf", mimeType: "application/pdf" }),
    ).toEqual({
      category: "pdf",
      mimeType: "application/pdf",
      extension: "pdf",
    });

    expect(detectFileType({ uri: "file:///tmp/pic.webp" })).toEqual({
      category: "image",
      mimeType: "image/webp",
      extension: "webp",
    });

    expect(
      detectFileType({ name: "notes.md", mimeType: "text/x-markdown" }),
    ).toEqual({
      category: "markup",
      mimeType: "text/markdown",
      extension: "md",
    });

    expect(detectFileType({ name: "archive.zip" }).category).toBe(
      "unsupported",
    );
  });

  it("returns contextual actions for single and multiple files", () => {
    expect(getAvailableActions([])).toEqual([]);

    expect(getAvailableActions([{ name: "a.pdf" }])).toEqual([
      "pdf-split",
      "pdf-rotate",
      "pdf-to-images",
    ]);

    expect(
      getAvailableActions([{ name: "a.pdf" }, { name: "b.pdf" }]),
    ).toEqual(["pdf-merge"]);

    expect(getAvailableActions([{ name: "photo.png" }])).toEqual([
      "image-compress",
      "image-convert",
      "image-resize-crop",
      "images-to-pdf",
    ]);

    expect(
      getAvailableActions([{ name: "a.jpg" }, { name: "b.png" }]),
    ).toEqual(["images-to-pdf", "image-compress", "image-convert"]);

    expect(getAvailableActions([{ name: "page.html" }])).toEqual([
      "markup-to-pdf",
    ]);

    expect(
      getAvailableActions([{ name: "a.pdf" }, { name: "b.jpg" }]),
    ).toEqual([]);

    expect(
      isActionSupportedForFiles("pdf-merge", [
        { name: "a.pdf" },
        { name: "b.pdf" },
      ]),
    ).toBe(true);
    expect(isActionSupportedForFiles("pdf-merge", [{ name: "a.pdf" }])).toBe(
      false,
    );
  });
});
