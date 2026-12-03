import { describe, expect, it, vi } from "vitest";

vi.mock("expo-file-system", () => ({
  Directory: class {},
  File: class {},
  Paths: { cache: "file:///cache" },
}));

import {
  type CacheDirNode,
  DEFAULT_CACHE_BUDGET_BYTES,
  computeCacheUsageMetrics,
  getPublishedCacheSizeBytes,
  publishCacheSizeBytes,
  sumDirectoryTreeBytes,
} from "../src/core/storage/cacheMetrics";

describe("cacheMetrics", () => {
  it("recursively sums existing files and ignores non-existent entries", () => {
    const tree: CacheDirNode = {
      exists: true,
      list: () => [
        { exists: true, size: 1024 },
        { exists: false, size: 9999 },
        {
          exists: true,
          list: () => [
            { exists: true, size: 2048 },
            {
              exists: false,
              list: () => [{ exists: true, size: 4096 }],
            },
          ],
        },
      ],
    };

    expect(sumDirectoryTreeBytes(tree)).toBe(3072);
    expect(sumDirectoryTreeBytes({ exists: false, list: () => [] })).toBe(0);
  });

  it("computes 0%, < 1%, and rounded percentages accurately against 250 MB budget", () => {
    const empty = computeCacheUsageMetrics(0, DEFAULT_CACHE_BUDGET_BYTES);
    expect(empty.barPercent).toBe(0);
    expect(empty.percentLabel).toBe("0%");
    expect(empty.summaryLabel).toBe("0 B of 250.0 MB (0%)");

    const tiny = computeCacheUsageMetrics(512 * 1024, DEFAULT_CACHE_BUDGET_BYTES);
    expect(tiny.barPercent).toBe(1);
    expect(tiny.percentLabel).toBe("< 1%");
    expect(tiny.summaryLabel).toContain("(< 1%)");

    const mid = computeCacheUsageMetrics(
      15 * 1024 * 1024,
      DEFAULT_CACHE_BUDGET_BYTES,
    );
    expect(mid.barPercent).toBe(6);
    expect(mid.percentLabel).toBe("6%");
    expect(mid.summaryLabel).toContain("(6%)");
  });

  it("resets published cache size atom to 0 immediately", () => {
    publishCacheSizeBytes(12_345_678);
    expect(getPublishedCacheSizeBytes()).toBe(12_345_678);

    publishCacheSizeBytes(0);
    expect(getPublishedCacheSizeBytes()).toBe(0);
  });
});
