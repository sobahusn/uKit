import { Context, Effect, Layer, Queue, Stream } from "effect";
import { Atom, AtomRegistry } from "effect/reactivity";
import { File, Paths } from "expo-file-system";
import { FileSystemError, FileSystemService } from "./FileSystemLayer";
import { extractExtension } from "../utils/mimeDetector";

export interface HistoryEntryRecord {
  readonly id: string;
  readonly name: string;
  readonly uri: string;
  readonly size: number;
  readonly mimeType: string;
  readonly extension: string;
  readonly actionId: string;
  readonly createdAt: number;
}

export interface HistoryServiceShape {
  readonly listEntries: Effect.Effect<readonly HistoryEntryRecord[], FileSystemError>;
  readonly addEntries: (
    entries: readonly HistoryEntryRecord[],
  ) => Effect.Effect<readonly HistoryEntryRecord[], FileSystemError>;
  readonly removeEntry: (
    id: string,
  ) => Effect.Effect<readonly HistoryEntryRecord[], FileSystemError>;
  readonly removeEntries: (
    ids: readonly string[],
  ) => Effect.Effect<readonly HistoryEntryRecord[], FileSystemError>;
  readonly clearAllEntries: Effect.Effect<void, FileSystemError>;
}

export class HistoryService extends Context.Service<
  HistoryService,
  HistoryServiceShape
>()("@ukit/core/HistoryService") {}

const HISTORY_FILE_NAME = "ukit-history.json";
const MAX_HISTORY_ENTRIES = 100;

function getHistoryFileUri(): string {
  return new File(Paths.document, HISTORY_FILE_NAME).uri;
}

export type HistoryViewMode = "list" | "grid";
export type HistorySortOrder = "newest" | "oldest" | "name-asc" | "size-desc";

export function sortHistoryEntries<
  T extends { readonly name: string; readonly size: number; readonly createdAt: number },
>(entries: readonly T[], sortOrder: HistorySortOrder): readonly T[] {
  const copy = [...entries];
  switch (sortOrder) {
    case "newest":
      return copy.sort((a, b) => b.createdAt - a.createdAt);
    case "oldest":
      return copy.sort((a, b) => a.createdAt - b.createdAt);
    case "name-asc":
      return copy.sort((a, b) =>
        a.name.localeCompare(b.name, undefined, { sensitivity: "base" }),
      );
    case "size-desc":
      return copy.sort((a, b) => b.size - a.size);
  }
}

export function nextHistorySortOrder(
  current: HistorySortOrder,
): HistorySortOrder {
  switch (current) {
    case "newest":
      return "oldest";
    case "oldest":
      return "name-asc";
    case "name-asc":
      return "size-desc";
    case "size-desc":
      return "newest";
  }
}

export function formatHistorySortLabel(sortOrder: HistorySortOrder): string {
  switch (sortOrder) {
    case "newest":
      return "Newest First";
    case "oldest":
      return "Oldest First";
    case "name-asc":
      return "Name (A–Z)";
    case "size-desc":
      return "Largest Size";
  }
}

export const historyEntriesAtom = Atom.make<readonly HistoryEntryRecord[]>([]);
export const historyViewModeAtom = Atom.make<HistoryViewMode>("list");
export const historySortOrderAtom = Atom.make<HistorySortOrder>("newest");
export const sortedHistoryEntriesAtom = Atom.make((get) =>
  sortHistoryEntries(get(historyEntriesAtom), get(historySortOrderAtom)),
);
const historyEntriesRegistry = AtomRegistry.make();

export function setHistoryViewModeAtom(viewMode: HistoryViewMode): void {
  historyEntriesRegistry.set(historyViewModeAtom, viewMode);
}

export function setHistorySortOrderAtom(sortOrder: HistorySortOrder): void {
  historyEntriesRegistry.set(historySortOrderAtom, sortOrder);
}
const historyEntriesListeners = new Set<
  (entries: readonly HistoryEntryRecord[]) => void
>();

export function publishHistoryEntries(
  entries: readonly HistoryEntryRecord[],
): readonly HistoryEntryRecord[] {
  const snapshot = [...entries];
  historyEntriesRegistry.set(historyEntriesAtom, snapshot);
  for (const listener of historyEntriesListeners) {
    listener(snapshot);
  }
  return snapshot;
}

export const historyEntriesUpdatesStream: Stream.Stream<
  readonly HistoryEntryRecord[]
> = Stream.callback<readonly HistoryEntryRecord[]>((queue) =>
  Effect.sync(() => {
    const emit = (entries: readonly HistoryEntryRecord[]) => {
      Queue.offerUnsafe(queue, entries);
    };
    historyEntriesListeners.add(emit);
    return Effect.sync(() => {
      historyEntriesListeners.delete(emit);
    });
  }),
);

export const HistoryLive: Layer.Layer<HistoryService, never, FileSystemService> =
  Layer.effect(
    HistoryService,
    Effect.gen(function* () {
      const fs = yield* FileSystemService;

      const readStoredEntries = (): Effect.Effect<
        readonly HistoryEntryRecord[],
        FileSystemError
      > =>
        Effect.gen(function* () {
          const uri = getHistoryFileUri();
          const exists = yield* Effect.try({
            try: () => new File(uri).exists,
            catch: (cause) =>
              new FileSystemError({
                operation: "readHistory",
                uri,
                message: "Failed to check history file existence",
                cause,
              }),
          });
          if (!exists) {
            return [];
          }
          const raw = yield* fs.readText(uri);
          try {
            const parsed: unknown = JSON.parse(raw);
            if (!Array.isArray(parsed)) {
              return [];
            }
            return parsed.filter(
              (item): item is HistoryEntryRecord =>
                typeof item === "object" &&
                item !== null &&
                typeof (item as Record<string, unknown>).id === "string" &&
                typeof (item as Record<string, unknown>).uri === "string" &&
                typeof (item as Record<string, unknown>).name === "string",
            );
          } catch {
            return [];
          }
        });

      const writeStoredEntries = (
        entries: readonly HistoryEntryRecord[],
      ): Effect.Effect<void, FileSystemError> =>
        fs
          .writeText(getHistoryFileUri(), JSON.stringify(entries))
          .pipe(Effect.asVoid);

      const removeEntries = (
        ids: readonly string[],
      ): Effect.Effect<readonly HistoryEntryRecord[], FileSystemError> =>
        Effect.gen(function* () {
          if (ids.length === 0) {
            return yield* readStoredEntries();
          }
          const idSet = new Set(ids);
          const existing = yield* readStoredEntries();
          for (const target of existing) {
            if (idSet.has(target.id)) {
              yield* fs.deleteFile(target.uri).pipe(Effect.ignore);
            }
          }
          const next = existing.filter((entry) => !idSet.has(entry.id));
          yield* writeStoredEntries(next);
          publishHistoryEntries(next);
          return next;
        });

      return {
        listEntries: readStoredEntries().pipe(
          Effect.tap((entries) =>
            Effect.sync(() => {
              publishHistoryEntries(entries);
            }),
          ),
        ),

        addEntries: (newEntries) =>
          Effect.gen(function* () {
            const existing = yield* readStoredEntries();
            const normalized = newEntries.map((entry) => ({
              ...entry,
              extension:
                entry.extension || extractExtension(entry.name).toUpperCase() || "FILE",
            }));
            const merged = [...normalized, ...existing].slice(
              0,
              MAX_HISTORY_ENTRIES,
            );
            yield* writeStoredEntries(merged);
            publishHistoryEntries(merged);
            return merged;
          }),

        removeEntry: (id) => removeEntries([id]),

        removeEntries,

        clearAllEntries: writeStoredEntries([]).pipe(
          Effect.tap(() =>
            Effect.sync(() => {
              publishHistoryEntries([]);
            }),
          ),
        ),
      };
    }),
  );
