import { Context, Effect, Layer, Queue, Stream } from "effect";
import * as BackgroundFetch from "expo-background-fetch";
import * as TaskManager from "expo-task-manager";
import { AppState, type AppStateStatus, NativeModules, Platform } from "react-native";

export const USHARE_BACKGROUND_TASK_NAME = "ukit.ushare.background-transfer";
export const USHARE_ANDROID_NOTIFICATION_CHANNEL_ID = "ushare_transfers";
export const USHARE_ANDROID_NOTIFICATION_CHANNEL_NAME = "uShare LAN Transfers";
export const USHARE_ANDROID_FOREGROUND_SERVICE_TYPE = "dataSync";

export type TransferDirection = "send" | "receive";

export interface GuardedTransferEntry {
  readonly sessionId: string;
  readonly direction: TransferDirection;
  readonly peerAlias: string;
  readonly totalBytes: number;
  readonly bytesTransferred: number;
  readonly currentFileName?: string | undefined;
  readonly startedAt: number;
}

export interface ForegroundNotificationConfig {
  readonly channelId: string;
  readonly channelName: string;
  readonly importance: "low";
  readonly foregroundServiceType: "dataSync";
  readonly ongoing: boolean;
  readonly onlyAlertOnce: boolean;
  readonly title: string;
  readonly body: string;
  readonly progress: {
    readonly max: number;
    readonly current: number;
    readonly indeterminate: boolean;
  };
}

export interface BackgroundTransferGuardState {
  readonly active: boolean;
  readonly androidForegroundActive: boolean;
  readonly iosBackgroundTaskRegistered: boolean;
  readonly appState: AppStateStatus;
  readonly activeTransfers: readonly GuardedTransferEntry[];
  readonly notification: ForegroundNotificationConfig | null;
}

interface NativeForegroundServiceBridge {
  startForegroundService?: (config: ForegroundNotificationConfig) => Promise<void> | void;
  updateForegroundNotification?: (
    config: ForegroundNotificationConfig,
  ) => Promise<void> | void;
  stopForegroundService?: () => Promise<void> | void;
}

function formatByteCount(bytes: number): string {
  const safe = Math.max(0, Number.isFinite(bytes) ? bytes : 0);
  if (safe < 1024) return `${Math.round(safe)} B`;
  const kb = safe / 1024;
  if (kb < 1024) return `${kb.toFixed(1)} KB`;
  const mb = kb / 1024;
  if (mb < 1024) return `${mb.toFixed(1)} MB`;
  const gb = mb / 1024;
  return `${gb.toFixed(2)} GB`;
}

/**
 * Formats byte progress cleanly for notification status lines across >5 GB transfers.
 */
export function formatTransferProgressSummary(
  bytesTransferred: number,
  totalBytes: number,
): string {
  const safeTotal = Math.max(0, Number.isFinite(totalBytes) ? totalBytes : 0);
  const safeTransferred = Math.min(
    safeTotal > 0 ? safeTotal : Number.MAX_SAFE_INTEGER,
    Math.max(0, Number.isFinite(bytesTransferred) ? bytesTransferred : 0),
  );
  if (safeTotal <= 0) {
    return formatByteCount(safeTransferred);
  }
  const pct = Math.min(100, Math.max(0, Math.round((safeTransferred / safeTotal) * 100)));
  return `${formatByteCount(safeTransferred)} / ${formatByteCount(safeTotal)} · ${pct}%`;
}

/**
 * Builds Android 14+ dataSync Foreground Service persistent notification metadata.
 */
export function buildForegroundNotificationConfig(
  entries: readonly GuardedTransferEntry[],
): ForegroundNotificationConfig {
  const totalBytes = entries.reduce((acc, item) => acc + Math.max(0, item.totalBytes), 0);
  const bytesTransferred = entries.reduce(
    (acc, item) => acc + Math.max(0, item.bytesTransferred),
    0,
  );
  const primary = entries[0];
  const progressPct =
    totalBytes > 0
      ? Math.min(100, Math.max(0, Math.round((bytesTransferred / totalBytes) * 100)))
      : 0;

  let title = "uShare transfer in progress";
  if (entries.length === 1 && primary !== undefined) {
    title =
      primary.direction === "receive"
        ? `Receiving files from ${primary.peerAlias}`
        : `Sending files to ${primary.peerAlias}`;
  } else if (entries.length > 1) {
    title = `${entries.length} LAN transfers in progress`;
  }

  const summary = formatTransferProgressSummary(bytesTransferred, totalBytes);
  const fileSuffix =
    primary?.currentFileName !== undefined && primary.currentFileName.length > 0
      ? ` — ${primary.currentFileName}`
      : "";

  return {
    channelId: USHARE_ANDROID_NOTIFICATION_CHANNEL_ID,
    channelName: USHARE_ANDROID_NOTIFICATION_CHANNEL_NAME,
    importance: "low",
    foregroundServiceType: USHARE_ANDROID_FOREGROUND_SERVICE_TYPE,
    ongoing: true,
    onlyAlertOnce: true,
    title,
    body: `${summary}${fileSuffix}`,
    progress: {
      max: 100,
      current: progressPct,
      indeterminate: totalBytes <= 0,
    },
  };
}

let activeGuardedCount = 0;

/**
 * Registers the global Expo TaskManager background handler at module scope so iOS/Android
 * wakeups can verify active uShare sockets cleanly even when the UI is backgrounded.
 */
export function ensureBackgroundTaskDefined(): boolean {
  try {
    if (
      typeof TaskManager.isTaskDefined === "function" &&
      !TaskManager.isTaskDefined(USHARE_BACKGROUND_TASK_NAME)
    ) {
      TaskManager.defineTask(USHARE_BACKGROUND_TASK_NAME, async () => {
        try {
          if (activeGuardedCount > 0) {
            return BackgroundFetch.BackgroundFetchResult.NewData;
          }
          return BackgroundFetch.BackgroundFetchResult.NoData;
        } catch {
          return BackgroundFetch.BackgroundFetchResult.Failed;
        }
      });
      return true;
    }
    return typeof TaskManager.isTaskDefined === "function"
      ? TaskManager.isTaskDefined(USHARE_BACKGROUND_TASK_NAME)
      : false;
  } catch {
    return false;
  }
}

ensureBackgroundTaskDefined();

function getNativeForegroundBridge(): NativeForegroundServiceBridge | null {
  try {
    const modules = NativeModules as Record<string, unknown> | undefined;
    const bridge = modules?.["UShareForegroundService"];
    if (bridge !== null && typeof bridge === "object") {
      return bridge as NativeForegroundServiceBridge;
    }
    return null;
  } catch {
    return null;
  }
}

export interface AcquireTransferGuardInput {
  readonly sessionId: string;
  readonly direction: TransferDirection;
  readonly peerAlias: string;
  readonly totalBytes: number;
  readonly currentFileName?: string | undefined;
}

export interface UpdateTransferProgressInput {
  readonly sessionId: string;
  readonly bytesTransferred: number;
  readonly totalBytes?: number | undefined;
  readonly currentFileName?: string | undefined;
}

export interface BackgroundTransferServiceShape {
  readonly acquireTransferGuard: (
    input: AcquireTransferGuardInput,
  ) => Effect.Effect<BackgroundTransferGuardState, never>;
  readonly updateTransferProgress: (
    input: UpdateTransferProgressInput,
  ) => Effect.Effect<BackgroundTransferGuardState, never>;
  readonly releaseTransferGuard: (
    sessionId: string,
  ) => Effect.Effect<BackgroundTransferGuardState, never>;
  readonly getGuardState: Effect.Effect<BackgroundTransferGuardState, never>;
  readonly backgroundStateChangesStream: Stream.Stream<BackgroundTransferGuardState>;
}

export class BackgroundTransferService extends Context.Service<
  BackgroundTransferService,
  BackgroundTransferServiceShape
>()("@ukit/core/transfer/BackgroundTransferService") {}

export const BackgroundTransferLive: Layer.Layer<BackgroundTransferService> =
  Layer.effect(
    BackgroundTransferService,
    Effect.sync(() => {
      const activeMap = new Map<string, GuardedTransferEntry>();
      const listeners = new Set<(state: BackgroundTransferGuardState) => void>();
      let androidForegroundActive = false;
      let iosBackgroundTaskRegistered = false;
      let currentAppState: AppStateStatus =
        (AppState?.currentState as AppStateStatus | undefined) ?? "active";

      const getSnapshot = (): BackgroundTransferGuardState => {
        const entries = Array.from(activeMap.values()).sort(
          (a, b) => a.startedAt - b.startedAt,
        );
        return {
          active: entries.length > 0,
          androidForegroundActive,
          iosBackgroundTaskRegistered,
          appState: currentAppState,
          activeTransfers: entries,
          notification:
            entries.length > 0 ? buildForegroundNotificationConfig(entries) : null,
        };
      };

      const notify = () => {
        const snap = getSnapshot();
        for (const listener of listeners) {
          listener(snap);
        }
      };

      if (typeof AppState?.addEventListener === "function") {
        AppState.addEventListener("change", (nextState: AppStateStatus) => {
          currentAppState = nextState;
          notify();
        });
      }

      const syncPlatformGuardsAsync = async (): Promise<void> => {
        activeGuardedCount = activeMap.size;
        const entries = Array.from(activeMap.values());
        const bridge = getNativeForegroundBridge();

        if (entries.length > 0) {
          ensureBackgroundTaskDefined();
          const notification = buildForegroundNotificationConfig(entries);

          if (Platform.OS === "android") {
            const wasActive = androidForegroundActive;
            androidForegroundActive = true;
            try {
              if (!wasActive) {
                await bridge?.startForegroundService?.(notification);
              } else {
                await bridge?.updateForegroundNotification?.(notification);
              }
            } catch {
              // Keep logical foreground guard active if native Dev Client bridge is absent.
            }
          }

          if (Platform.OS === "ios" || Platform.OS === "android") {
            if (!iosBackgroundTaskRegistered) {
              try {
                const alreadyRegistered =
                  typeof TaskManager.isTaskRegisteredAsync === "function"
                    ? await TaskManager.isTaskRegisteredAsync(USHARE_BACKGROUND_TASK_NAME)
                    : false;
                if (
                  !alreadyRegistered &&
                  typeof BackgroundFetch.registerTaskAsync === "function"
                ) {
                  await BackgroundFetch.registerTaskAsync(
                    USHARE_BACKGROUND_TASK_NAME,
                    {
                      minimumInterval: 15,
                      stopOnTerminate: false,
                      startOnBoot: false,
                    },
                  );
                }
                iosBackgroundTaskRegistered = true;
              } catch {
                // Background fetch registration may be unavailable on simulator/web.
                iosBackgroundTaskRegistered = Platform.OS === "ios";
              }
            }
          }
        } else {
          if (androidForegroundActive) {
            androidForegroundActive = false;
            try {
              await bridge?.stopForegroundService?.();
            } catch {
              // Ignore teardown error.
            }
          }

          if (iosBackgroundTaskRegistered) {
            iosBackgroundTaskRegistered = false;
            try {
              const isReg =
                typeof TaskManager.isTaskRegisteredAsync === "function"
                  ? await TaskManager.isTaskRegisteredAsync(USHARE_BACKGROUND_TASK_NAME)
                  : false;
              if (
                isReg &&
                typeof BackgroundFetch.unregisterTaskAsync === "function"
              ) {
                await BackgroundFetch.unregisterTaskAsync(USHARE_BACKGROUND_TASK_NAME);
              }
            } catch {
              // Ignore unregister failure when OS already reclaimed task.
            }
          }
        }

        notify();
      };

      const acquireTransferGuard = (
        input: AcquireTransferGuardInput,
      ): Effect.Effect<BackgroundTransferGuardState, never> =>
        Effect.promise(async () => {
          activeMap.set(input.sessionId, {
            sessionId: input.sessionId,
            direction: input.direction,
            peerAlias: input.peerAlias,
            totalBytes: Math.max(0, input.totalBytes),
            bytesTransferred: 0,
            ...(input.currentFileName !== undefined
              ? { currentFileName: input.currentFileName }
              : {}),
            startedAt: Date.now(),
          });
          await syncPlatformGuardsAsync();
          return getSnapshot();
        });

      const updateTransferProgress = (
        input: UpdateTransferProgressInput,
      ): Effect.Effect<BackgroundTransferGuardState, never> =>
        Effect.promise(async () => {
          const existing = activeMap.get(input.sessionId);
          if (existing === undefined) {
            return getSnapshot();
          }
          activeMap.set(input.sessionId, {
            ...existing,
            bytesTransferred: Math.max(0, input.bytesTransferred),
            totalBytes:
              input.totalBytes !== undefined
                ? Math.max(0, input.totalBytes)
                : existing.totalBytes,
            ...(input.currentFileName !== undefined
              ? { currentFileName: input.currentFileName }
              : existing.currentFileName !== undefined
                ? { currentFileName: existing.currentFileName }
                : {}),
          });
          await syncPlatformGuardsAsync();
          return getSnapshot();
        });

      const releaseTransferGuard = (
        sessionId: string,
      ): Effect.Effect<BackgroundTransferGuardState, never> =>
        Effect.promise(async () => {
          activeMap.delete(sessionId);
          await syncPlatformGuardsAsync();
          return getSnapshot();
        });

      const getGuardState: Effect.Effect<BackgroundTransferGuardState, never> =
        Effect.sync(getSnapshot);

      const backgroundStateChangesStream: Stream.Stream<BackgroundTransferGuardState> =
        Stream.callback<BackgroundTransferGuardState>((queue) =>
          Effect.sync(() => {
            const listener = (state: BackgroundTransferGuardState) => {
              Queue.offerUnsafe(queue, state);
            };
            listeners.add(listener);
            Queue.offerUnsafe(queue, getSnapshot());
            return Effect.sync(() => {
              listeners.delete(listener);
            });
          }),
        );

      return {
        acquireTransferGuard,
        updateTransferProgress,
        releaseTransferGuard,
        getGuardState,
        backgroundStateChangesStream,
      };
    }),
  );
