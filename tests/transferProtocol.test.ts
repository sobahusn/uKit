import { EventEmitter } from "node:events";
import { Effect, Exit } from "effect";
import * as Network from "expo-network";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  buildInfoEndpointUrl,
  DiscoveryLive,
  DiscoveryService,
  filterLanInterface,
  isUsableLanIpv4,
} from "../src/core/transfer/DiscoveryLayer";
import {
  buildLocalDeviceInfo,
  CertificateMismatchError,
  detectDeviceOs,
  generateRandomDeviceAlias,
  InsufficientStorageError,
  MAX_FILENAME_UTF8_BYTES,
  MulticastBlockedError,
  sanitizeCrossOsFileName,
  USHARE_API_PREFIX,
  USHARE_CHUNK_SIZE_BYTES,
  USHARE_PORT,
  utf8ByteLength,
} from "../src/core/transfer/TransferProtocol.schema";
import {
  assertSufficientDiskSpace,
  createHttpStreamParser,
  TransferServerLive,
  TransferServerService,
  transitionTransferStatus,
} from "../src/core/transfer/TransferServerLayer";

const mockNetworkState = vi.hoisted(() =>
  vi.fn(async () => ({
    type: "WIFI" as Network.NetworkStateType,
    isConnected: true,
    isInternetReachable: false,
  })),
);
const mockNetworkIp = vi.hoisted(() => vi.fn(async () => "192.168.1.42"));
const mockFreeDiskSpace = vi.hoisted(() => vi.fn(async () => 10_000_000));

interface VirtualFileRecord {
  data: Uint8Array;
}

const mockVirtualFs = vi.hoisted(() => new Map<string, VirtualFileRecord>());
const mockVirtualDirs = vi.hoisted(() => new Set<string>());

const mockUdpSockets: MockUdpSocket[] = vi.hoisted(() => []);
const mockUdpJoinThrows = vi.hoisted(() => ({ current: false }));

class MockUdpSocket extends EventEmitter {
  boundPort: number | null = null;
  joinedGroups: string[] = [];
  sentPackets: Array<{ payload: string; port: number; address: string }> = [];
  closed = false;

  bind(port: number, _address?: string, callback?: (err?: Error) => void) {
    this.boundPort = port;
    if (callback) callback();
    queueMicrotask(() => {
      this.emit("listening");
    });
  }

  setBroadcast(_flag: boolean) {}

  addMembership(group: string, _iface?: string) {
    if (mockUdpJoinThrows.current) {
      throw new Error("EPERM multicast blocked");
    }
    this.joinedGroups.push(group);
  }

  dropMembership(group: string, _iface?: string) {
    this.joinedGroups = this.joinedGroups.filter((g) => g !== group);
  }

  send(
    msg: string | Uint8Array,
    offset = 0,
    length?: number,
    port = USHARE_PORT,
    address = "127.0.0.1",
    callback?: (err?: Error) => void,
  ) {
    const bytes =
      typeof msg === "string"
        ? new TextEncoder().encode(msg)
        : msg.subarray(offset, length !== undefined ? offset + length : undefined);
    this.sentPackets.push({
      payload: new TextDecoder().decode(bytes),
      port,
      address,
    });
    if (callback) callback();
  }

  close(callback?: () => void) {
    this.closed = true;
    this.emit("close");
    if (callback) callback();
  }
}

class MockTcpSocket extends EventEmitter {
  remoteAddress = "192.168.1.99";
  destroyed = false;
  paused = false;
  responseChunks: Uint8Array[] = [];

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

  parseHttpJsonResponse(): { status: number; body: Record<string, unknown> } {
    const raw = this.getResponseText();
    const sep = raw.indexOf("\r\n\r\n");
    const head = raw.slice(0, sep);
    const bodyText = raw.slice(sep + 4);
    const statusMatch = /^HTTP\/1\.1\s+(\d+)/.exec(head);
    return {
      status: statusMatch ? Number(statusMatch[1]) : 0,
      body: JSON.parse(bodyText) as Record<string, unknown>,
    };
  }
}

class MockTcpServer extends EventEmitter {
  listening = false;
  private boundPort = USHARE_PORT;
  private readonly onConnection?: ((socket: MockTcpSocket) => void) | undefined;

  constructor(onConnection?: (socket: MockTcpSocket) => void) {
    super();
    this.onConnection = onConnection;
    if (onConnection) {
      this.on("connection", onConnection);
    }
  }

  listen(opts: { port: number; host?: string }, cb?: () => void) {
    this.boundPort = opts.port;
    this.listening = true;
    if (cb) cb();
    return this;
  }

  address() {
    return { address: "0.0.0.0", family: "IPv4", port: this.boundPort };
  }

  close(cb?: (err?: Error) => void) {
    this.listening = false;
    if (cb) cb();
    return this;
  }

  simulateConnection(): MockTcpSocket {
    const sock = new MockTcpSocket();
    if (!this.onConnection) {
      throw new Error("MockTcpServer has no connection handler");
    }
    this.emit("connection", sock);
    return sock;
  }
}

const mockTcpServers: MockTcpServer[] = vi.hoisted(() => []);

vi.mock("react-native", () => ({
  Platform: {
    OS: "android",
    select: (map: Record<string, unknown>) => map.android ?? map.default,
  },
}));

vi.mock("expo-device", () => ({
  osName: "Android",
  modelName: "Pixel 9 Pro",
  brand: "Google",
  deviceType: 1,
  DeviceType: {
    UNKNOWN: 0,
    PHONE: 1,
    TABLET: 2,
    DESKTOP: 3,
    TV: 4,
  },
}));

vi.mock("expo-crypto", () => ({
  getRandomBytes: (count: number) => new Uint8Array(count),
}));

vi.mock("expo-clipboard", () => ({
  setStringAsync: vi.fn(async () => true),
  getStringAsync: vi.fn(async () => ""),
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
  getNetworkStateAsync: mockNetworkState,
  getIpAddressAsync: mockNetworkIp,
}));

vi.mock("expo-file-system", () => {
  class MockDirectory {
    readonly uri: string;
    constructor(...uris: Array<string | { uri: string }>) {
      const joined = uris
        .map((part) => (typeof part === "string" ? part : part.uri).replace(/\/+$/, ""))
        .join("/");
      this.uri = joined;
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
    private readonly fileUri: string;
    closed = false;

    constructor(uri: string) {
      this.fileUri = uri;
    }

    async readBytes(length: number): Promise<Uint8Array> {
      const entry = mockVirtualFs.get(this.fileUri);
      if (!entry || this.offset === null || this.offset >= entry.data.byteLength) {
        return new Uint8Array(0);
      }
      const end = Math.min(entry.data.byteLength, this.offset + length);
      const slice = entry.data.subarray(this.offset, end);
      this.offset = end;
      return slice;
    }

    writeBytes(bytes: Uint8Array) {
      if (this.closed) {
        throw new Error("Cannot write to closed FileHandle");
      }
      const existing = mockVirtualFs.get(this.fileUri)?.data ?? new Uint8Array(0);
      const merged = new Uint8Array(existing.byteLength + bytes.byteLength);
      merged.set(existing, 0);
      merged.set(bytes, existing.byteLength);
      mockVirtualFs.set(this.fileUri, { data: merged });
      this.offset = merged.byteLength;
    }

    close() {
      this.closed = true;
    }
  }

  class MockFile {
    readonly uri: string;
    constructor(...uris: Array<string | { uri: string }>) {
      const joined = uris
        .map((part) => (typeof part === "string" ? part : part.uri).replace(/\/+$/, ""))
        .join("/");
      this.uri = joined;
    }
    get exists(): boolean {
      return mockVirtualFs.has(this.uri);
    }
    create(opts?: { overwrite?: boolean }) {
      if (!mockVirtualFs.has(this.uri) || opts?.overwrite) {
        mockVirtualFs.set(this.uri, { data: new Uint8Array(0) });
      }
    }
    open(mode?: string) {
      if (mode === "truncate" || !mockVirtualFs.has(this.uri)) {
        mockVirtualFs.set(this.uri, { data: new Uint8Array(0) });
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
      availableDiskSpace: 5_000_000,
    },
  };
});

vi.mock("expo-file-system/legacy", () => ({
  getFreeDiskStorageAsync: mockFreeDiskSpace,
}));

vi.mock("react-native-udp", () => ({
  default: {
    createSocket: vi.fn(() => {
      const sock = new MockUdpSocket();
      mockUdpSockets.push(sock);
      return sock;
    }),
  },
}));

vi.mock("react-native-tcp-socket", () => ({
  default: {
    createServer: vi.fn((arg1: unknown, arg2?: unknown) => {
      const listener =
        typeof arg1 === "function"
          ? (arg1 as (sock: MockTcpSocket) => void)
          : (arg2 as ((sock: MockTcpSocket) => void) | undefined);
      const server = new MockTcpServer(listener);
      mockTcpServers.push(server);
      return server;
    }),
  },
}));

async function flushMicrotasks(rounds = 8) {
  for (let i = 0; i < rounds; i += 1) {
    await new Promise((resolve) => setTimeout(resolve, 2));
  }
}

describe("uShare TransferProtocol schema & sanitization", () => {
  it("sanitizes path traversal, reserved chars, reserved Windows stems, and multi-byte UTF-8 lengths", () => {
    expect(sanitizeCrossOsFileName("../../etc/passwd")).toBe("passwd");
    expect(sanitizeCrossOsFileName("C:\\Users\\evil\\secret.exe")).toBe(
      "secret.exe",
    );
    expect(sanitizeCrossOsFileName('report<2026>:*"final"|?.pdf')).toBe(
      "report_2026____final___.pdf",
    );
    expect(sanitizeCrossOsFileName("CON.txt")).toBe("_CON.txt");
    expect(sanitizeCrossOsFileName("nul")).toBe("_nul");
    expect(sanitizeCrossOsFileName("  trailing.dots...   ")).toBe("trailing.dots");
    expect(sanitizeCrossOsFileName("...")).toBe("ushare_file");

    // 100 CJK chars (300 UTF-8 bytes) + .pdf (4 bytes) -> must clamp <= 255 bytes & preserve .pdf
    const longCjk = `${"文".repeat(100)}.pdf`;
    const clamped = sanitizeCrossOsFileName(longCjk);
    expect(clamped.endsWith(".pdf")).toBe(true);
    expect(utf8ByteLength(clamped)).toBeLessThanOrEqual(MAX_FILENAME_UTF8_BYTES);
  });

  it("generates two-word device aliases and reads device metadata", () => {
    const alias = generateRandomDeviceAlias(42);
    expect(alias.split(" ")).toHaveLength(2);
    expect(detectDeviceOs()).toBe("android");

    const info = buildLocalDeviceInfo({
      alias: "Amber Falcon",
      fingerprint: "fp-local-001",
      requiresPin: true,
    });
    expect(info).toEqual({
      alias: "Amber Falcon",
      version: "1.0",
      deviceModel: "Pixel 9 Pro",
      deviceType: "mobile",
      os: "android",
      fingerprint: "fp-local-001",
      port: USHARE_PORT,
      protocol: "http",
      requiresPin: true,
    });
  });
});

describe("uShare DiscoveryLayer", () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    mockUdpSockets.length = 0;
    mockUdpJoinThrows.current = false;
    mockNetworkState.mockResolvedValue({
      type: Network.NetworkStateType.WIFI,
      isConnected: true,
      isInternetReachable: false,
    });
    mockNetworkIp.mockResolvedValue("192.168.1.42");
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it("filters out VPN, cellular, loopback, link-local, and CGNAT interfaces", () => {
    expect(isUsableLanIpv4("192.168.1.42")).toBe(true);
    expect(isUsableLanIpv4("10.0.0.5")).toBe(true);
    expect(isUsableLanIpv4("172.16.2.8")).toBe(true);

    expect(isUsableLanIpv4("0.0.0.0")).toBe(false);
    expect(isUsableLanIpv4("127.0.0.1")).toBe(false);
    expect(isUsableLanIpv4("169.254.12.9")).toBe(false);
    expect(isUsableLanIpv4("100.64.0.1")).toBe(false);
    expect(isUsableLanIpv4("224.0.0.167")).toBe(false);

    expect(
      filterLanInterface(
        { type: Network.NetworkStateType.VPN, isConnected: true },
        "192.168.1.42",
      ),
    ).toBeNull();
    expect(
      filterLanInterface(
        { type: Network.NetworkStateType.CELLULAR, isConnected: true },
        "192.168.1.42",
      ),
    ).toBeNull();
    expect(
      filterLanInterface(
        { type: Network.NetworkStateType.WIFI, isConnected: true },
        "192.168.1.42",
      ),
    ).toBe("192.168.1.42");

    expect(buildInfoEndpointUrl("192.168.1.88")).toBe(
      `http://192.168.1.88:${USHARE_PORT}${USHARE_API_PREFIX}/info`,
    );
  });

  it("discovers peers over UDP multicast, ignores self packets, and handles MulticastBlockedError", async () => {
    const localInfo = buildLocalDeviceInfo({
      alias: "Jade Heron",
      fingerprint: "fp-self",
    });

    await Effect.runPromise(
      Effect.gen(function* () {
        const discovery = yield* DiscoveryService;
        yield* discovery.startMulticastDiscovery(localInfo, {
          announceIntervalMs: 60_000,
        });

        const sock = mockUdpSockets[0]!;
        expect(sock.boundPort).toBe(USHARE_PORT);
        expect(sock.joinedGroups).toContain("224.0.0.167");

        // Self packet should be ignored
        sock.emit(
          "message",
          Buffer.from(
            JSON.stringify({ ...localInfo, announce: true }),
          ),
          { address: "192.168.1.42", port: USHARE_PORT },
        );
        expect(yield* discovery.getDiscoveredPeers).toHaveLength(0);

        // Remote peer announcement should be registered and trigger unicast reply
        sock.emit(
          "message",
          Buffer.from(
            JSON.stringify({
              alias: "Cobalt Lynx",
              version: "1.0",
              deviceModel: "MacBook Pro",
              deviceType: "desktop",
              os: "macos",
              fingerprint: "fp-mac-1",
              port: USHARE_PORT,
              protocol: "http",
              announce: true,
            }),
          ),
          { address: "192.168.1.77", port: USHARE_PORT },
        );

        const peers = yield* discovery.getDiscoveredPeers;
        expect(peers).toHaveLength(1);
        expect(peers[0]).toMatchObject({
          alias: "Cobalt Lynx",
          ip: "192.168.1.77",
          discoveryMethod: "multicast",
        });
        expect(
          sock.sentPackets.some(
            (pkt) =>
              pkt.address === "192.168.1.77" &&
              JSON.parse(pkt.payload).announce === false,
          ),
        ).toBe(true);

        yield* discovery.stopMulticastDiscovery;
        expect(sock.closed).toBe(true);
      }).pipe(Effect.provide(DiscoveryLive)),
    );

    mockUdpJoinThrows.current = true;
    const blockedExit = await Effect.runPromiseExit(
      Effect.gen(function* () {
        const discovery = yield* DiscoveryService;
        yield* discovery.startMulticastDiscovery(localInfo);
      }).pipe(Effect.provide(DiscoveryLive)),
    );
    expect(Exit.isFailure(blockedExit)).toBe(true);
    if (Exit.isFailure(blockedExit)) {
      const errJson = JSON.stringify(blockedExit.cause);
      expect(errJson).toContain(MulticastBlockedError.name);
    }
  });

  it("supports unicast manual IP fallback and verifies expected fingerprint", async () => {
    globalThis.fetch = vi.fn(async () => {
      return new Response(
        JSON.stringify({
          alias: "Silver Otter",
          version: "1.0",
          deviceModel: "iPhone 16",
          deviceType: "mobile",
          os: "ios",
          fingerprint: "fp-ios-999",
          port: USHARE_PORT,
          protocol: "http",
          requiresPin: false,
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    }) as typeof fetch;

    const peer = await Effect.runPromise(
      Effect.gen(function* () {
        const discovery = yield* DiscoveryService;
        return yield* discovery.probePeerByIp("192.168.1.99");
      }).pipe(Effect.provide(DiscoveryLive)),
    );
    expect(peer.alias).toBe("Silver Otter");
    expect(peer.discoveryMethod).toBe("manual");

    const mismatchExit = await Effect.runPromiseExit(
      Effect.gen(function* () {
        const discovery = yield* DiscoveryService;
        return yield* discovery.probePeerByIp("192.168.1.99", {
          expectedFingerprint: "fp-wrong",
        });
      }).pipe(Effect.provide(DiscoveryLive)),
    );
    expect(Exit.isFailure(mismatchExit)).toBe(true);
    if (Exit.isFailure(mismatchExit)) {
      expect(JSON.stringify(mismatchExit.cause)).toContain(
        CertificateMismatchError.name,
      );
    }
  });
});

describe("uShare TransferServerLayer", () => {
  beforeEach(() => {
    mockVirtualFs.clear();
    mockVirtualDirs.clear();
    mockTcpServers.length = 0;
    mockFreeDiskSpace.mockResolvedValue(10_000_000);
  });

  it("enforces 1.1x storage safety check and deterministic state transitions", async () => {
    await Effect.runPromise(assertSufficientDiskSpace(1_000, 1_100));

    const lowDiskExit = await Effect.runPromiseExit(
      assertSufficientDiskSpace(1_000, 1_099),
    );
    expect(Exit.isFailure(lowDiskExit)).toBe(true);
    if (Exit.isFailure(lowDiskExit)) {
      expect(JSON.stringify(lowDiskExit.cause)).toContain(
        InsufficientStorageError.name,
      );
    }

    const s1 = await Effect.runPromise(
      transitionTransferStatus("sess-1", "Request", "Accepted"),
    );
    const s2 = await Effect.runPromise(
      transitionTransferStatus("sess-1", s1, "Uploading"),
    );
    const s3 = await Effect.runPromise(
      transitionTransferStatus("sess-1", s2, "Finished"),
    );
    expect(s3).toBe("Finished");

    const illegalExit = await Effect.runPromiseExit(
      transitionTransferStatus("sess-1", "Finished", "Accepted"),
    );
    expect(Exit.isFailure(illegalExit)).toBe(true);
  });

  it("parses Content-Length and Transfer-Encoding: chunked bodies in <=64KB slices", async () => {
    const receivedChunkLengths: number[] = [];
    const collected: Uint8Array[] = [];
    let completed = false;

    const parser = createHttpStreamParser({
      onHeaders: () => {},
      onBodyChunk: (chunk) => {
        receivedChunkLengths.push(chunk.byteLength);
        collected.push(new Uint8Array(chunk));
      },
      onComplete: () => {
        completed = true;
      },
    });

    const payloadSize = 150_000;
    const rawBody = new Uint8Array(payloadSize);
    for (let i = 0; i < payloadSize; i += 1) {
      rawBody[i] = i % 251;
    }

    const headerBytes = new TextEncoder().encode(
      `POST ${USHARE_API_PREFIX}/upload HTTP/1.1\r\nTransfer-Encoding: chunked\r\n\r\n`,
    );
    const chunkHex = new TextEncoder().encode(`${payloadSize.toString(16)}\r\n`);
    const closing = new TextEncoder().encode("\r\n0\r\n\r\n");

    const frame = new Uint8Array(
      headerBytes.byteLength +
        chunkHex.byteLength +
        rawBody.byteLength +
        closing.byteLength,
    );
    let cursor = 0;
    frame.set(headerBytes, cursor);
    cursor += headerBytes.byteLength;
    frame.set(chunkHex, cursor);
    cursor += chunkHex.byteLength;
    frame.set(rawBody, cursor);
    cursor += rawBody.byteLength;
    frame.set(closing, cursor);

    // Push in uneven 40KB TCP segments
    for (let i = 0; i < frame.byteLength; i += 40_000) {
      await parser.push(frame.subarray(i, Math.min(frame.byteLength, i + 40_000)));
    }

    expect(completed).toBe(true);
    expect(Math.max(...receivedChunkLengths)).toBeLessThanOrEqual(
      USHARE_CHUNK_SIZE_BYTES,
    );
    expect(receivedChunkLengths.length).toBeGreaterThanOrEqual(3);
    const reconstructedTotal = collected.reduce((acc, c) => acc + c.byteLength, 0);
    expect(reconstructedTotal).toBe(payloadSize);
  });

  it("handles prepare-upload PIN & disk checks, chunked 150KB file streaming, and disconnect .part cleanup", async () => {
    const localInfo = buildLocalDeviceInfo({
      alias: "Receiver Phone",
      fingerprint: "fp-recv",
      requiresPin: true,
    });

    await Effect.runPromise(
      Effect.gen(function* () {
        const serverService = yield* TransferServerService;
        yield* serverService.startServer(localInfo, {
          port: USHARE_PORT,
          pin: "4821",
          autoAccept: true,
          enableTls: false,
        });

        const tcpServer = mockTcpServers[0]!;

        // 1. Wrong PIN rejected with 401
        const badPinSock = tcpServer.simulateConnection();
        const badPinBody = JSON.stringify({
          info: {
            alias: "Sender",
            version: "1.0",
            deviceModel: "Laptop",
            deviceType: "desktop",
            os: "linux",
            fingerprint: "fp-send",
            port: USHARE_PORT,
            protocol: "http",
          },
          pin: "0000",
          files: {
            f1: {
              id: "f1",
              fileName: "../../bad:file*.bin",
              size: 150_000,
              fileType: "application/octet-stream",
            },
          },
        });
        badPinSock.emit(
          "data",
          `POST ${USHARE_API_PREFIX}/prepare-upload HTTP/1.1\r\nContent-Length: ${Buffer.byteLength(badPinBody)}\r\n\r\n${badPinBody}`,
        );
        yield* Effect.promise(() => flushMicrotasks());
        expect(badPinSock.parseHttpJsonResponse().status).toBe(401);

        // 2. Insufficient disk storage rejected with 507
        mockFreeDiskSpace.mockResolvedValueOnce(160_000); // needs 150_000 * 1.1 = 165_000
        const lowDiskSock = tcpServer.simulateConnection();
        const validPinBody = badPinBody.replace('"0000"', '"4821"');
        lowDiskSock.emit(
          "data",
          `POST ${USHARE_API_PREFIX}/prepare-upload HTTP/1.1\r\nContent-Length: ${Buffer.byteLength(validPinBody)}\r\n\r\n${validPinBody}`,
        );
        yield* Effect.promise(() => flushMicrotasks());
        expect(lowDiskSock.parseHttpJsonResponse().status).toBe(507);

        // 3. Successful prepare-upload + streamed 150KB upload + .part cleanup
        const prepareSock = tcpServer.simulateConnection();
        prepareSock.emit(
          "data",
          `POST ${USHARE_API_PREFIX}/prepare-upload HTTP/1.1\r\nContent-Length: ${Buffer.byteLength(validPinBody)}\r\n\r\n${validPinBody}`,
        );
        yield* Effect.promise(() => flushMicrotasks());
        const prepRes = prepareSock.parseHttpJsonResponse();
        expect(prepRes.status).toBe(200);
        const sessionId = prepRes.body["sessionId"] as string;
        const tokens = prepRes.body["files"] as Record<string, string>;
        const token = tokens["f1"]!;

        const payload = new Uint8Array(150_000).fill(77);
        const uploadSock = tcpServer.simulateConnection();
        const uploadHead = new TextEncoder().encode(
          `POST ${USHARE_API_PREFIX}/upload?sessionId=${encodeURIComponent(sessionId)}&fileId=f1&token=${encodeURIComponent(token)} HTTP/1.1\r\nContent-Length: ${payload.byteLength}\r\n\r\n`,
        );
        uploadSock.emit("data", Buffer.from(uploadHead));
        uploadSock.emit("data", Buffer.from(payload.subarray(0, 70_000)));
        uploadSock.emit("data", Buffer.from(payload.subarray(70_000)));
        yield* Effect.promise(() => flushMicrotasks(12));

        const uploadRes = uploadSock.parseHttpJsonResponse();
        expect(uploadRes.status).toBe(200);
        expect(uploadRes.body["bytesWritten"]).toBe(150_000);
        expect(uploadRes.body["sessionStatus"]).toBe("Finished");
        expect(mockVirtualFs.has("file:///mock-docs/ukit-exports/bad_file_.bin")).toBe(
          true,
        );
        // .part staging file deleted after commit
        expect(
          Array.from(mockVirtualFs.keys()).some((uri) => uri.endsWith(".part")),
        ).toBe(false);

        // 4. Mid-stream disconnect cleans up temp .part file and marks session Canceled
        const prepare2Sock = tcpServer.simulateConnection();
        prepare2Sock.emit(
          "data",
          `POST ${USHARE_API_PREFIX}/prepare-upload HTTP/1.1\r\nContent-Length: ${Buffer.byteLength(validPinBody)}\r\n\r\n${validPinBody}`,
        );
        yield* Effect.promise(() => flushMicrotasks());
        const prep2 = prepare2Sock.parseHttpJsonResponse();
        const session2Id = prep2.body["sessionId"] as string;
        const token2 = (prep2.body["files"] as Record<string, string>)["f1"]!;

        const dropSock = tcpServer.simulateConnection();
        dropSock.emit(
          "data",
          `POST ${USHARE_API_PREFIX}/upload?sessionId=${encodeURIComponent(session2Id)}&fileId=f1&token=${encodeURIComponent(token2)} HTTP/1.1\r\nContent-Length: 150000\r\n\r\npartial-chunk`,
        );
        yield* Effect.promise(() => flushMicrotasks());
        expect(
          Array.from(mockVirtualFs.keys()).some((uri) => uri.endsWith(".part")),
        ).toBe(true);

        dropSock.destroy();
        yield* Effect.promise(() => flushMicrotasks());

        expect(
          Array.from(mockVirtualFs.keys()).some((uri) => uri.endsWith(".part")),
        ).toBe(false);
        const sessions = yield* serverService.getSessions;
        const canceledSession = sessions.find((s) => s.sessionId === session2Id);
        expect(canceledSession?.status).toBe("Canceled");

        yield* serverService.stopServer;
      }).pipe(Effect.provide(TransferServerLive)),
    );
  });
});
