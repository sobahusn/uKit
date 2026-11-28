import { Command } from "@effect/ui";
import { Effect, Schema } from "effect";
import { FileSystemService } from "../../core/FileSystemLayer";
import { HistoryService } from "../../core/HistoryLayer";
import { HistoryMessage } from "./History.schema";

export class LoadHistoryCommand extends Command.Service<LoadHistoryCommand>()(
  "history/LoadHistory",
  {
    success: HistoryMessage,
    mode: "switch",
  },
) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const fs = yield* FileSystemService;
      const history = yield* HistoryService;
      return () =>
        Effect.all([history.listEntries, fs.getCacheSize]).pipe(
          Effect.match({
            onSuccess: ([entries, cacheSizeBytes]) =>
              HistoryMessage.LoadedHistory({
                entries: [...entries],
                cacheSizeBytes,
              }),
            onFailure: (error) =>
              HistoryMessage.FailedHistory({ reason: error.message }),
          }),
        );
    }),
  );
}

export class DeleteHistoryEntryCommand extends Command.Service<DeleteHistoryEntryCommand>()(
  "history/DeleteEntry",
  {
    args: { id: Schema.String },
    success: HistoryMessage,
  },
) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const fs = yield* FileSystemService;
      const history = yield* HistoryService;
      return ({ id }) =>
        Effect.gen(function* () {
          const entries = yield* history.removeEntry(id);
          const cacheSizeBytes = yield* fs.getCacheSize;
          return { entries: [...entries], cacheSizeBytes };
        }).pipe(
          Effect.match({
            onSuccess: ({ entries, cacheSizeBytes }) =>
              HistoryMessage.SucceededDeleteEntry({ entries, cacheSizeBytes }),
            onFailure: (error) =>
              HistoryMessage.FailedHistory({ reason: error.message }),
          }),
        );
    }),
  );
}

export class ShareHistoryEntryCommand extends Command.Service<ShareHistoryEntryCommand>()(
  "history/ShareEntry",
  {
    args: { uri: Schema.String, mimeType: Schema.String },
    success: HistoryMessage,
  },
) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const fs = yield* FileSystemService;
      return ({ uri, mimeType }) =>
        fs
          .shareFile(uri, {
            mimeType,
            dialogTitle: "Bagikan berkas uKit",
          })
          .pipe(
            Effect.match({
              onSuccess: () => HistoryMessage.SucceededShareEntry(),
              onFailure: (error) =>
                HistoryMessage.FailedHistory({ reason: error.message }),
            }),
          );
    }),
  );
}

export class ClearCacheCommand extends Command.Service<ClearCacheCommand>()(
  "history/ClearCache",
  {
    success: HistoryMessage,
  },
) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const fs = yield* FileSystemService;
      const history = yield* HistoryService;
      return () =>
        Effect.gen(function* () {
          const cleanup = yield* fs.clearCache;
          yield* history.clearAllEntries;
          return cleanup.freedBytes;
        }).pipe(
          Effect.match({
            onSuccess: (freedBytes) =>
              HistoryMessage.SucceededClearCache({ freedBytes }),
            onFailure: (error) =>
              HistoryMessage.FailedHistory({ reason: error.message }),
          }),
        );
    }),
  );
}
