import { Command } from "effect/ui";
import { Effect, Schema } from "effect";
import { setDownloadButtonState } from "../../components/ui/AnimatedDownloadButtonView";
import { FileSystemService } from "../../core/FileSystemLayer";
import { HistoryService } from "../../core/HistoryLayer";
import {
  resolveTargetSaveDirectory,
  SettingsService,
} from "../../core/SettingsLayer";
import { refreshTempCacheMetrics } from "../../core/storage/cacheMetrics";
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
          refreshTempCacheMetrics();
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

export class DeleteHistoryEntriesCommand extends Command.Service<DeleteHistoryEntriesCommand>()(
  "history/DeleteEntries",
  {
    args: { ids: Schema.Array(Schema.String) },
    success: HistoryMessage,
  },
) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const fs = yield* FileSystemService;
      const history = yield* HistoryService;
      return ({ ids }) =>
        Effect.gen(function* () {
          const entries = yield* history.removeEntries(ids);
          refreshTempCacheMetrics();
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

export class ShareHistoryEntriesCommand extends Command.Service<ShareHistoryEntriesCommand>()(
  "history/ShareEntries",
  {
    args: {
      items: Schema.Array(
        Schema.Struct({
          uri: Schema.String,
          mimeType: Schema.String,
        }),
      ),
    },
    success: HistoryMessage,
  },
) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const fs = yield* FileSystemService;
      return ({ items }) =>
        Effect.gen(function* () {
          for (const item of items) {
            yield* fs.shareFile(item.uri, {
              mimeType: item.mimeType,
              dialogTitle: "Share uKit file",
            });
          }
        }).pipe(
          Effect.match({
            onSuccess: () => HistoryMessage.SucceededShareEntry(),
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
            dialogTitle: "Share uKit file",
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

export class SaveHistoryEntryCommand extends Command.Service<SaveHistoryEntryCommand>()(
  "history/SaveEntry",
  {
    args: {
      id: Schema.String,
      uri: Schema.String,
      name: Schema.String,
      mimeType: Schema.String,
    },
    success: HistoryMessage,
  },
) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const fs = yield* FileSystemService;
      const settings = yield* SettingsService;
      return ({ id, uri, name, mimeType }) =>
        Effect.gen(function* () {
          setDownloadButtonState(`history:${id}`, {
            status: "downloading",
            progress: 0.45,
          });
          const target = yield* resolveTargetSaveDirectory(fs, settings);
          yield* fs.saveToDevice(uri, name, target.uri, mimeType);
          setDownloadButtonState(`history:${id}`, {
            status: "completed",
            progress: 1,
          });
          return HistoryMessage.SucceededSaveEntry({
            id,
            savedLabel: target.label,
          });
        }).pipe(
          Effect.catch((error) => {
            setDownloadButtonState(`history:${id}`, {
              status: "error",
              progress: 0,
            });
            return Effect.succeed(
              HistoryMessage.FailedSaveEntry({
                id,
                reason: error.message,
              }),
            );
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
