import { Context, Effect, Layer, Option, Queue, Result, Schema, Stream } from "effect";
import * as Network from "expo-network";
import type UdpSocket from "react-native-udp/lib/types/UdpSocket";
import { loadUdpSocketModule } from "./NativeTransferBridge";
import {
  connectPinnedTlsSocket,
  exchangeJsonOverPinnedTlsSocket,
  normalizeSha256Fingerprint,
} from "./TlsSecurityLayer";
import {
  CertificateMismatchError,
  MulticastBlockedError,
  type PeerAnnouncement,
  PeerAnnouncementSchema,
  type PeerDevice,
  type TransferInfoResponse,
  TransferInfoResponseSchema,
  type TransferProtocolScheme,
  USHARE_API_PREFIX,
  USHARE_MULTICAST_GROUP,
  USHARE_PORT,
} from "./TransferProtocol.schema";

const DEFAULT_PEER_TTL_MS = 30_000;
const DEFAULT_ANNOUNCE_INTERVAL_MS = 5_000;
const DEFAULT_PROBE_TIMEOUT_MS = 3_500;

const utf8Encoder = new TextEncoder();
const utf8Decoder = new TextDecoder();

/**
 * Parses a dotted IPv4 address into four 0..255 octets, or returns null.
 */
export function parseIpv4Octets(
  ip: string,
): readonly [number, number, number, number] | null {
  const trimmed = ip.trim();
  if (trimmed.length === 0) {
    return null;
  }
  const parts = trimmed.split(".");
  if (parts.length !== 4) {
    return null;
  }
  const octets: number[] = [];
  for (const part of parts) {
    if (!/^\d{1,3}$/.test(part)) {
      return null;
    }
    const num = Number(part);
    if (!Number.isInteger(num) || num < 0 || num > 255) {
      return null;
    }
    octets.push(num);
  }
  return [octets[0]!, octets[1]!, octets[2]!, octets[3]!];
}

/**
 * Returns true if the IPv4 address belongs to a reachable LAN unicast interface
 * rather than loopback, unspecified, link-local, CGNAT/VPN virtual tun, or multicast.
 */
export function isUsableLanIpv4(ip: string): boolean {
  const octets = parseIpv4Octets(ip);
  if (octets === null) {
    return false;
  }
  const [o0, o1] = octets;

  // 0.0.0.0/8 (unspecified / default route)
  if (o0 === 0) {
    return false;
  }
  // 127.0.0.0/8 (loopback)
  if (o0 === 127) {
    return false;
  }
  // 169.254.0.0/16 (APIPA link-local)
  if (o0 === 169 && o1 === 254) {
    return false;
  }
  // 100.64.0.0/10 (CGNAT / Tailscale / virtual mesh interfaces)
  if (o0 === 100 && o1 >= 64 && o1 <= 127) {
    return false;
  }
  // 224.0.0.0/4+ (multicast, reserved, broadcast)
  if (o0 >= 224) {
    return false;
  }

  return true;
}

/**
 * Validates the active Expo network state + IP address to exclude VPN,
 * cellular, Bluetooth, and virtual interfaces before binding multicast sockets.
 */
export function filterLanInterface(
  state: {
    readonly type?: Network.NetworkStateType | undefined;
    readonly isConnected?: boolean | undefined;
  },
  ip: string,
): string | null {
  if (state.isConnected === false) {
    return null;
  }
  if (
    state.type === Network.NetworkStateType.VPN ||
    state.type === Network.NetworkStateType.CELLULAR ||
    state.type === Network.NetworkStateType.BLUETOOTH ||
    state.type === Network.NetworkStateType.NONE ||
    state.type === Network.NetworkStateType.WIMAX ||
    state.type === Network.NetworkStateType.UNKNOWN
  ) {
    return null;
  }

  const trimmed = ip.trim();
  return isUsableLanIpv4(trimmed) ? trimmed : null;
}

/**
 * Builds the target peer /info URL for unicast fallback probing.
 */
export function buildInfoEndpointUrl(
  ip: string,
  port: number = USHARE_PORT,
  protocol: TransferProtocolScheme = "http",
): string {
  const host = ip.trim();
  return `${protocol}://${host}:${port}${USHARE_API_PREFIX}/info`;
}

function decodeUdpPayload(raw: unknown): string {
  if (typeof raw === "string") {
    return raw;
  }
  if (raw instanceof Uint8Array) {
    return utf8Decoder.decode(raw);
  }
  if (raw instanceof ArrayBuffer) {
    return utf8Decoder.decode(new Uint8Array(raw));
  }
  return String(raw ?? "");
}

function peerFromAnnouncement(
  announcement: PeerAnnouncement,
  ip: string,
  nowMs: number,
): PeerDevice {
  return {
    alias: announcement.alias,
    version: announcement.version,
    deviceModel: announcement.deviceModel,
    deviceType: announcement.deviceType,
    os: announcement.os,
    fingerprint: announcement.fingerprint,
    ip,
    port: announcement.port,
    protocol: announcement.protocol,
    discoveryMethod: "multicast",
    lastSeenAt: nowMs,
  };
}

function peerFromInfoResponse(
  info: TransferInfoResponse,
  ip: string,
  nowMs: number,
): PeerDevice {
  return {
    alias: info.alias,
    version: info.version,
    deviceModel: info.deviceModel,
    deviceType: info.deviceType,
    os: info.os,
    fingerprint: info.fingerprint,
    ip,
    port: info.port,
    protocol: info.protocol,
    discoveryMethod: "manual",
    lastSeenAt: nowMs,
  };
}

export interface DiscoveryStartOptions {
  readonly port?: number;
  readonly multicastGroup?: string;
  readonly announceIntervalMs?: number;
  readonly peerTtlMs?: number;
}

export interface ManualProbeOptions {
  readonly port?: number;
  readonly protocol?: TransferProtocolScheme;
  readonly timeoutMs?: number;
  readonly expectedFingerprint?: string;
}

export interface DiscoveryServiceShape {
  readonly getLocalLanIp: Effect.Effect<string, MulticastBlockedError>;
  readonly startMulticastDiscovery: (
    localInfo: TransferInfoResponse,
    options?: DiscoveryStartOptions,
  ) => Effect.Effect<void, MulticastBlockedError>;
  readonly stopMulticastDiscovery: Effect.Effect<void, never>;
  readonly announcePresence: (
    localInfo: TransferInfoResponse,
    targetIp?: string,
  ) => Effect.Effect<void, MulticastBlockedError>;
  readonly probePeerByIp: (
    ip: string,
    options?: ManualProbeOptions,
  ) => Effect.Effect<PeerDevice, MulticastBlockedError | CertificateMismatchError>;
  readonly getDiscoveredPeers: Effect.Effect<readonly PeerDevice[], never>;
  readonly clearPeers: Effect.Effect<void, never>;
  readonly peerChangesStream: Stream.Stream<readonly PeerDevice[]>;
}

export class DiscoveryService extends Context.Service<
  DiscoveryService,
  DiscoveryServiceShape
>()("@ukit/core/transfer/DiscoveryService") {}

const globalPeerListeners = new Set<(snapshot: readonly PeerDevice[]) => void>();
let latestGlobalPeers: readonly PeerDevice[] = [];

export const uSharePeerChangesStream: Stream.Stream<readonly PeerDevice[]> =
  Stream.callback<readonly PeerDevice[]>((queue) =>
    Effect.sync(() => {
      const listener = (snapshot: readonly PeerDevice[]) => {
        Queue.offerUnsafe(queue, snapshot);
      };
      globalPeerListeners.add(listener);
      Queue.offerUnsafe(queue, latestGlobalPeers);
      return Effect.sync(() => {
        globalPeerListeners.delete(listener);
      });
    }),
  );

export const DiscoveryLive: Layer.Layer<DiscoveryService> = Layer.effect(
  DiscoveryService,
  Effect.sync(() => {
    const peers = new Map<string, PeerDevice>();
    const listeners = new Set<(snapshot: readonly PeerDevice[]) => void>();
    let activeSocket: UdpSocket | null = null;
    let activeGroup = USHARE_MULTICAST_GROUP;
    let activePort = USHARE_PORT;
    let activeLocalIp: string | null = null;
    let announceTimer: ReturnType<typeof setInterval> | null = null;

    const getSnapshot = (): readonly PeerDevice[] =>
      Array.from(peers.values()).sort((a, b) => b.lastSeenAt - a.lastSeenAt);

    const notifyListeners = () => {
      const snapshot = getSnapshot();
      latestGlobalPeers = snapshot;
      for (const listener of listeners) {
        listener(snapshot);
      }
      for (const globalListener of globalPeerListeners) {
        globalListener(snapshot);
      }
    };

    const pruneExpiredPeers = (nowMs: number, ttlMs: number): boolean => {
      let removed = false;
      for (const [key, peer] of peers.entries()) {
        if (peer.discoveryMethod === "multicast" && nowMs - peer.lastSeenAt > ttlMs) {
          peers.delete(key);
          removed = true;
        }
      }
      return removed;
    };

    const upsertPeer = (peer: PeerDevice) => {
      const key = `${peer.ip}:${peer.port}:${peer.fingerprint}`;
      peers.set(key, peer);
      notifyListeners();
    };

    const cleanupSocketSync = () => {
      if (announceTimer !== null) {
        clearInterval(announceTimer);
        announceTimer = null;
      }
      const socket = activeSocket;
      activeSocket = null;
      const group = activeGroup;
      const localIp = activeLocalIp;
      activeLocalIp = null;

      if (socket !== null) {
        try {
          if (localIp !== null) {
            socket.dropMembership(group, localIp);
          }
        } catch {
          // Ignore membership drop failures when interface already closed.
        }
        try {
          socket.close();
        } catch {
          // Ignore socket close failures during teardown.
        }
      }
    };

    const sendAnnouncementPacket = (
      socket: UdpSocket,
      info: TransferInfoResponse,
      announce: boolean,
      targetHost: string,
      targetPort: number,
    ): Promise<void> =>
      new Promise((resolve, reject) => {
        const packet: PeerAnnouncement = {
          alias: info.alias,
          version: info.version,
          deviceModel: info.deviceModel,
          deviceType: info.deviceType,
          os: info.os,
          fingerprint: info.fingerprint,
          port: info.port,
          protocol: info.protocol,
          announce,
        };
        const encoded = utf8Encoder.encode(JSON.stringify(packet));
        socket.send(
          encoded,
          0,
          encoded.byteLength,
          targetPort,
          targetHost,
          (err?: Error) => {
            if (err) {
              reject(err);
              return;
            }
            resolve();
          },
        );
      });

    const getLocalLanIp: Effect.Effect<string, MulticastBlockedError> =
      Effect.tryPromise({
        try: async () => {
          const [state, ip] = await Promise.all([
            Network.getNetworkStateAsync(),
            Network.getIpAddressAsync(),
          ]);
          const lanIp = filterLanInterface(state, ip);
          if (lanIp === null) {
            throw new MulticastBlockedError({
              interfaceIp: ip,
              reason: "no-lan-interface",
              message:
                "No active Wi-Fi or Ethernet LAN interface is available (VPN, cellular, or disconnected).",
            });
          }
          return lanIp;
        },
        catch: (error) =>
          error instanceof MulticastBlockedError
            ? error
            : new MulticastBlockedError({
                reason: "network-probe-failed",
                message: `Unable to inspect local network interface: ${String(error)}`,
                cause: error,
              }),
      });

    const startMulticastDiscovery = (
      localInfo: TransferInfoResponse,
      options?: DiscoveryStartOptions,
    ): Effect.Effect<void, MulticastBlockedError> =>
      Effect.gen(function* () {
        cleanupSocketSync();

        const localIp = yield* getLocalLanIp;
        const port = options?.port ?? USHARE_PORT;
        const group = options?.multicastGroup ?? USHARE_MULTICAST_GROUP;
        const announceIntervalMs =
          options?.announceIntervalMs ?? DEFAULT_ANNOUNCE_INTERVAL_MS;
        const peerTtlMs = options?.peerTtlMs ?? DEFAULT_PEER_TTL_MS;

        yield* Effect.tryPromise({
          try: async () => {
            const udpSockets = await loadUdpSocketModule();
            if (udpSockets === null) {
              throw new MulticastBlockedError({
                interfaceIp: localIp,
                reason: "native-sockets-unavailable",
                message: "Development Build Required for LAN Sockets",
              });
            }

            return new Promise<void>((resolve, reject) => {
              let settled = false;
              const socket = udpSockets.createSocket({
                type: "udp4",
                reusePort: true,
              });

              const startupTimeout = setTimeout(() => {
                failStartup(
                  "udp-bind-timeout",
                  `Timed out waiting for UDP multicast socket on ${localIp}:${port}.`,
                );
              }, 3_000);

              const failStartup = (reason: string, message: string, cause?: unknown) => {
                if (settled) {
                  return;
                }
                settled = true;
                clearTimeout(startupTimeout);
                try {
                  socket.close();
                } catch {
                  // Ignore cleanup error on failed startup.
                }
                reject(
                  new MulticastBlockedError({
                    interfaceIp: localIp,
                    reason,
                    message,
                    ...(cause !== undefined ? { cause } : {}),
                  }),
                );
              };

              socket.on("error", (err: Error) => {
                if (!settled) {
                  failStartup(
                    "udp-socket-error",
                    `UDP multicast socket failed on ${localIp}:${port} (${err.message}).`,
                    err,
                  );
                }
              });

              socket.on(
                "message",
                (msg: Buffer | string, rinfo: { address: string; port: number }) => {
                  const text = decodeUdpPayload(msg);
                  let parsedJson: unknown;
                  try {
                    parsedJson = JSON.parse(text);
                  } catch {
                    return;
                  }
                  const decoded = Schema.decodeUnknownOption(PeerAnnouncementSchema)(
                    parsedJson,
                  );
                  if (Option.isNone(decoded)) {
                    return;
                  }
                  const announcement = decoded.value;
                  // Ignore our own packets looped back by the multicast group.
                  if (
                    announcement.fingerprint === localInfo.fingerprint ||
                    (rinfo.address === localIp && announcement.port === localInfo.port)
                  ) {
                    return;
                  }

                  const peer = peerFromAnnouncement(
                    announcement,
                    rinfo.address,
                    Date.now(),
                  );
                  upsertPeer(peer);

                  // Reply unicast directly so routers blocking multicast replies still deliver our identity.
                  if (announcement.announce) {
                    void sendAnnouncementPacket(
                      socket,
                      localInfo,
                      false,
                      rinfo.address,
                      USHARE_PORT,
                    ).catch(() => {});
                  }
                },
              );

              socket.on("listening", () => {
                try {
                  socket.setBroadcast(true);
                  socket.addMembership(group, localIp);
                } catch (err) {
                  failStartup(
                    "multicast-join-blocked",
                    `Unable to join multicast group ${group} on ${localIp}. AP Isolation may be enabled; use manual IP entry.`,
                    err,
                  );
                  return;
                }

                activeSocket = socket;
                activeGroup = group;
                activePort = port;
                activeLocalIp = localIp;

                void sendAnnouncementPacket(
                  socket,
                  localInfo,
                  true,
                  group,
                  port,
                ).catch(() => {});

                announceTimer = setInterval(() => {
                  if (pruneExpiredPeers(Date.now(), peerTtlMs)) {
                    notifyListeners();
                  }
                  void sendAnnouncementPacket(
                    socket,
                    localInfo,
                    true,
                    group,
                    port,
                  ).catch(() => {});
                }, announceIntervalMs);

                if (!settled) {
                  settled = true;
                  clearTimeout(startupTimeout);
                  resolve();
                }
              });

              try {
                socket.bind(port, undefined, (bindErr?: Error) => {
                  if (bindErr) {
                    failStartup(
                      "udp-bind-failed",
                      `Failed to bind UDP port ${port}: ${bindErr.message}`,
                      bindErr,
                    );
                  }
                });
              } catch (err) {
                failStartup(
                  "udp-bind-threw",
                  `Failed to open UDP multicast listener on port ${port}.`,
                  err,
                );
              }
            });
          },
          catch: (error) =>
            error instanceof MulticastBlockedError
              ? error
              : new MulticastBlockedError({
                  interfaceIp: localIp,
                  reason: "multicast-init-failed",
                  message: `Multicast discovery failed to start: ${String(error)}`,
                  cause: error,
                }),
        });
      });

    const stopMulticastDiscovery: Effect.Effect<void, never> = Effect.sync(() => {
      cleanupSocketSync();
    });

    const announcePresence = (
      localInfo: TransferInfoResponse,
      targetIp?: string,
    ): Effect.Effect<void, MulticastBlockedError> =>
      Effect.tryPromise({
        try: async () => {
          if (activeSocket === null) {
            throw new MulticastBlockedError({
              ...(activeLocalIp !== null ? { interfaceIp: activeLocalIp } : {}),
              reason: "socket-not-running",
              message: "Multicast discovery socket is not active.",
            });
          }
          const destination = targetIp ?? activeGroup;
          await sendAnnouncementPacket(
            activeSocket,
            localInfo,
            true,
            destination,
            activePort,
          );
        },
        catch: (error) =>
          error instanceof MulticastBlockedError
            ? error
            : new MulticastBlockedError({
                ...(activeLocalIp !== null ? { interfaceIp: activeLocalIp } : {}),
                reason: "udp-send-failed",
                message: `Failed to broadcast peer announcement: ${String(error)}`,
                cause: error,
              }),
      });

    const probePeerByIp = (
      ip: string,
      options?: ManualProbeOptions,
    ): Effect.Effect<PeerDevice, MulticastBlockedError | CertificateMismatchError> =>
      Effect.gen(function* () {
        const trimmedIp = ip.trim();
        if (trimmedIp.length === 0) {
          return yield* Effect.fail(
            new MulticastBlockedError({
              reason: "invalid-peer-ip",
              message: "Peer IP address cannot be empty.",
            }),
          );
        }

        const port = options?.port ?? USHARE_PORT;
        const protocol = options?.protocol ?? "http";
        const timeoutMs = options?.timeoutMs ?? DEFAULT_PROBE_TIMEOUT_MS;
        const endpoint = buildInfoEndpointUrl(trimmedIp, port, protocol);

        let rawJson: unknown;
        if (protocol === "https" && options?.expectedFingerprint !== undefined) {
          const tlsSocket = yield* connectPinnedTlsSocket({
            host: trimmedIp,
            port,
            expectedFingerprint: options.expectedFingerprint,
            timeoutMs,
          });
          rawJson = yield* Effect.tryPromise({
            try: async () => {
              try {
                const res = await exchangeJsonOverPinnedTlsSocket(tlsSocket, {
                  method: "GET",
                  path: `${USHARE_API_PREFIX}/info`,
                  hostHeader: `${trimmedIp}:${port}`,
                });
                if (res.status < 200 || res.status >= 300) {
                  throw new Error(`HTTP ${res.status} from ${endpoint}`);
                }
                return res.body;
              } finally {
                try {
                  tlsSocket.destroy();
                } catch {
                  // Ignore socket close error after probe.
                }
              }
            },
            catch: (error) =>
              new MulticastBlockedError({
                interfaceIp: trimmedIp,
                reason: "manual-probe-unreachable",
                message: `Could not reach pinned TLS peer at ${endpoint}: ${String(error)}`,
                cause: error,
              }),
          });
        } else {
          rawJson = yield* Effect.tryPromise({
            try: async () => {
              const controller = new AbortController();
              const timer = setTimeout(() => controller.abort(), timeoutMs);
              try {
                const response = await fetch(endpoint, {
                  method: "GET",
                  headers: { Accept: "application/json" },
                  signal: controller.signal,
                });
                if (!response.ok) {
                  throw new Error(`HTTP ${response.status} from ${endpoint}`);
                }
                return (await response.json()) as unknown;
              } finally {
                clearTimeout(timer);
              }
            },
            catch: (error) =>
              new MulticastBlockedError({
                interfaceIp: trimmedIp,
                reason: "manual-probe-unreachable",
                message: `Could not reach uShare peer at ${endpoint}: ${String(error)}`,
                cause: error,
              }),
          });
        }

        const decodedResult = Schema.decodeUnknownResult(TransferInfoResponseSchema)(
          rawJson,
        );
        if (Result.isFailure(decodedResult)) {
          return yield* Effect.fail(
            new MulticastBlockedError({
              interfaceIp: trimmedIp,
              reason: "invalid-peer-response",
              message: `Peer at ${endpoint} returned an invalid uShare info payload.`,
              cause: decodedResult.failure,
            }),
          );
        }

        const info = decodedResult.success;
        if (options?.expectedFingerprint !== undefined) {
          const expectedFp = normalizeSha256Fingerprint(options.expectedFingerprint);
          const actualFp = normalizeSha256Fingerprint(info.fingerprint);
          if (expectedFp !== actualFp) {
            return yield* Effect.fail(
              new CertificateMismatchError({
                peerIp: trimmedIp,
                expectedFingerprint: options.expectedFingerprint,
                actualFingerprint: info.fingerprint,
                message: `Peer identity fingerprint mismatch at ${trimmedIp}.`,
              }),
            );
          }
        }

        const peer = peerFromInfoResponse(info, trimmedIp, Date.now());
        upsertPeer(peer);
        return peer;
      });

    const getDiscoveredPeers: Effect.Effect<readonly PeerDevice[], never> = Effect.sync(
      getSnapshot,
    );

    const clearPeers: Effect.Effect<void, never> = Effect.sync(() => {
      peers.clear();
      notifyListeners();
    });

    const peerChangesStream: Stream.Stream<readonly PeerDevice[]> = Stream.callback<
      readonly PeerDevice[]
    >((queue) =>
      Effect.sync(() => {
        const listener = (snapshot: readonly PeerDevice[]) => {
          Queue.offerUnsafe(queue, snapshot);
        };
        listeners.add(listener);
        Queue.offerUnsafe(queue, getSnapshot());
        return Effect.sync(() => {
          listeners.delete(listener);
        });
      }),
    );

    return {
      getLocalLanIp,
      startMulticastDiscovery,
      stopMulticastDiscovery,
      announcePresence,
      probePeerByIp,
      getDiscoveredPeers,
      clearPeers,
      peerChangesStream,
    };
  }),
);
