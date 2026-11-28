import { Effect, Exit } from "effect";
import { describe, expect, it, vi } from "vitest";

vi.mock("expo-image-manipulator", () => ({
  FlipType: { Horizontal: "horizontal", Vertical: "vertical" },
  SaveFormat: { JPEG: "jpeg", PNG: "png", WEBP: "webp" },
  ImageManipulator: { manipulate: vi.fn() },
}));

vi.mock("expo-print", () => ({
  printToFileAsync: vi.fn(),
}));

vi.mock("react-native-pdf-thumbnail", () => ({
  default: { generateAllPages: vi.fn() },
}));

vi.mock("expo-file-system", () => ({
  Directory: class {},
  File: class {},
  Paths: { cache: {}, document: {} },
}));

vi.mock("expo-sharing", () => ({
  isAvailableAsync: vi.fn(),
  shareAsync: vi.fn(),
}));

import { markdownToHtml, parsePageRange } from "../src/core/EnginesLayer";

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
});
