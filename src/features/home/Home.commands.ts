import { Command } from "@effect/ui";
import { Effect } from "effect";
import { FileSystemService } from "../../core/FileSystemLayer";
import { HistoryService } from "../../core/HistoryLayer";
import { PickerService } from "../../core/PickerLayer";
import { DEFAULT_LOCAL_SETTINGS, SettingsService } from "../../core/SettingsLayer";
import type { UkitActionId } from "../../utils/mimeDetector";
import { mapPickedToWorkspaceFiles } from "../workspace/Workspace.commands";
import { ActionIdSchema } from "../workspace/Workspace.schema";
import { HomeMessage } from "./Home.schema";

function mimeFilterForAction(action: UkitActionId): readonly string[] {
  switch (action) {
    case "pdf-merge":
    case "pdf-split":
    case "pdf-rotate":
    case "pdf-to-images":
      return ["application/pdf"];
    case "images-to-pdf":
    case "image-compress":
    case "image-convert":
    case "image-resize-crop":
      return ["image/*"];
    case "markup-to-pdf":
      return ["text/markdown", "text/html", "text/plain"];
  }
}

function allowsMultipleForAction(action: UkitActionId): boolean {
  return (
    action === "pdf-merge" ||
    action === "images-to-pdf" ||
    action === "image-compress" ||
    action === "image-convert"
  );
}

export class LoadHomeDefaultsCommand extends Command.Service<LoadHomeDefaultsCommand>()(
  "home/LoadDefaults",
  {
    success: HomeMessage,
  },
) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const settings = yield* SettingsService;
      return () =>
        settings.loadSettings.pipe(
          Effect.match({
            onSuccess: (prefs) =>
              HomeMessage.LoadedHomeDefaults({
                defaultQuality: prefs.defaultCompressQuality,
                defaultPageSize: prefs.defaultPdfPageSize,
              }),
            onFailure: () =>
              HomeMessage.LoadedHomeDefaults({
                defaultQuality: DEFAULT_LOCAL_SETTINGS.defaultCompressQuality,
                defaultPageSize: DEFAULT_LOCAL_SETTINGS.defaultPdfPageSize,
              }),
          }),
        );
    }),
  );
}

export class PickDropzoneDocumentsCommand extends Command.Service<PickDropzoneDocumentsCommand>()(
  "home/PickDropzoneDocuments",
  {
    success: HomeMessage,
  },
) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const picker = yield* PickerService;
      return () =>
        picker.pickDocuments({ multiple: true }).pipe(
          Effect.match({
            onSuccess: (picked) =>
              HomeMessage.SucceededPickForHome({
                files: mapPickedToWorkspaceFiles(picked),
                preselectedAction: null,
              }),
            onFailure: (error) =>
              error._tag === "PickerCanceledError"
                ? HomeMessage.CanceledPickForHome()
                : HomeMessage.FailedPickForHome({ reason: error.message }),
          }),
        );
    }),
  );
}

export class PickDropzoneGalleryCommand extends Command.Service<PickDropzoneGalleryCommand>()(
  "home/PickDropzoneGallery",
  {
    success: HomeMessage,
  },
) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const picker = yield* PickerService;
      return () =>
        picker.pickImages({ multiple: true, quality: 1 }).pipe(
          Effect.match({
            onSuccess: (picked) =>
              HomeMessage.SucceededPickForHome({
                files: mapPickedToWorkspaceFiles(picked),
                preselectedAction: null,
              }),
            onFailure: (error) =>
              error._tag === "PickerCanceledError"
                ? HomeMessage.CanceledPickForHome()
                : HomeMessage.FailedPickForHome({ reason: error.message }),
          }),
        );
    }),
  );
}

export class PickForToolCommand extends Command.Service<PickForToolCommand>()(
  "home/PickForTool",
  {
    args: { action: ActionIdSchema },
    success: HomeMessage,
  },
) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const picker = yield* PickerService;
      return ({ action }) => {
        const multiple = allowsMultipleForAction(action);
        const isImageAction =
          action === "images-to-pdf" ||
          action === "image-compress" ||
          action === "image-convert" ||
          action === "image-resize-crop";

        const pickEffect = isImageAction
          ? picker.pickImages({ multiple, quality: 1 })
          : picker.pickDocuments({
              mimeTypes: mimeFilterForAction(action),
              multiple,
            });

        return pickEffect.pipe(
          Effect.match({
            onSuccess: (picked) =>
              HomeMessage.SucceededPickForHome({
                files: mapPickedToWorkspaceFiles(picked),
                preselectedAction: action,
              }),
            onFailure: (error) =>
              error._tag === "PickerCanceledError"
                ? HomeMessage.CanceledPickForHome()
                : HomeMessage.FailedPickForHome({ reason: error.message }),
          }),
        );
      };
    }),
  );
}

export class ClearTempCacheFromDrawerCommand extends Command.Service<ClearTempCacheFromDrawerCommand>()(
  "home/ClearTempCache",
  {
    success: HomeMessage,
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
              HomeMessage.SucceededClearTempCache({ freedBytes }),
            onFailure: (error) =>
              HomeMessage.FailedClearTempCache({ reason: error.message }),
          }),
        );
    }),
  );
}
