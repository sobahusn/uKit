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

  it("detects pdf, image, markup, archive, and unsupported files", () => {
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

    expect(detectFileType({ name: "archive.zip" })).toEqual({
      category: "archive",
      mimeType: "application/zip",
      extension: "zip",
    });

    expect(detectFileType({ name: "binary.exe" }).category).toBe(
      "unsupported",
    );
  });

  it("returns contextual actions for single, multiple, mixed, and archive files", () => {
    expect(getAvailableActions([])).toEqual(["qr-generate"]);

    expect(getAvailableActions([{ name: "a.pdf" }])).toEqual([
      "compress-pdf",
      "protect-pdf",
      "edit-pdf",
      "ghost-redact",
      "proof-seal",
      "organize-pdf",
      "pdf-split",
      "pdf-rotate",
      "pdf-watermark",
      "pdf-to-images",
      "zip-compress",
    ]);

    expect(
      getAvailableActions([{ name: "a.pdf" }, { name: "b.pdf" }]),
    ).toEqual(["pdf-merge", "zip-compress"]);

    expect(getAvailableActions([{ name: "photo.png" }])).toEqual([
      "image-compress",
      "image-convert",
      "image-resize-crop",
      "image-strip-exif",
      "images-to-pdf",
      "zip-compress",
    ]);

    expect(
      getAvailableActions([{ name: "a.jpg" }, { name: "b.png" }]),
    ).toEqual([
      "images-to-pdf",
      "image-compress",
      "image-convert",
      "zip-compress",
    ]);

    expect(getAvailableActions([{ name: "page.html" }])).toEqual([
      "markup-to-pdf",
      "zip-compress",
    ]);

    expect(getAvailableActions([{ name: "bundle.zip" }])).toEqual([
      "zip-extract",
    ]);

    expect(
      getAvailableActions([{ name: "a.pdf" }, { name: "b.jpg" }]),
    ).toEqual(["zip-compress"]);

    expect(
      getAvailableActions([{ name: "a.pdf" }, { name: "virus.exe" }]),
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
    expect(isActionSupportedForFiles("qr-generate", [])).toBe(true);
  });
});
