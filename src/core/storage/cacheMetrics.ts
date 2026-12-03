import { Effect, Queue, Stream } from "effect";
import { Atom, AtomRegistry } from "effect/reactivity";
import { Directory, File, Paths } from "expo-file-system";
import { formatBytes } from "../../utils/formatters";

export const DEFAULT_CACHE_BUDGET_BYTES = 250 * 1024 * 1024; // 250 MB

export const TEMP_CACHE_SUBDIRS = [
  "ukit_temp",
  "ukit_thumbs",
  "ukit_exports",
  "DocumentPicker",
  "ImagePicker",
] as const;

export interface CacheUsageMetrics {
  readonly bytes: number;
  readonly budgetBytes: number;
  readonly barPercent: number;
  readonly percentLabel: string;
  readonly summaryLabel: string;
}

export interface CacheDirNode {
  readonly exists: boolean;
  readonly list: () => readonly (CacheFileNode | CacheDirNode)[];
}

export interface CacheFileNode {
  readonly exists: boolean;
  readonly size: number;
}

function isDirNode(node: CacheFileNode | CacheDirNode): node is CacheDirNode {
  return "list" in node && typeof node.list === "function";
}

/**
 * Recursively sums `size` bytes of all existing files inside a directory node.
 */
export function sumDirectoryTreeBytes(dir: CacheDirNode): number {
  if (!dir.exists) {
    return 0;
  }
  let total = 0;
  for (const entry of dir.list()) {
    if (!entry.exists) continue;
    if (isDirNode(entry)) {
      total += sumDirectoryTreeBytes(entry);
    } else if (typeof entry.size === "number" && Number.isFinite(entry.size)) {
      total += Math.max(0, entry.size);
    }
  }
  return total;
}

/**
 * Computes human-meaningful cache usage metrics against `budgetBytes`.
 * Shows `< 1%` when `bytes > 0` and `< 1%` so non-zero cache never displays `0%`.
 */
export function computeCacheUsageMetrics(
  bytes: number,
  budgetBytes: number = DEFAULT_CACHE_BUDGET_BYTES,
): CacheUsageMetrics {
  const safeBytes = Math.max(0, Math.round(bytes));
  const safeBudget = Math.max(1, Math.round(budgetBytes));
  const rawPercent = Math.min(100, (safeBytes / safeBudget) * 100);
  const barPercent =
    safeBytes === 0 ? 0 : Math.max(1, Math.min(100, Math.round(rawPercent)));
  const percentLabel =
    safeBytes === 0
      ? "0%"
      : rawPercent < 1
        ? "< 1%"
        : `${Math.min(100, Math.round(rawPercent))}%`;
  const summaryLabel = `${formatBytes(safeBytes)} of ${formatBytes(safeBudget)} (${percentLabel})`;

  return {
    bytes: safeBytes,
    budgetBytes: safeBudget,
    barPercent,
    percentLabel,
    summaryLabel,
  };
}

function toCacheDirNode(dir: Directory): CacheDirNode {
  return {
    exists: dir.exists,
    list: () => {
      try {
        return dir.list().map((entry) => {
          if (entry instanceof Directory) {
            return toCacheDirNode(entry);
          }
          if (entry instanceof File) {
            return { exists: entry.exists, size: entry.size };
          }
          return { exists: false, size: 0 };
        });
      } catch {
        return [];
      }
    },
  };
}

/**
 * Recursively scans the entire `Paths.cache` directory so real temporary files
 * created during PDF rendering, image manipulation, and document picking are
 * measured accurately, while excluding persistent exports in `Paths.document`.
 */
export function scanTempCacheBytesSync(): number {
  try {
    const cacheRoot = new Directory(Paths.cache);
    return sumDirectoryTreeBytes(toCacheDirNode(cacheRoot));
  } catch {
    return 0;
  }
}

/**
 * Deletes temporary cache files and subdirectories inside `Paths.cache` and
 * recreates `ukit_temp/`, immediately resetting the cache metrics Atom to 0.
 */
export function clearAllTempCacheSync(): {
  readonly freedBytes: number;
  readonly deletedFiles: number;
} {
  let freedBytes = 0;
  let deletedFiles = 0;

  const countFiles = (dir: Directory): number => {
    if (!dir.exists) return 0;
    let count = 0;
    try {
      for (const entry of dir.list()) {
        if (entry instanceof File && entry.exists) {
          count += 1;
        } else if (entry instanceof Directory && entry.exists) {
          count += countFiles(entry);
        }
      }
    } catch {
      // Ignore directory read errors
    }
    return count;
  };

  try {
    const cacheRoot = new Directory(Paths.cache);
    if (cacheRoot.exists) {
      for (const entry of cacheRoot.list()) {
        try {
          if (entry instanceof File && entry.exists) {
            freedBytes += entry.size;
            deletedFiles += 1;
            entry.delete();
          } else if (entry instanceof Directory && entry.exists) {
            freedBytes += sumDirectoryTreeBytes(toCacheDirNode(entry));
            deletedFiles += countFiles(entry);
            entry.delete();
          }
        } catch {
          // Ignore locked OS/WebView cache files
        }
      }
    }
    const workDir = new Directory(Paths.cache, "ukit_temp");
    if (!workDir.exists) {
      workDir.create({ intermediates: true, idempotent: true });
    }
  } catch {
    // Ignore cleanup errors on locked system cache files
  }

  publishCacheSizeBytes(0);
  return { freedBytes, deletedFiles };
}

export const cacheSizeBytesAtom = Atom.make<number>(0);
const cacheMetricsRegistry = AtomRegistry.make();
const cacheListeners = new Set<(bytes: number) => void>();

export function getPublishedCacheSizeBytes(): number {
  return cacheMetricsRegistry.get(cacheSizeBytesAtom);
}

export function publishCacheSizeBytes(bytes: number): number {
  const safe = Math.max(0, Math.round(bytes));
  cacheMetricsRegistry.set(cacheSizeBytesAtom, safe);
  for (const listener of cacheListeners) {
    listener(safe);
  }
  return safe;
}

export function refreshTempCacheMetrics(): number {
  const bytes = scanTempCacheBytesSync();
  return publishCacheSizeBytes(bytes);
}

export const cacheSizeUpdatesStream: Stream.Stream<number> =
  Stream.callback<number>((queue) =>
    Effect.sync(() => {
      const emit = (bytes: number) => {
        Queue.offerUnsafe(queue, bytes);
      };
      cacheListeners.add(emit);
      return Effect.sync(() => {
        cacheListeners.delete(emit);
      });
    }),
  );

const historyFocusListeners = new Set<() => void>();

export function requestHistoryTabRefresh(): void {
  for (const listener of historyFocusListeners) {
    listener();
  }
}

export const historyFocusRefreshStream: Stream.Stream<number> =
  Stream.callback<number>((queue) =>
    Effect.sync(() => {
      let tick = 0;
      const listener = () => {
        tick += 1;
        Queue.offerUnsafe(queue, tick);
      };
      historyFocusListeners.add(listener);
      return Effect.sync(() => {
        historyFocusListeners.delete(listener);
      });
    }),
  );
