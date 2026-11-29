import { randomBytes } from "node:crypto";
import { EventEmitter } from "node:events";
import { Effect, Exit, Stream } from "effect";
import * as Network from "expo-network";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  BackgroundTransferLive,
  BackgroundTransferService,
  buildForegroundNotificationConfig,
  ensureBackgroundTaskDefined,
  formatTransferProgressSummary,
  USHARE_ANDROID_FOREGROUND_SERVICE_TYPE,
  USHARE_ANDROID_NOTIFICATION_CHANNEL_ID,
  USHARE_BACKGROUND_TASK_NAME,
} from "../src/core/transfer/BackgroundTransferLayer";
import {
  DiscoveryLive,
  DiscoveryService,
} from "../src/core/transfer/DiscoveryLayer";
import {
  computePemCertificateFingerprint,
  connectPinnedTlsSocket,
  formatFingerprintColonHex,
  generateEphemeralTlsIdentity,
  normalizeSha256Fingerprint,
  TlsSecurityLive,
  TlsSecurityService,
  verifyPeerCertificateFingerprint,
} from "../src/core/transfer/TlsSecurityLayer";
import {
  buildLocalDeviceInfo,
  CertificateMismatchError,
  isValidTransferPin,
  TransferAbortedError,
  USHARE_API_PREFIX,
  USHARE_PORT,
} from "../src/core/transfer/TransferProtocol.schema";
import {
  createPinRateLimiter,
  TransferServerLive,
  TransferServerService,
} from "../src/core/transfer/TransferServerLayer";

const mockVirtualFs = vi.hoisted(() => new Map<string, Uint8Array>());
const mockVirtualDirs = vi.hoisted(() => new Set<string>());
const mockFreeDisk = vi.hoisted(() => vi.fn(async () => 20_000_000_000));

const mockTaskDefinitions = vi.hoisted(() => new Map<string, () => Promise<unknown>>());
const mockRegisteredTasks = vi.hoisted(() => new Set<string>());
const mockRegisterTaskAsync = vi.hoisted(() =>
  vi.fn(async (name: string) => {
    mockRegisteredTasks.add(name);
  }),
);
const mockUnregisterTaskAsync = vi.hoisted(() =>
  vi.fn(async (name: string) => {
    mockRegisteredTasks.delete(name);
  }),
);

const mockStartForegroundService = vi.hoisted(() => vi.fn(async () => undefined));
const mockUpdateForegroundNotification = vi.hoisted(() => vi.fn(async () => undefined));
const mockStopForegroundService = vi.hoisted(() => vi.fn(async () => undefined));

const mockAppStateListeners = vi.hoisted(() => new Set<(state: string) => void>());
const mockPlatformState = vi.hoisted(() => ({ OS: "android" as "android" | "ios" }));

class MockTcpSocket extends EventEmitter {
  remoteAddress: string;
  destroyed = false;
  paused = false;
  responseChunks: Uint8Array[] = [];
  writtenPayloads: Uint8Array[] = [];
  peerCertData: Record<string, unknown> = {};

  constructor(remoteAddress = "192.168.1.99") {
    super();
    this.remoteAddress = remoteAddress;
  }

  pause() {
    this.paused = true;
    return this;
  }

  resume() {
    this.paused = false;
    return this;
  }

  write(data: string | Uint8Array) {
    const chunk =
      typeof data === "string" ? new TextEncoder().encode(data) : new Uint8Array(data);
    this.responseChunks.push(chunk);
    this.writtenPayloads.push(chunk);
    return true;
  }

  end(data?: string | Uint8Array) {
    if (data !== undefined) {
      this.write(data);
    }
    this.destroyed = true;
    this.emit("close", false);
    return this;
  }

  destroy() {
    this.destroyed = true;
    this.emit("close", true);
    return this;
  }

  async getPeerCertificate() {
    return this.peerCertData;
  }

  getResponseText(): string {
    const total = this.responseChunks.reduce((acc, c) => acc + c.byteLength, 0);
    const merged = new Uint8Array(total);
    let offset = 0;
    for (const chunk of this.responseChunks) {
      merged.set(chunk, offset);
      offset += chunk.byteLength;
    }
    return new TextDecoder().decode(merged);
  }

  parseHttpResponse(): {
    status: number;
    headers: Record<string, string>;
    body: Record<string, unknown>;
  } {
    const raw = this.getResponseText();
    const sep = raw.indexOf("\r\n\r\n");
    const headLines = raw.slice(0, sep).split("\r\n");
    const statusMatch = /^HTTP\/1\.1\s+(\d+)/.exec(headLines[0] ?? "");
    const headers: Record<string, string> = {};
    for (let i = 1; i < headLines.length; i += 1) {
      const idx = headLines[i]!.indexOf(":");
      if (idx > 0) {
        headers[headLines[i]!.slice(0, idx).trim().toLowerCase()] = headLines[i]!
          .slice(idx + 1)
          .trim();
      }
    }
    return {
      status: statusMatch ? Number(statusMatch[1]) : 0,
      headers,
      body: JSON.parse(raw.slice(sep + 4)) as Record<string, unknown>,
    };
  }
}

class MockTcpServer extends EventEmitter {
  readonly isTls: boolean;
  readonly tlsOptions: Record<string, unknown> | undefined;
  private boundPort = USHARE_PORT;
  private readonly onConnection?: ((sock: MockTcpSocket) => void) | undefined;

  constructor(
    isTls: boolean,
    tlsOptions: Record<string, unknown> | undefined,
    onConnection?: (sock: MockTcpSocket) => void,
  ) {
    super();
    this.isTls = isTls;
    this.tlsOptions = tlsOptions;
    this.onConnection = onConnection;
  }

  listen(opts: { port: number; host?: string }, cb?: () => void) {
    this.boundPort = opts.port;
    if (cb) cb();
    return this;
  }

  address() {
    return { address: "0.0.0.0", family: "IPv4", port: this.boundPort };
  }

  close(cb?: (err?: Error) => void) {
    if (cb) cb();
    return this;
  }

  simulateConnection(remoteAddress = "192.168.1.99"): MockTcpSocket {
    const sock = new MockTcpSocket(remoteAddress);
    this.onConnection?.(sock);
    return sock;
  }
}

const mockTcpServers: MockTcpServer[] = vi.hoisted(() => []);
const mockNextPeerCert = vi.hoisted(() => ({ current: {} as Record<string, unknown> }));
const mockNextTlsResponseText = vi.hoisted(() => ({ current: "" }));
const mockLastClientTlsSocket = vi.hoisted(() => ({ current: null as MockTcpSocket | null }));

vi.mock("react-native", () => ({
  Platform: {
    get OS() {
      return mockPlatformState.OS;
    },
    select: (map: Record<string, unknown>) =>
      map[mockPlatformState.OS] ?? map.default,
  },
  AppState: {
    currentState: "active",
    addEventListener: vi.fn((_evt: string, listener: (state: string) => void) => {
      mockAppStateListeners.add(listener);
      return {
        remove: () => mockAppStateListeners.delete(listener),
      };
    }),
  },
  NativeModules: {
    UShareForegroundService: {
      startForegroundService: mockStartForegroundService,
      updateForegroundNotification: mockUpdateForegroundNotification,
      stopForegroundService: mockStopForegroundService,
    },
  },
}));

vi.mock("expo-crypto", () => ({
  getRandomBytes: (count: number) => new Uint8Array(randomBytes(count)),
}));

vi.mock("expo-clipboard", () => ({
  setStringAsync: vi.fn(async () => true),
  getStringAsync: vi.fn(async () => ""),
}));

vi.mock("expo-device", () => ({
  osName: "Android",
  modelName: "Pixel 9",
  brand: "Google",
  deviceType: 1,
  DeviceType: { UNKNOWN: 0, PHONE: 1, TABLET: 2, DESKTOP: 3, TV: 4 },
}));

vi.mock("expo-network", () => ({
  NetworkStateType: {
    NONE: "NONE",
    UNKNOWN: "UNKNOWN",
    CELLULAR: "CELLULAR",
    WIFI: "WIFI",
    BLUETOOTH: "BLUETOOTH",
    ETHERNET: "ETHERNET",
    WIMAX: "WIMAX",
    VPN: "VPN",
    OTHER: "OTHER",
  },
  getNetworkStateAsync: async () => ({
    type: "WIFI" as Network.NetworkStateType,
    isConnected: true,
  }),
  getIpAddressAsync: async () => "192.168.1.42",
}));

vi.mock("expo-task-manager", () => ({
  defineTask: vi.fn((name: string, fn: () => Promise<unknown>) => {
    mockTaskDefinitions.set(name, fn);
  }),
  isTaskDefined: vi.fn((name: string) => mockTaskDefinitions.has(name)),
  isTaskRegisteredAsync: vi.fn(async (name: string) => mockRegisteredTasks.has(name)),
}));

vi.mock("expo-background-fetch", () => ({
  BackgroundFetchResult: {
    NoData: 1,
    NewData: 2,
    Failed: 3,
  },
  registerTaskAsync: mockRegisterTaskAsync,
  unregisterTaskAsync: mockUnregisterTaskAsync,
}));

vi.mock("expo-file-system", () => {
  class MockDirectory {
    readonly uri: string;
    constructor(...parts: Array<string | { uri: string }>) {
      this.uri = parts
        .map((p) => (typeof p === "string" ? p : p.uri).replace(/\/+$/, ""))
        .join("/");
    }
    get exists(): boolean {
      return mockVirtualDirs.has(this.uri);
    }
    create() {
      mockVirtualDirs.add(this.uri);
    }
    delete() {
      mockVirtualDirs.delete(this.uri);
      for (const key of Array.from(mockVirtualFs.keys())) {
        if (key.startsWith(`${this.uri}/`)) {
          mockVirtualFs.delete(key);
        }
      }
    }
  }

  class MockFileHandle {
    offset: number | null = 0;
    private readonly uri: string;
    constructor(uri: string) {
      this.uri = uri;
    }
    async readBytes(length: number): Promise<Uint8Array> {
      const data = mockVirtualFs.get(this.uri);
      if (!data || this.offset === null || this.offset >= data.byteLength) {
        return new Uint8Array(0);
      }
      const end = Math.min(data.byteLength, this.offset + length);
      const slice = data.subarray(this.offset, end);
      this.offset = end;
      return slice;
    }
    writeBytes(bytes: Uint8Array) {
      const existing = mockVirtualFs.get(this.uri) ?? new Uint8Array(0);
      const merged = new Uint8Array(existing.byteLength + bytes.byteLength);
      merged.set(existing, 0);
      merged.set(bytes, existing.byteLength);
      mockVirtualFs.set(this.uri, merged);
      this.offset = merged.byteLength;
    }
    close() {}
  }

  class MockFile {
    readonly uri: string;
    constructor(...parts: Array<string | { uri: string }>) {
      this.uri = parts
        .map((p) => (typeof p === "string" ? p : p.uri).replace(/\/+$/, ""))
        .join("/");
    }
    get exists(): boolean {
      return mockVirtualFs.has(this.uri);
    }
    create(opts?: { overwrite?: boolean }) {
      if (!mockVirtualFs.has(this.uri) || opts?.overwrite) {
        mockVirtualFs.set(this.uri, new Uint8Array(0));
      }
    }
    open(mode?: string) {
      if (mode === "truncate" || !mockVirtualFs.has(this.uri)) {
        mockVirtualFs.set(this.uri, new Uint8Array(0));
      }
      return new MockFileHandle(this.uri);
    }
    delete() {
      mockVirtualFs.delete(this.uri);
    }
  }

  return {
    Directory: MockDirectory,
    File: MockFile,
    FileMode: {
      ReadOnly: "readOnly",
      WriteOnly: "writeOnly",
      Append: "append",
      Truncate: "truncate",
    },
    Paths: {
      cache: "file:///mock-cache",
      document: "file:///mock-docs",
      availableDiskSpace: 20_000_000_000,
    },
  };
});

vi.mock("expo-file-system/legacy", () => ({
  getFreeDiskStorageAsync: mockFreeDisk,
}));

vi.mock("react-native-udp", () => ({
  default: {
    createSocket: vi.fn(() => new EventEmitter()),
  },
}));

vi.mock("react-native-tcp-socket", () => ({
  default: {
    createServer: vi.fn((arg1: unknown, arg2?: unknown) => {
      const cb =
        typeof arg1 === "function"
          ? (arg1 as (sock: MockTcpSocket) => void)
          : (arg2 as ((sock: MockTcpSocket) => void) | undefined);
      const server = new MockTcpServer(false, undefined, cb);
      mockTcpServers.push(server);
      return server;
    }),
    createTLSServer: vi.fn(
      (opts: Record<string, unknown>, cb?: (sock: MockTcpSocket) => void) => {
        const server = new MockTcpServer(true, opts, cb);
        mockTcpServers.push(server);
        return server;
      },
    ),
    connectTLS: vi.fn((_opts: Record<string, unknown>, onSecureConnect?: () => void) => {
      const sock = new MockTcpSocket();
      sock.peerCertData = mockNextPeerCert.current;
      mockLastClientTlsSocket.current = sock;
      queueMicrotask(() => {
        onSecureConnect?.();
      });
      const origWrite = sock.write.bind(sock);
      sock.write = (data: string | Uint8Array) => {
        origWrite(data);
        if (mockNextTlsResponseText.current.length > 0) {
          queueMicrotask(() => {
            sock.emit("data", mockNextTlsResponseText.current);
            sock.emit("close", false);
          });
        }
        return true;
      };
      return sock;
    }),
  },
}));

async function flushMicrotasks(rounds = 8) {
  for (let i = 0; i < rounds; i += 1) {
    await new Promise((resolve) => setTimeout(resolve, 2));
  }
}

describe("Phase 2: Ephemeral TLS & Fingerprint Pinning", () => {
  beforeEach(() => {
    mockVirtualFs.clear();
    mockVirtualDirs.clear();
    mockTcpServers.length = 0;
    mockLastClientTlsSocket.current = null;
    mockNextPeerCert.current = {};
    mockNextTlsResponseText.current = "";
  });

  it("generates per-session X.509 certificate, PKCS#12 keystore, and verifiable SHA-256 fingerprint", async () => {
    const id1 = await generateEphemeralTlsIdentity({
      commonName: "Amber Falcon",
      localIp: "192.168.1.42",
      keyBits: 1024,
    });
    const id2 = await generateEphemeralTlsIdentity({
      commonName: "Amber Falcon",
      localIp: "192.168.1.42",
      keyBits: 1024,
    });

    expect(id1.fingerprint).toMatch(/^[A-F0-9]{64}$/);
    expect(id2.fingerprint).toMatch(/^[A-F0-9]{64}$/);
    expect(id1.fingerprint).not.toBe(id2.fingerprint);
    expect(computePemCertificateFingerprint(id1.certPem)).toBe(id1.fingerprint);
    expect(id1.p12Bytes.byteLength).toBeGreaterThan(200);
    expect(mockVirtualFs.has(id1.keystoreUri)).toBe(true);

    const colonHex = formatFingerprintColonHex(id1.fingerprint);
    expect(normalizeSha256Fingerprint(colonHex)).toBe(id1.fingerprint);

    id1.dispose();
    expect(mockVirtualFs.has(id1.keystoreUri)).toBe(false);
    id2.dispose();
  });

  it("validates peer certificate SHA-256 pins and rejects MITM mismatches immediately", async () => {
    const identity = await generateEphemeralTlsIdentity({
      commonName: "Target Peer",
      keyBits: 1024,
    });

    // Valid SHA-256 colon-hex check
    const verified = await Effect.runPromise(
      verifyPeerCertificateFingerprint({
        peerIp: "192.168.1.77",
        expectedFingerprint: identity.fingerprint,
        peerCertInfo: { fingerprint256: identity.formattedFingerprint },
      }),
    );
    expect(verified).toBe(identity.fingerprint);

    // Mismatched certificate must fail with CertificateMismatchError and destroy socket
    mockNextPeerCert.current = {
      fingerprint256: "AA:".repeat(31) + "BB",
    };

    const mismatchExit = await Effect.runPromiseExit(
      connectPinnedTlsSocket({
        host: "192.168.1.77",
        port: USHARE_PORT,
        expectedFingerprint: identity.fingerprint,
      }),
    );
    expect(Exit.isFailure(mismatchExit)).toBe(true);
    if (Exit.isFailure(mismatchExit)) {
      expect(JSON.stringify(mismatchExit.cause)).toContain(
        CertificateMismatchError.name,
      );
    }
    expect(mockLastClientTlsSocket.current?.destroyed).toBe(true);

    // Matching certificate over DiscoveryService.probePeerByIp (HTTPS) succeeds
    mockNextPeerCert.current = { fingerprint256: identity.formattedFingerprint };
    const peerInfoPayload = JSON.stringify({
      alias: "Target Peer",
      version: "1.0",
      deviceModel: "iPhone 16",
      deviceType: "mobile",
      os: "ios",
      fingerprint: identity.fingerprint,
      port: USHARE_PORT,
      protocol: "https",
      requiresPin: false,
    });
    mockNextTlsResponseText.current = `HTTP/1.1 200 OK\r\nContent-Type: application/json\r\nContent-Length: ${Buffer.byteLength(peerInfoPayload)}\r\n\r\n${peerInfoPayload}`;

    const probedPeer = await Effect.runPromise(
      Effect.gen(function* () {
        const discovery = yield* DiscoveryService;
        return yield* discovery.probePeerByIp("192.168.1.77", {
          protocol: "https",
          expectedFingerprint: identity.fingerprint,
        });
      }).pipe(Effect.provide(DiscoveryLive)),
    );
    expect(probedPeer.alias).toBe("Target Peer");
    expect(probedPeer.protocol).toBe("https");

    // TlsSecurityLive lifecycle check
    const activeTls = await Effect.runPromise(
      Effect.gen(function* () {
        const tls = yield* TlsSecurityService;
        const created = yield* tls.createSessionIdentity({ keyBits: 1024 });
        const loaded = yield* tls.getActiveIdentity;
        expect(loaded?.fingerprint).toBe(created.fingerprint);
        yield* tls.disposeActiveIdentity;
        return yield* tls.getActiveIdentity;
      }).pipe(Effect.provide(TlsSecurityLive)),
    );
    expect(activeTls).toBeNull();
    identity.dispose();
  });
});

describe("Phase 2: PIN Protection, Sliding-Window Rate Limiter & Favorites Quick-Save", () => {
  beforeEach(() => {
    mockVirtualFs.clear();
    mockVirtualDirs.clear();
    mockTcpServers.length = 0;
    mockFreeDisk.mockResolvedValue(20_000_000_000);
  });

  it("enforces 4-to-6 digit PIN validation and 60s lockout after 5 failures per IP", () => {
    expect(isValidTransferPin("1234")).toBe(true);
    expect(isValidTransferPin("048291")).toBe(true);
    expect(isValidTransferPin("123")).toBe(false);
    expect(isValidTransferPin("1234567")).toBe(false);
    expect(isValidTransferPin("12ab")).toBe(false);

    let clock = 1_000_000;
    const limiter = createPinRateLimiter({ now: () => clock });

    for (let i = 1; i <= 4; i += 1) {
      const res = limiter.recordFailure("192.168.1.10");
      expect(res.allowed).toBe(true);
      expect(res.remainingAttempts).toBe(5 - i);
      clock += 1_000;
    }

    // 5th failure locks out IP for 60 seconds
    const fifth = limiter.recordFailure("192.168.1.10");
    expect(fifth.allowed).toBe(false);
    expect(fifth.retryAfterSeconds).toBe(60);

    // Independent peer IP remains unaffected
    expect(limiter.checkStatus("192.168.1.25").allowed).toBe(true);

    // Advance 59s -> still locked
    clock += 59_000;
    expect(limiter.checkStatus("192.168.1.10").allowed).toBe(false);

    // Advance past 60s -> lockout expires cleanly
    clock += 2_000;
    expect(limiter.checkStatus("192.168.1.10").allowed).toBe(true);
  });

  it("enforces TLS server startup, HTTP 429 PIN lockout, and persisted Favorites Quick-Save", async () => {
    let clock = 5_000_000;
    const localInfo = buildLocalDeviceInfo({
      alias: "Receiver Phone",
      fingerprint: "placeholder",
    });

    // Reject malformed PIN on startup
    const badPinExit = await Effect.runPromiseExit(
      Effect.gen(function* () {
        const srv = yield* TransferServerService;
        yield* srv.startServer(localInfo, { pin: "99", tlsKeyBits: 1024 });
      }).pipe(Effect.provide(TransferServerLive)),
    );
    expect(Exit.isFailure(badPinExit)).toBe(true);
    if (Exit.isFailure(badPinExit)) {
      expect(JSON.stringify(badPinExit.cause)).toContain(TransferAbortedError.name);
    }

    // Add trusted favorite in instance #1 (persisted to ushare-favorites.json)
    await Effect.runPromise(
      Effect.gen(function* () {
        const srv = yield* TransferServerService;
        yield* srv.addFavoritePeer({
          fingerprint: "FAVORITE_FP_001",
          alias: "Trusted Laptop",
          deviceModel: "ThinkPad",
          os: "linux",
        });
      }).pipe(Effect.provide(TransferServerLive)),
    );
    expect(mockVirtualFs.has("file:///mock-docs/ushare-favorites.json")).toBe(true);

    // Instance #2 reloads persisted favorites, starts ephemeral TLS server + 6-digit PIN
    await Effect.runPromise(
      Effect.gen(function* () {
        const srv = yield* TransferServerService;
        const started = yield* srv.startServer(localInfo, {
          port: USHARE_PORT,
          pin: "654321",
          autoAccept: false,
          quickSaveFavorites: true,
          enableTls: true,
          tlsKeyBits: 1024,
          pinLockoutNowFn: () => clock,
        });

        expect(started.protocol).toBe("https");
        expect(started.fingerprint).toMatch(/^[A-F0-9]{64}$/);
        const tlsServer = mockTcpServers[mockTcpServers.length - 1]!;
        expect(tlsServer.isTls).toBe(true);

        const buildPrepareReq = (fingerprint: string, pin: string) => {
          const body = JSON.stringify({
            info: {
              alias: "Remote Device",
              version: "1.0",
              deviceModel: "Workstation",
              deviceType: "desktop",
              os: "linux",
              fingerprint,
              port: USHARE_PORT,
              protocol: "https",
            },
            pin,
            files: {
              f1: {
                id: "f1",
                fileName: "archive.zip",
                size: 1024,
                fileType: "application/zip",
              },
            },
          });
          return `POST ${USHARE_API_PREFIX}/prepare-upload HTTP/1.1\r\nContent-Length: ${Buffer.byteLength(body)}\r\n\r\n${body}`;
        };

        // 1. Trigger 5 failed PIN attempts from 192.168.1.50
        for (let i = 1; i <= 4; i += 1) {
          const sock = tlsServer.simulateConnection("192.168.1.50");
          sock.emit("data", buildPrepareReq("UNKNOWN_FP", "000000"));
          yield* Effect.promise(() => flushMicrotasks());
          const res = sock.parseHttpResponse();
          expect(res.status).toBe(401);
          expect(res.body["remainingAttempts"]).toBe(5 - i);
        }

        const fifthSock = tlsServer.simulateConnection("192.168.1.50");
        fifthSock.emit("data", buildPrepareReq("UNKNOWN_FP", "000000"));
        yield* Effect.promise(() => flushMicrotasks());
        const fifthRes = fifthSock.parseHttpResponse();
        expect(fifthRes.status).toBe(429);
        expect(fifthRes.headers["retry-after"]).toBe("60");

        // Even valid PIN from locked IP must still be rejected during 60s lockout
        const lockedValidSock = tlsServer.simulateConnection("192.168.1.50");
        lockedValidSock.emit("data", buildPrepareReq("UNKNOWN_FP", "654321"));
        yield* Effect.promise(() => flushMicrotasks());
        expect(lockedValidSock.parseHttpResponse().status).toBe(429);

        // Advance clock 61s -> unlocked
        clock += 61_000;

        // 2. Favorite peer auto-accepts (Quick Save) even when global autoAccept is false
        const favSock = tlsServer.simulateConnection("192.168.1.50");
        favSock.emit("data", buildPrepareReq("FAVORITE_FP_001", "654321"));
        yield* Effect.promise(() => flushMicrotasks());
        const favRes = favSock.parseHttpResponse();
        expect(favRes.status).toBe(200);
        expect(favRes.body["accepted"]).toBe(true);

        const sessions = yield* srv.getSessions;
        const favSession = sessions.find(
          (s) => s.sender.fingerprint === "FAVORITE_FP_001",
        );
        expect(favSession?.status).toBe("Accepted");
        expect(favSession?.autoAcceptedByFavorite).toBe(true);

        // 3. Unknown peer remains pending Request until manual respondToRequest(false)
        const unknownSock = tlsServer.simulateConnection("192.168.1.60");
        unknownSock.emit("data", buildPrepareReq("STRANGER_FP", "654321"));
        yield* Effect.promise(() => flushMicrotasks());
        const updatedSessions = yield* srv.getSessions;
        const pendingSession = updatedSessions.find(
          (s) => s.sender.fingerprint === "STRANGER_FP",
        );
        expect(pendingSession?.status).toBe("Request");

        yield* srv.respondToRequest(pendingSession!.sessionId, false);
        yield* Effect.promise(() => flushMicrotasks());
        expect(unknownSock.parseHttpResponse().status).toBe(403);

        yield* srv.stopServer;
        expect(
          Array.from(mockVirtualFs.keys()).some((k) => k.endsWith(".p12")),
        ).toBe(false);
      }).pipe(Effect.provide(TransferServerLive)),
    );
  });
});

describe("Phase 2: Background Execution Guard", () => {
  beforeEach(() => {
    mockRegisteredTasks.clear();
    mockStartForegroundService.mockClear();
    mockUpdateForegroundNotification.mockClear();
    mockStopForegroundService.mockClear();
    mockRegisterTaskAsync.mockClear();
    mockUnregisterTaskAsync.mockClear();
    mockPlatformState.OS = "android";
  });

  afterEach(() => {
    mockAppStateListeners.clear();
  });

  it("formats >5 GB progress notifications and runs TaskManager background task definition", async () => {
    expect(ensureBackgroundTaskDefined()).toBe(true);
    expect(mockTaskDefinitions.has(USHARE_BACKGROUND_TASK_NAME)).toBe(true);

    const fiveGb = 5 * 1024 * 1024 * 1024;
    const twoPointFiveGb = Math.floor(fiveGb / 2);
    expect(formatTransferProgressSummary(twoPointFiveGb, fiveGb)).toBe(
      "2.50 GB / 5.00 GB · 50%",
    );

    const note = buildForegroundNotificationConfig([
      {
        sessionId: "s1",
        direction: "receive",
        peerAlias: "Studio Mac",
        totalBytes: fiveGb,
        bytesTransferred: twoPointFiveGb,
        currentFileName: "4k-export.mov",
        startedAt: 100,
      },
    ]);
    expect(note.channelId).toBe(USHARE_ANDROID_NOTIFICATION_CHANNEL_ID);
    expect(note.foregroundServiceType).toBe(USHARE_ANDROID_FOREGROUND_SERVICE_TYPE);
    expect(note.ongoing).toBe(true);
    expect(note.title).toBe("Receiving files from Studio Mac");
    expect(note.body).toContain("4k-export.mov");
  });

  it("ref-counts Android Foreground Service and iOS TaskManager across concurrent transfers & AppState", async () => {
    const fiveGb = 5 * 1024 * 1024 * 1024;

    await Effect.runPromise(
      Effect.gen(function* () {
        const bg = yield* BackgroundTransferService;

        // First active transfer starts Android foreground notification & task registration
        const s1 = yield* bg.acquireTransferGuard({
          sessionId: "sess-a",
          direction: "receive",
          peerAlias: "Pixel Peer",
          totalBytes: fiveGb,
          currentFileName: "backup.tar",
        });
        expect(s1.active).toBe(true);
        expect(s1.androidForegroundActive).toBe(true);
        expect(s1.iosBackgroundTaskRegistered).toBe(true);
        expect(mockStartForegroundService).toHaveBeenCalledTimes(1);
        expect(mockRegisterTaskAsync).toHaveBeenCalledTimes(1);

        // Concurrent second transfer updates existing notification instead of restarting
        yield* bg.acquireTransferGuard({
          sessionId: "sess-b",
          direction: "send",
          peerAlias: "iPad Pro",
          totalBytes: 2_000_000,
        });
        expect(mockStartForegroundService).toHaveBeenCalledTimes(1);
        expect(mockUpdateForegroundNotification).toHaveBeenCalled();

        // Simulate app minimizing to background -> guard remains active and emits state
        for (const listener of mockAppStateListeners) {
          listener("background");
        }
        const bgSnapshot = yield* bg.getGuardState;
        expect(bgSnapshot.appState).toBe("background");
        expect(bgSnapshot.active).toBe(true);

        // Releasing first transfer keeps guard alive for sess-b
        const afterOne = yield* bg.releaseTransferGuard("sess-a");
        expect(afterOne.active).toBe(true);
        expect(mockStopForegroundService).not.toHaveBeenCalled();

        // Releasing final transfer stops Foreground Service & unregisters background task
        const afterAll = yield* bg.releaseTransferGuard("sess-b");
        expect(afterAll.active).toBe(false);
        expect(afterAll.androidForegroundActive).toBe(false);
        expect(afterAll.iosBackgroundTaskRegistered).toBe(false);
        expect(mockStopForegroundService).toHaveBeenCalledTimes(1);
        expect(mockUnregisterTaskAsync).toHaveBeenCalledTimes(1);
      }).pipe(Effect.provide(BackgroundTransferLive)),
    );

    // Confirm TaskManager handler reports NewData while active on iOS and NoData when idle
    mockPlatformState.OS = "ios";
    const taskFn = mockTaskDefinitions.get(USHARE_BACKGROUND_TASK_NAME)!;
    expect(await taskFn()).toBe(1); // NoData

    await Effect.runPromise(
      Effect.gen(function* () {
        const bg = yield* BackgroundTransferService;
        yield* bg.acquireTransferGuard({
          sessionId: "sess-ios",
          direction: "send",
          peerAlias: "Mac Studio",
          totalBytes: fiveGb,
        });
        const state = yield* Stream.runHead(bg.backgroundStateChangesStream);
        expect(state._tag).toBe("Some");
        const taskResult = yield* Effect.promise(() => taskFn());
        expect(taskResult).toBe(2); // NewData
        yield* bg.releaseTransferGuard("sess-ios");
      }).pipe(Effect.provide(BackgroundTransferLive)),
    );
  });
});
