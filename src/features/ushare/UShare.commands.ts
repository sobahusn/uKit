import { Command } from "@effect/ui";
import { Directory } from "expo-file-system";
import { Effect, Queue, Schema, Stream } from "effect";
import { triggerLightHaptic, triggerSuccessHaptic } from "../../core/Haptics";
import { PickerService } from "../../core/PickerLayer";
import { BackgroundTransferService } from "../../core/transfer/BackgroundTransferLayer";
import { DiscoveryService } from "../../core/transfer/DiscoveryLayer";
import { checkLanSocketAvailability } from "../../core/transfer/NativeTransferBridge";
import {
  buildLocalDeviceInfo,
  DeviceOsSchema,
  generateRandomDeviceAlias,
  isValidTransferPin,
  type PeerDevice,
  type SenderPeerInfo,
  type TransferProtocolScheme,
  TransferProtocolSchemeSchema,
  USHARE_PORT,
  sanitizeCrossOsFileName,
} from "../../core/transfer/TransferProtocol.schema";
import { TransferClientService } from "../../core/transfer/TransferClientLayer";
import {
  getFreeDiskBytes,
  TransferServerService,
} from "../../core/transfer/TransferServerLayer";
import { consumePendingUShareHandoff } from "../../core/UShareHandoff";
import { detectFileType } from "../../utils/mimeDetector";
import {
  DiscoveredPeerItemSchema,
  FavoritePeerItemSchema,
  type LanEngineStatus,
  QueuedTransferItemSchema,
  type QueuedTransferItem,
  SendModeSchema,
  UShareMessage,
} from "./UShare.schema";

export interface UShareRuntimeStatusEvent {
  readonly localIp: string | null;
  readonly localPort: number;
  readonly localProtocol: TransferProtocolScheme;
  readonly localFingerprint: string;
  readonly availableDiskBytes: number;
  readonly lanStatus: LanEngineStatus;
  readonly lanStatusMessage: string | null;
  readonly serverRunning: boolean;
  readonly multicastBlocked: boolean;
}

const runtimeStatusListeners = new Set<
  (event: UShareRuntimeStatusEvent) => void
>();

function publishRuntimeStatus(event: UShareRuntimeStatusEvent): void {
  for (const listener of runtimeStatusListeners) {
    listener(event);
  }
}

export const uShareRuntimeStatusStream: Stream.Stream<UShareRuntimeStatusEvent> =
  Stream.callback<UShareRuntimeStatusEvent>((queue) =>
    Effect.sync(() => {
      const listener = (event: UShareRuntimeStatusEvent) => {
        Queue.offerUnsafe(queue, event);
      };
      runtimeStatusListeners.add(listener);
      return Effect.sync(() => {
        runtimeStatusListeners.delete(listener);
      });
    }),
  );

async function collectDirectoryFilesRecursively(
  dir: Directory,
  prefixSegments: readonly string[],
  out: QueuedTransferItem[],
): Promise<void> {
  const entries = dir.list();
  for (let i = 0; i < entries.length; i += 1) {
    const entry = entries[i]!;
    if (entry instanceof Directory) {
      const safeDirName = sanitizeCrossOsFileName(entry.name || "folder");
      await collectDirectoryFilesRecursively(
        entry,
        [...prefixSegments, safeDirName],
        out,
      );
    } else {
      const rawName = entry.name || `file-${out.length + 1}`;
      if (rawName === ".DS_Store" || rawName === "Thumbs.db") {
        continue;
      }
      const relativePath =
        prefixSegments.length > 0
          ? `${prefixSegments.join("/")}/${rawName}`
          : rawName;
      const mimeType =
        entry.type && entry.type.length > 0
          ? entry.type
          : detectFileType({ name: rawName }).mimeType;

      out.push({
        id: `fld-${Date.now().toString(36)}-${out.length}`,
        uri: entry.uri,
        name: rawName,
        size: typeof entry.size === "number" ? entry.size : 0,
        mimeType,
        relativePath,
      });
    }
  }
}

export class InitializeUShareCommand extends Command.Service<InitializeUShareCommand>()(
  "ushare/Initialize",
  {
    args: {
      pinEnabled: Schema.Boolean,
      pinCode: Schema.String,
      quickSaveFavorites: Schema.Boolean,
      autoCopyClipboard: Schema.Boolean,
    },
    success: UShareMessage,
    mode: "switch",
  },
) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const discovery = yield* DiscoveryService;
      const server = yield* TransferServerService;

      return ({ pinEnabled, pinCode, quickSaveFavorites, autoCopyClipboard }) =>
        Effect.gen(function* () {
          const alias = generateRandomDeviceAlias();
          const baseInfo = buildLocalDeviceInfo({
            alias,
            fingerprint: `init-${Date.now().toString(36)}`,
            requiresPin: pinEnabled && isValidTransferPin(pinCode),
          });

          const availableDiskBytes = yield* getFreeDiskBytes.pipe(
            Effect.catch(() => Effect.succeed(0)),
          );
          const favorites = yield* server.loadFavoritePeers.pipe(
            Effect.catch(() => Effect.succeed([])),
          );
          const handoff = consumePendingUShareHandoff();

          // Fork heavy TLS keygen, TCP listen, and UDP multicast setup in a detached
          // daemon after yielding so navigation transitions & initial UI render never block.
          yield* Effect.forkDetach(
            Effect.gen(function* () {
              yield* Effect.sleep("30 millis");

              const availability = yield* Effect.promise(() =>
                checkLanSocketAvailability(),
              );
              if (!availability.available) {
                publishRuntimeStatus({
                  localIp: null,
                  localPort: USHARE_PORT,
                  localProtocol: "https",
                  localFingerprint: "",
                  availableDiskBytes,
                  lanStatus: "dev-build-required",
                  lanStatusMessage:
                    availability.message ??
                    "Development Build Required for LAN Sockets",
                  serverRunning: false,
                  multicastBlocked: true,
                });
                return;
              }

              const startRes = yield* server.startServer(baseInfo, {
                port: USHARE_PORT,
                ...(pinEnabled && isValidTransferPin(pinCode)
                  ? { pin: pinCode }
                  : {}),
                autoAccept: false,
                quickSaveFavorites,
                autoCopyClipboard,
                enableTls: true,
              });

              const advertisedInfo = {
                ...baseInfo,
                port: startRes.port,
                protocol: startRes.protocol,
                fingerprint: startRes.fingerprint,
              };

              const localIpOption = yield* discovery.getLocalLanIp.pipe(
                Effect.map((ip) => ip as string | null),
                Effect.catch(() => Effect.succeed(null)),
              );

              let multicastBlocked = localIpOption === null;
              if (!multicastBlocked) {
                const mcastBlocked = yield* discovery
                  .startMulticastDiscovery(advertisedInfo)
                  .pipe(
                    Effect.map(() => false),
                    Effect.catch(() => Effect.succeed(true)),
                  );
                multicastBlocked = mcastBlocked;
              }

              publishRuntimeStatus({
                localIp: localIpOption,
                localPort: startRes.port,
                localProtocol: startRes.protocol,
                localFingerprint: startRes.fingerprint,
                availableDiskBytes,
                lanStatus: "ready",
                lanStatusMessage: null,
                serverRunning: true,
                multicastBlocked,
              });
            }).pipe(
              Effect.catch((error) =>
                Effect.sync(() => {
                  const message =
                    error !== null &&
                    typeof error === "object" &&
                    "message" in error
                      ? String(error.message)
                      : String(error);
                  const isDevBuildMissing =
                    message.includes("Development Build Required") ||
                    message.includes("native-sockets-unavailable");
                  publishRuntimeStatus({
                    localIp: null,
                    localPort: USHARE_PORT,
                    localProtocol: "https",
                    localFingerprint: "",
                    availableDiskBytes,
                    lanStatus: isDevBuildMissing
                      ? "dev-build-required"
                      : "error",
                    lanStatusMessage: isDevBuildMissing
                      ? "Development Build Required for LAN Sockets"
                      : message,
                    serverRunning: false,
                    multicastBlocked: true,
                  });
                }),
              ),
            ),
          );

          return UShareMessage.SucceededInitialize({
            localAlias: baseInfo.alias,
            localOs: baseInfo.os,
            localDeviceModel: baseInfo.deviceModel,
            localIp: null,
            localPort: USHARE_PORT,
            localProtocol: "https",
            localFingerprint: baseInfo.fingerprint,
            availableDiskBytes,
            lanStatus: "starting",
            lanStatusMessage: null,
            serverRunning: false,
            multicastBlocked: false,
            favorites: [...favorites],
            handoffMode: handoff ? handoff.mode : null,
            handoffItems: handoff
              ? handoff.items.map((item) => ({ ...item }))
              : [],
            handoffText: handoff?.text ?? null,
          });
        }).pipe(
          Effect.catch((error: unknown) =>
            Effect.succeed(
              UShareMessage.FailedInitialize({
                reason:
                  error !== null &&
                  typeof error === "object" &&
                  "message" in error
                    ? String((error as { readonly message: unknown }).message)
                    : String(error),
              }),
            ),
          ),
        );
    }),
  );
}

export class ApplyServerPolicyCommand extends Command.Service<ApplyServerPolicyCommand>()(
  "ushare/ApplyServerPolicy",
  {
    args: {
      localAlias: Schema.String,
      localFingerprint: Schema.String,
      localPort: Schema.Number,
      pinEnabled: Schema.Boolean,
      pinCode: Schema.String,
      quickSaveFavorites: Schema.Boolean,
      autoCopyClipboard: Schema.Boolean,
    },
    success: UShareMessage,
    mode: "switch",
  },
) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const server = yield* TransferServerService;
      return ({
        localAlias,
        localFingerprint,
        localPort,
        pinEnabled,
        pinCode,
        quickSaveFavorites,
        autoCopyClipboard,
      }) =>
        Effect.gen(function* () {
          const availability = yield* Effect.promise(() =>
            checkLanSocketAvailability(),
          );
          if (!availability.available) {
            return UShareMessage.AppliedServerPolicy();
          }
          const baseInfo = buildLocalDeviceInfo({
            alias: localAlias || generateRandomDeviceAlias(),
            fingerprint: localFingerprint,
            port: localPort,
            requiresPin: pinEnabled && isValidTransferPin(pinCode),
          });
          yield* server.startServer(baseInfo, {
            port: localPort,
            ...(pinEnabled && isValidTransferPin(pinCode) ? { pin: pinCode } : {}),
            autoAccept: false,
            quickSaveFavorites,
            autoCopyClipboard,
            enableTls: true,
          });
          return UShareMessage.AppliedServerPolicy();
        }).pipe(
          Effect.catch((error) =>
            Effect.succeed(
              UShareMessage.FailedServerPolicy({ reason: error.message }),
            ),
          ),
        );
    }),
  );
}

export class ProbeManualIpCommand extends Command.Service<ProbeManualIpCommand>()(
  "ushare/ProbeManualIp",
  {
    args: {
      ip: Schema.String,
      port: Schema.optional(Schema.Number),
      protocol: Schema.optional(TransferProtocolSchemeSchema),
    },
    success: UShareMessage,
    mode: "switch",
  },
) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const discovery = yield* DiscoveryService;
      const server = yield* TransferServerService;

      return ({ ip, port, protocol }) =>
        Effect.gen(function* () {
          const resolvedPort = port ?? USHARE_PORT;
          // Try HTTPS first or HTTP fallback for legacy peers without breaking explicit protocol requests.
          const primaryProto = protocol ?? "https";
          const peer = yield* discovery
            .probePeerByIp(ip, { port: resolvedPort, protocol: primaryProto })
            .pipe(
              Effect.catch(() =>
                discovery.probePeerByIp(ip, {
                  port: resolvedPort,
                  protocol: primaryProto === "https" ? "http" : "https",
                }),
              ),
            );
          const isFav = yield* server.isFavoritePeer(peer.fingerprint);
          yield* Effect.sync(() => {
            void triggerLightHaptic();
          });
          return UShareMessage.SucceededManualIpProbe({
            peer: { ...peer, isFavorite: isFav },
          });
        }).pipe(
          Effect.catch((error) =>
            Effect.succeed(
              UShareMessage.FailedManualIpProbe({ reason: error.message }),
            ),
          ),
        );
    }),
  );
}

export class PickSendFilesCommand extends Command.Service<PickSendFilesCommand>()(
  "ushare/PickSendFiles",
  {
    success: UShareMessage,
    mode: "queue",
  },
) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const picker = yield* PickerService;
      return () =>
        picker.pickDocuments({ multiple: true }).pipe(
          Effect.match({
            onSuccess: (picked) =>
              UShareMessage.SucceededPickSendItems({
                mode: "files",
                items: picked.map((file) => ({
                  id: `snd-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
                  uri: file.uri,
                  name: file.name,
                  size: file.size,
                  mimeType: file.mimeType ?? "application/octet-stream",
                })),
              }),
            onFailure: (error) =>
              error._tag === "PickerCanceledError"
                ? UShareMessage.CanceledPickSendItems()
                : UShareMessage.FailedPickSendItems({ reason: error.message }),
          }),
        );
    }),
  );
}

export class PickSendFolderCommand extends Command.Service<PickSendFolderCommand>()(
  "ushare/PickSendFolder",
  {
    success: UShareMessage,
    mode: "queue",
  },
) {
  static readonly layer = this.toLayer(
    Effect.sync(() => () =>
      Effect.tryPromise({
        try: async (): Promise<readonly QueuedTransferItem[]> => {
          const pickedDir = await Directory.pickDirectoryAsync();
          const collected: QueuedTransferItem[] = [];
          const rootName = sanitizeCrossOsFileName(pickedDir.name || "SharedFolder");
          await collectDirectoryFilesRecursively(pickedDir, [rootName], collected);
          return collected;
        },
        catch: (error) => error,
      }).pipe(
        Effect.match({
          onSuccess: (items) =>
            items.length === 0
              ? UShareMessage.FailedPickSendItems({
                  reason: "Selected folder contains no transferable files.",
                })
              : UShareMessage.SucceededPickSendItems({
                  mode: "folder",
                  items: [...items],
                }),
          onFailure: (err) => {
            const msg = String(err);
            return msg.toLowerCase().includes("cancel")
              ? UShareMessage.CanceledPickSendItems()
              : UShareMessage.FailedPickSendItems({
                  reason: `Unable to read selected folder: ${msg}`,
                });
          },
        }),
      ),
    ),
  );
}

export class SendFilesCommand extends Command.Service<SendFilesCommand>()(
  "ushare/SendFiles",
  {
    args: {
      peer: DiscoveredPeerItemSchema,
      senderAlias: Schema.String,
      senderOs: DeviceOsSchema,
      senderDeviceModel: Schema.String,
      senderFingerprint: Schema.String,
      senderPort: Schema.Number,
      senderProtocol: TransferProtocolSchemeSchema,
      items: Schema.Array(QueuedTransferItemSchema),
      pin: Schema.optional(Schema.String),
    },
    success: UShareMessage,
    mode: "queue",
  },
) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const client = yield* TransferClientService;
      const bgGuard = yield* BackgroundTransferService;

      return (args) => {
        const peerDevice: PeerDevice = {
          alias: args.peer.alias,
          version: args.peer.version,
          deviceModel: args.peer.deviceModel,
          deviceType: args.peer.deviceType,
          os: args.peer.os,
          fingerprint: args.peer.fingerprint,
          ip: args.peer.ip,
          port: args.peer.port,
          protocol: args.peer.protocol,
          discoveryMethod: args.peer.discoveryMethod,
          lastSeenAt: args.peer.lastSeenAt,
        };
        const senderInfo: SenderPeerInfo = {
          alias: args.senderAlias,
          version: "1.0",
          deviceModel: args.senderDeviceModel,
          deviceType: "mobile",
          os: args.senderOs,
          fingerprint: args.senderFingerprint,
          port: args.senderPort,
          protocol: args.senderProtocol,
        };
        const totalBytes = args.items.reduce((acc, item) => acc + item.size, 0);
        const guardId = `out-${Date.now().toString(36)}`;

        return Effect.acquireUseRelease(
          bgGuard.acquireTransferGuard({
            sessionId: guardId,
            direction: "send",
            peerAlias: peerDevice.alias,
            totalBytes,
            ...(args.items[0]?.name ? { currentFileName: args.items[0].name } : {}),
          }),
          () =>
            client.sendFilesToPeer({
              peer: peerDevice,
              senderInfo,
              items: args.items,
              pin: args.pin,
            }),
          () => bgGuard.releaseTransferGuard(guardId),
        ).pipe(
          Effect.match({
            onSuccess: (res) => {
              void triggerSuccessHaptic();
              return UShareMessage.SucceededSendTransfer({
                sessionId: res.sessionId,
                peerAlias: peerDevice.alias,
                filesTransferred: res.filesTransferred,
                bytesTransferred: res.bytesTransferred,
                isText: false,
              });
            },
            onFailure: (error) =>
              UShareMessage.FailedTransfer({ reason: error.message }),
          }),
        );
      };
    }),
  );
}

export class SendTextCommand extends Command.Service<SendTextCommand>()(
  "ushare/SendText",
  {
    args: {
      peer: DiscoveredPeerItemSchema,
      senderAlias: Schema.String,
      senderOs: DeviceOsSchema,
      senderDeviceModel: Schema.String,
      senderFingerprint: Schema.String,
      senderPort: Schema.Number,
      senderProtocol: TransferProtocolSchemeSchema,
      text: Schema.String,
      pin: Schema.optional(Schema.String),
    },
    success: UShareMessage,
    mode: "queue",
  },
) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const client = yield* TransferClientService;
      return (args) => {
        const peerDevice: PeerDevice = {
          alias: args.peer.alias,
          version: args.peer.version,
          deviceModel: args.peer.deviceModel,
          deviceType: args.peer.deviceType,
          os: args.peer.os,
          fingerprint: args.peer.fingerprint,
          ip: args.peer.ip,
          port: args.peer.port,
          protocol: args.peer.protocol,
          discoveryMethod: args.peer.discoveryMethod,
          lastSeenAt: args.peer.lastSeenAt,
        };
        const senderInfo: SenderPeerInfo = {
          alias: args.senderAlias,
          version: "1.0",
          deviceModel: args.senderDeviceModel,
          deviceType: "mobile",
          os: args.senderOs,
          fingerprint: args.senderFingerprint,
          port: args.senderPort,
          protocol: args.senderProtocol,
        };
        return client
          .sendTextToPeer({
            peer: peerDevice,
            senderInfo,
            text: args.text,
            pin: args.pin,
          })
          .pipe(
            Effect.match({
              onSuccess: (res) => {
                void triggerSuccessHaptic();
                return UShareMessage.SucceededSendTransfer({
                  sessionId: res.sessionId,
                  peerAlias: peerDevice.alias,
                  filesTransferred: 1,
                  bytesTransferred: res.bytesTransferred,
                  isText: true,
                });
              },
              onFailure: (error) =>
                UShareMessage.FailedTransfer({ reason: error.message }),
            }),
          );
      };
    }),
  );
}

export class RespondIncomingCommand extends Command.Service<RespondIncomingCommand>()(
  "ushare/RespondIncoming",
  {
    args: {
      sessionId: Schema.String,
      accept: Schema.Boolean,
      peerAlias: Schema.String,
      totalBytes: Schema.Number,
    },
    success: UShareMessage,
  },
) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const server = yield* TransferServerService;
      const bgGuard = yield* BackgroundTransferService;
      return ({ sessionId, accept, peerAlias, totalBytes }) =>
        Effect.gen(function* () {
          yield* server.respondToRequest(sessionId, accept);
          if (accept) {
            yield* bgGuard.acquireTransferGuard({
              sessionId,
              direction: "receive",
              peerAlias,
              totalBytes,
            });
          } else {
            yield* bgGuard.releaseTransferGuard(sessionId);
          }
          return UShareMessage.SucceededRespondIncoming({
            sessionId,
            accepted: accept,
          });
        }).pipe(
          Effect.catch((error) =>
            Effect.succeed(
              UShareMessage.FailedRespondIncoming({ reason: error.message }),
            ),
          ),
        );
    }),
  );
}

export class CancelTransferCommand extends Command.Service<CancelTransferCommand>()(
  "ushare/CancelTransfer",
  {
    args: {
      sessionId: Schema.String,
      direction: Schema.Literals(["send", "receive"]),
    },
    success: UShareMessage,
  },
) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const server = yield* TransferServerService;
      const client = yield* TransferClientService;
      const bgGuard = yield* BackgroundTransferService;
      return ({ sessionId, direction }) =>
        Effect.gen(function* () {
          let cleanedTempFiles = 0;
          if (direction === "receive") {
            const res = yield* server
              .cancelSession(sessionId, "canceled-by-receiver")
              .pipe(
                Effect.catch(() =>
                  Effect.succeed({
                    sessionId,
                    status: "Canceled" as const,
                    cleanedTempFiles: 0,
                  }),
                ),
              );
            cleanedTempFiles = res.cleanedTempFiles;
          } else {
            const res = yield* client.cancelOutboundTransfer(
              sessionId,
              "canceled-by-sender",
            );
            cleanedTempFiles = res?.cleanedTempFiles ?? 0;
          }
          yield* bgGuard.releaseTransferGuard(sessionId);
          return UShareMessage.SucceededCancelTransfer({
            sessionId,
            cleanedTempFiles,
          });
        });
    }),
  );
}

export class ToggleFavoritePeerCommand extends Command.Service<ToggleFavoritePeerCommand>()(
  "ushare/ToggleFavoritePeer",
  {
    args: {
      fingerprint: Schema.String,
      alias: Schema.String,
      deviceModel: Schema.String,
      os: DeviceOsSchema,
      currentlyFavorite: Schema.Boolean,
    },
    success: UShareMessage,
  },
) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const server = yield* TransferServerService;
      return ({ fingerprint, alias, deviceModel, os, currentlyFavorite }) =>
        Effect.gen(function* () {
          const next = currentlyFavorite
            ? yield* server.removeFavoritePeer(fingerprint)
            : yield* server.addFavoritePeer({ fingerprint, alias, deviceModel, os });
          yield* Effect.sync(() => {
            void triggerLightHaptic();
          });
          return UShareMessage.SucceededToggleFavorite({ favorites: [...next] });
        });
    }),
  );
}

export class CopyTextToClipboardCommand extends Command.Service<CopyTextToClipboardCommand>()(
  "ushare/CopyText",
  {
    args: { text: Schema.String },
    success: UShareMessage,
  },
) {
  static readonly layer = this.toLayer(
    Effect.sync(() => ({ text }) =>
      Effect.promise(async () => {
        const clipboardMod = await import("expo-clipboard");
        await clipboardMod.setStringAsync(text);
        void triggerLightHaptic();
        return UShareMessage.SucceededCopyText();
      }),
    ),
  );
}

export { FavoritePeerItemSchema, SendModeSchema };
