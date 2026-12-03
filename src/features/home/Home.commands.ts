import { Command } from "effect/ui";
import { Effect } from "effect";
import { AuthService } from "../../core/AuthLayer";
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
    case "organize-pdf":
    case "compress-pdf":
    case "protect-pdf":
    case "edit-pdf":
    case "ghost-redact":
    case "proof-seal":
    case "pdf-rotate":
    case "pdf-watermark":
    case "pdf-to-images":
      return ["application/pdf"];
    case "images-to-pdf":
    case "image-compress":
    case "image-convert":
    case "image-resize-crop":
    case "image-strip-exif":
      return ["image/*"];
    case "markup-to-pdf":
      return ["text/markdown", "text/html", "text/plain"];
    case "zip-extract":
      return ["application/zip", "application/x-zip-compressed"];
    case "zip-compress":
    case "qr-generate":
      return ["*/*"];
  }
}

function allowsMultipleForAction(action: UkitActionId): boolean {
  return (
    action === "pdf-merge" ||
    action === "images-to-pdf" ||
    action === "image-compress" ||
    action === "image-convert" ||
    action === "zip-compress"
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
      const auth = yield* AuthService;
      return () =>
        Effect.gen(function* () {
          const prefs = yield* settings.loadSettings.pipe(
            Effect.orElseSucceed(() => DEFAULT_LOCAL_SETTINGS),
          );
          const session = yield* auth.getSession.pipe(
            Effect.orElseSucceed(() => null),
          );
          return HomeMessage.LoadedHomeDefaults({
            themeId: prefs.themeId,
            authUser: session,
            defaultQuality: prefs.defaultCompressQuality,
            defaultPageSize: prefs.defaultPdfPageSize,
            defaultMaxImageResolution: prefs.defaultMaxImageResolution,
            filenamePattern: prefs.filenamePattern,
            saveDirectoryUri: prefs.saveDirectoryUri,
            saveDirectoryLabel: prefs.saveDirectoryLabel,
          });
        });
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
          action === "image-resize-crop" ||
          action === "image-strip-exif";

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
