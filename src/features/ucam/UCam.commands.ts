import { Command } from "effect/ui";
import { Effect, Schema } from "effect";
import {
  EnginesService,
  type ImageCropRect,
} from "../../core/EnginesLayer";
import {
  FileSystemService,
  resolveOutputFileName,
} from "../../core/FileSystemLayer";
import { triggerSuccessHaptic } from "../../core/Haptics";
import { HistoryService } from "../../core/HistoryLayer";
import { refreshTempCacheMetrics } from "../../core/storage/cacheMetrics";
import { recordSuccessfulConversion } from "../../core/storage/supportMilestone";
import { type PickedFile, PickerService } from "../../core/PickerLayer";
import {
  DEFAULT_LOCAL_SETTINGS,
  resolveTargetSaveDirectory,
  SettingsService,
} from "../../core/SettingsLayer";
import { publishWorkspaceHandoff } from "../../core/WorkspaceHandoff";
import { formatCauseMessage } from "../../utils/formatters";
import { PdfPageSizeSchema } from "../workspace/Workspace.schema";
import {
  type ScanCropMode,
  type ScannedPage,
  ScannedPageSchema,
  type ScanPreset,
  ScanCropModeSchema,
  ScanPresetSchema,
  UCamMessage,
} from "./UCam.schema";

export function computeDocumentCropRect(
  width: number | undefined,
  height: number | undefined,
  cropMode: ScanCropMode,
): ImageCropRect | undefined {
  if (
    cropMode !== "a4-crop" ||
    width === undefined ||
    height === undefined ||
    width <= 0 ||
    height <= 0
  ) {
    return undefined;
  }

  // Portrait A4 ratio ~ 1 / 1.414
  const targetRatio = 1 / 1.4142;
  const currentRatio = width / height;

  if (currentRatio > targetRatio) {
    const cropWidth = Math.max(1, Math.round(height * targetRatio));
    const originX = Math.max(0, Math.round((width - cropWidth) / 2));
    return { originX, originY: 0, width: cropWidth, height };
  }

  const cropHeight = Math.max(1, Math.round(width / targetRatio));
  const originY = Math.max(0, Math.round((height - cropHeight) / 2));
  return { originX: 0, originY, width, height: cropHeight };
}

function buildScannedPages(
  picked: readonly PickedFile[],
  preset: ScanPreset,
  engines: {
    readonly enhanceDocumentImage: EnginesService["Service"]["enhanceDocumentImage"];
  },
) {
  return Effect.forEach(picked, (item, idx) =>
    engines.enhanceDocumentImage(item.uri, preset).pipe(
      Effect.map(
        (enhanced): ScannedPage => ({
          id: `scan-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 7)}`,
          originalUri: item.uri,
          enhancedUri: enhanced.uri,
          name: item.name,
          size: enhanced.size,
          mimeType: enhanced.mimeType,
          preset,
          cropMode: "full",
          ...(enhanced.width !== undefined ? { width: enhanced.width } : {}),
          ...(enhanced.height !== undefined
            ? { height: enhanced.height }
            : {}),
        }),
      ),
    ),
  );
}

export class LoadUCamDefaultsCommand extends Command.Service<LoadUCamDefaultsCommand>()(
  "ucam/LoadDefaults",
  {
    success: UCamMessage,
  },
) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const settings = yield* SettingsService;
      return () =>
        settings.loadSettings.pipe(
          Effect.orElseSucceed(() => DEFAULT_LOCAL_SETTINGS),
          Effect.map((prefs) =>
            UCamMessage.LoadedDefaults({
              themeId: prefs.themeId,
              pdfPageSize: prefs.defaultPdfPageSize,
              saveDirectoryUri: prefs.saveDirectoryUri,
              saveDirectoryLabel: prefs.saveDirectoryLabel,
            }),
          ),
        );
    }),
  );
}

export class CaptureCameraScanCommand extends Command.Service<CaptureCameraScanCommand>()(
  "ucam/CaptureCamera",
  {
    args: { preset: ScanPresetSchema },
    success: UCamMessage,
  },
) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const picker = yield* PickerService;
      const engines = yield* EnginesService;
      return ({ preset }) =>
        picker.pickCameraPhoto({ quality: 1 }).pipe(
          Effect.flatMap((picked) =>
            buildScannedPages(picked, preset, engines),
          ),
          Effect.match({
            onSuccess: (pages) =>
              UCamMessage.SucceededAddScannedPages({ pages }),
            onFailure: (error) =>
              error._tag === "PickerCanceledError"
                ? UCamMessage.CanceledScanPick()
                : UCamMessage.FailedScanAction({ reason: error.message }),
          }),
        );
    }),
  );
}

export class ImportScanPhotosCommand extends Command.Service<ImportScanPhotosCommand>()(
  "ucam/ImportPhotos",
  {
    args: { preset: ScanPresetSchema },
    success: UCamMessage,
  },
) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const picker = yield* PickerService;
      const engines = yield* EnginesService;
      return ({ preset }) =>
        picker.pickImages({ multiple: true, quality: 1 }).pipe(
          Effect.flatMap((picked) =>
            buildScannedPages(picked, preset, engines),
          ),
          Effect.match({
            onSuccess: (pages) =>
              UCamMessage.SucceededAddScannedPages({ pages }),
            onFailure: (error) =>
              error._tag === "PickerCanceledError"
                ? UCamMessage.CanceledScanPick()
                : UCamMessage.FailedScanAction({ reason: error.message }),
          }),
        );
    }),
  );
}

export class EnhanceScanPageCommand extends Command.Service<EnhanceScanPageCommand>()(
  "ucam/EnhancePage",
  {
    args: {
      pageId: Schema.String,
      originalUri: Schema.String,
      preset: ScanPresetSchema,
      cropMode: ScanCropModeSchema,
      width: Schema.optional(Schema.Number),
      height: Schema.optional(Schema.Number),
    },
    success: UCamMessage,
    mode: "switch",
  },
) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const engines = yield* EnginesService;
      return ({ pageId, originalUri, preset, cropMode, width, height }) => {
        const cropRect = computeDocumentCropRect(width, height, cropMode);
        return engines.enhanceDocumentImage(originalUri, preset, cropRect).pipe(
          Effect.match({
            onSuccess: (out) =>
              UCamMessage.SucceededEnhancePage({
                pageId,
                enhancedUri: out.uri,
                size: out.size,
                mimeType: out.mimeType,
                preset,
                cropMode,
                ...(out.width !== undefined ? { width: out.width } : {}),
                ...(out.height !== undefined ? { height: out.height } : {}),
              }),
            onFailure: (error) =>
              UCamMessage.FailedScanAction({ reason: error.message }),
          }),
        );
      };
    }),
  );
}

export class ApplyPresetToAllPagesCommand extends Command.Service<ApplyPresetToAllPagesCommand>()(
  "ucam/ApplyPresetAll",
  {
    args: {
      pages: Schema.Array(ScannedPageSchema),
      preset: ScanPresetSchema,
    },
    success: UCamMessage,
    mode: "switch",
  },
) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const engines = yield* EnginesService;
      return ({ pages, preset }) =>
        Effect.forEach(pages, (page) => {
          const cropRect = computeDocumentCropRect(
            page.width,
            page.height,
            page.cropMode,
          );
          return engines
            .enhanceDocumentImage(page.originalUri, preset, cropRect)
            .pipe(
              Effect.map(
                (out): ScannedPage => ({
                  ...page,
                  enhancedUri: out.uri,
                  size: out.size,
                  mimeType: out.mimeType,
                  preset,
                  ...(out.width !== undefined ? { width: out.width } : {}),
                  ...(out.height !== undefined ? { height: out.height } : {}),
                }),
              ),
            );
        }).pipe(
          Effect.match({
            onSuccess: (enhancedPages) =>
              UCamMessage.SucceededEnhanceBatch({
                pages: enhancedPages,
                preset,
              }),
            onFailure: (error) =>
              UCamMessage.FailedScanAction({ reason: error.message }),
          }),
        );
    }),
  );
}

export class ExportScannedPdfCommand extends Command.Service<ExportScannedPdfCommand>()(
  "ucam/ExportPdf",
  {
    args: {
      pages: Schema.Array(ScannedPageSchema),
      pdfPageSize: PdfPageSizeSchema,
      outputFileName: Schema.String,
      saveDirectoryUri: Schema.NullOr(Schema.String),
    },
    success: UCamMessage,
  },
) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const engines = yield* EnginesService;
      const fs = yield* FileSystemService;
      const history = yield* HistoryService;
      const settings = yield* SettingsService;

      return ({ pages, pdfPageSize, outputFileName, saveDirectoryUri }) =>
        Effect.gen(function* () {
          if (pages.length === 0) {
            return yield* Effect.fail("Capture or import at least one page first.");
          }
          const finalName = resolveOutputFileName(
            outputFileName,
            "ukit-scan.pdf",
            "pdf",
          );
          const out = yield* engines.imagesToPdf(
            pages.map((p) => p.enhancedUri),
            {
              pageSize: pdfPageSize,
              outputName: finalName,
            },
          );
          const target = yield* resolveTargetSaveDirectory(
            fs,
            settings,
            saveDirectoryUri,
          );
          const saved = yield* fs.saveToDevice(
            out.uri,
            finalName,
            target.uri,
            "application/pdf",
            "pdf",
          );
          const id = `ucam-pdf-${Date.now()}`;
          yield* history
            .addEntries([
              {
                id,
                name: finalName,
                uri: out.uri,
                size: out.size,
                mimeType: "application/pdf",
                extension: "PDF",
                actionId: "images-to-pdf",
                createdAt: Date.now(),
              },
            ])
            .pipe(Effect.ignore);

          yield* Effect.sync(() => {
            refreshTempCacheMetrics();
            recordSuccessfulConversion();
            void triggerSuccessHaptic();
          });

          return {
            id,
            uri: out.uri,
            name: finalName,
            size: out.size,
            savedUri: saved.uri,
          };
        }).pipe(
          Effect.match({
            onSuccess: (pdf) => UCamMessage.SucceededExportPdf({ pdf }),
            onFailure: (error) =>
              UCamMessage.FailedScanAction({
                reason: formatCauseMessage(
                  error,
                  "Failed to export scanned PDF.",
                ),
              }),
          }),
        );
    }),
  );
}

export class ShareExportedPdfCommand extends Command.Service<ShareExportedPdfCommand>()(
  "ucam/ShareExportedPdf",
  {
    args: { uri: Schema.String },
    success: UCamMessage,
  },
) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const fs = yield* FileSystemService;
      return ({ uri }) =>
        fs
          .shareFile(uri, {
            mimeType: "application/pdf",
            dialogTitle: "Share scanned PDF",
          })
          .pipe(
            Effect.match({
              onSuccess: () => UCamMessage.SucceededShareExportedPdf(),
              onFailure: (error) =>
                UCamMessage.FailedScanAction({ reason: error.message }),
            }),
          );
    }),
  );
}

export class PickUCamSaveDirectoryCommand extends Command.Service<PickUCamSaveDirectoryCommand>()(
  "ucam/PickSaveDirectory",
  {
    success: UCamMessage,
  },
) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const fs = yield* FileSystemService;
      const settings = yield* SettingsService;
      return () =>
        Effect.gen(function* () {
          const picked = yield* fs.pickDownloadDirectory;
          if (picked === null) {
            const current = yield* settings.loadSettings.pipe(
              Effect.orElseSucceed(() => DEFAULT_LOCAL_SETTINGS),
            );
            return UCamMessage.SucceededUpdateSaveDirectory({
              uri: current.saveDirectoryUri,
              label: current.saveDirectoryLabel,
            });
          }
          const updated = yield* settings.setSaveDirectory(
            picked.uri,
            picked.label,
          );
          return UCamMessage.SucceededUpdateSaveDirectory({
            uri: updated.saveDirectoryUri,
            label: updated.saveDirectoryLabel,
          });
        }).pipe(
          Effect.catch((error) =>
            Effect.succeed(
              UCamMessage.FailedScanAction({ reason: error.message }),
            ),
          ),
        );
    }),
  );
}

export class ResetUCamSaveDirectoryCommand extends Command.Service<ResetUCamSaveDirectoryCommand>()(
  "ucam/ResetSaveDirectory",
  {
    success: UCamMessage,
  },
) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const settings = yield* SettingsService;
      return () =>
        settings.setSaveDirectory(null, null).pipe(
          Effect.match({
            onSuccess: (updated) =>
              UCamMessage.SucceededUpdateSaveDirectory({
                uri: updated.saveDirectoryUri,
                label: updated.saveDirectoryLabel,
              }),
            onFailure: (error) =>
              UCamMessage.FailedScanAction({ reason: error.message }),
          }),
        );
    }),
  );
}

export class OpenScansInWorkspaceCommand extends Command.Service<OpenScansInWorkspaceCommand>()(
  "ucam/OpenInWorkspace",
  {
    args: { pages: Schema.Array(ScannedPageSchema) },
    success: UCamMessage,
  },
) {
  static readonly layer = this.toLayer(
    Effect.sync(
      () =>
        ({ pages }) =>
          Effect.sync(() => {
            publishWorkspaceHandoff({
              id: `ws-ucam-${Date.now()}`,
              files: pages.map((page, index) => ({
                id: `${page.id}-ws-${index}`,
                uri: page.enhancedUri,
                name: page.name,
                size: page.size,
                mimeType: page.mimeType,
                category: "image",
                ...(page.width !== undefined ? { width: page.width } : {}),
                ...(page.height !== undefined ? { height: page.height } : {}),
              })),
              preselectedAction: "images-to-pdf",
            });
            return UCamMessage.SucceededOpenInWorkspace();
          }),
    ),
  );
}
