import { Context, Effect, Layer } from "effect";
import * as Crypto from "expo-crypto";
import { Directory, File, FileMode, Paths } from "expo-file-system";
import type forge from "node-forge";
import type TLSSocket from "react-native-tcp-socket/lib/types/TLSSocket";
import {
  getLoadedNodeForgeSync,
  loadNodeForgeModule,
  loadTcpSocketModule,
} from "./NativeTransferBridge";
import { CertificateMismatchError } from "./TransferProtocol.schema";

const DEFAULT_TLS_CONNECT_TIMEOUT_MS = 5_000;
const EPHEMERAL_CERT_VALIDITY_MS = 24 * 60 * 60 * 1000;
const CLOCK_SKEW_LEEWAY_MS = 5 * 60 * 1000;
const TLS_STAGING_DIR = "ushare-tls";

const utf8Encoder = new TextEncoder();
const utf8Decoder = new TextDecoder();

/**
 * Normalizes a SHA-256 fingerprint string into uppercase 64-character hex without colons.
 */
export function normalizeSha256Fingerprint(raw: string): string {
  return raw
    .trim()
    .replace(/^sha-?256[:/=\s]*/i, "")
    .replace(/[^A-Fa-f0-9]/g, "")
    .toUpperCase();
}

/**
 * Formats a normalized 64-hex SHA-256 fingerprint into colon-separated octets.
 */
export function formatFingerprintColonHex(fingerprint: string): string {
  const normalized = normalizeSha256Fingerprint(fingerprint);
  if (normalized.length === 0) {
    return "";
  }
  const pairs: string[] = [];
  for (let i = 0; i < normalized.length; i += 2) {
    pairs.push(normalized.slice(i, i + 2));
  }
  return pairs.join(":");
}

/**
 * Computes normalized SHA-256 hex digest from a binary DER byte string.
 */
export function computeDerCertificateFingerprint(derBytes: string): string {
  const forgeLib = getLoadedNodeForgeSync();
  if (forgeLib === null) {
    throw new Error("Crypto module has not finished initializing yet.");
  }
  const md = forgeLib.md.sha256.create();
  md.update(derBytes, "raw");
  return md.digest().toHex().toUpperCase();
}

/**
 * Parses an X.509 PEM certificate and computes its normalized SHA-256 fingerprint.
 */
export function computePemCertificateFingerprint(certPem: string): string {
  const forgeLib = getLoadedNodeForgeSync();
  if (forgeLib === null) {
    throw new Error("Crypto module has not finished initializing yet.");
  }
  const cert = forgeLib.pki.certificateFromPem(certPem);
  const derBytes = forgeLib.asn1
    .toDer(forgeLib.pki.certificateToAsn1(cert))
    .getBytes();
  return computeDerCertificateFingerprint(derBytes);
}

function uint8ToForgeBinaryString(bytes: Uint8Array): string {
  let out = "";
  for (let i = 0; i < bytes.byteLength; i += 1) {
    out += String.fromCharCode(bytes[i]!);
  }
  return out;
}

function forgeBinaryStringToUint8(binary: string): Uint8Array {
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i) & 0xff;
  }
  return bytes;
}

function seedForgePrngSync(forgeLib: typeof forge): void {
  try {
    const entropy = Crypto.getRandomBytes(32);
    const prng = forgeLib.random as unknown as {
      seedFileSync?: (needed: number) => string;
      collect?: (bytes: string) => void;
    };
    prng.seedFileSync = (needed: number) =>
      uint8ToForgeBinaryString(
        Crypto.getRandomBytes(Math.min(1024, Math.max(1, needed))),
      );
    prng.collect?.(uint8ToForgeBinaryString(entropy));
  } catch {
    // Fallback if runtime provides native WebCrypto getRandomValues directly.
  }
}

function generatePositiveSerialHex(): string {
  try {
    const bytes = Crypto.getRandomBytes(16);
    bytes[0] = (bytes[0]! & 0x7f) | 0x01;
    let hex = "";
    for (let i = 0; i < bytes.byteLength; i += 1) {
      hex += bytes[i]!.toString(16).padStart(2, "0");
    }
    return hex;
  } catch {
    return `${Date.now().toString(16).padStart(12, "0")}01`;
  }
}

export interface EphemeralTlsIdentity {
  readonly sessionId: string;
  readonly commonName: string;
  readonly fingerprint: string;
  readonly formattedFingerprint: string;
  readonly certPem: string;
  readonly privateKeyPem: string;
  readonly p12Bytes: Uint8Array;
  readonly keystoreUri: string;
  readonly createdAt: number;
  readonly expiresAt: number;
  readonly dispose: () => void;
}

export interface GenerateTlsIdentityOptions {
  readonly commonName?: string;
  readonly localIp?: string;
  readonly keyBits?: number;
  readonly sessionId?: string;
}

function persistPkcs12Keystore(sessionId: string, p12Bytes: Uint8Array): string {
  const safeId = sessionId.replace(/[^A-Za-z0-9._-]/g, "_").slice(0, 64) || "tls";
  const tlsDir = new Directory(Paths.cache, TLS_STAGING_DIR);
  if (!tlsDir.exists) {
    tlsDir.create({ intermediates: true, idempotent: true });
  }
  const keystoreFile = new File(tlsDir, `${safeId}.p12`);
  keystoreFile.create({ intermediates: true, overwrite: true });
  const handle = keystoreFile.open(FileMode.Truncate);
  try {
    handle.writeBytes(p12Bytes);
  } finally {
    try {
      handle.close();
    } catch {
      // Ignore close cleanup errors.
    }
  }
  return keystoreFile.uri;
}

/**
 * Generates an ephemeral RSA X.509 self-signed certificate and PKCS#12 keystore
 * for the current uShare server session, computing its SHA-256 fingerprint pin.
 */
export async function generateEphemeralTlsIdentity(
  options?: GenerateTlsIdentityOptions,
): Promise<EphemeralTlsIdentity> {
  // Yield a frame before lazy crypto load + key generation so UI mounts uninterrupted.
  await new Promise<void>((resolve) => setTimeout(resolve, 0));
  const forgeLib = await loadNodeForgeModule();
  seedForgePrngSync(forgeLib);

  const keyBits = options?.keyBits ?? 2048;
  const commonName = options?.commonName?.trim() || "uKit uShare Peer";
  const nowMs = Date.now();
  const sessionId =
    options?.sessionId ??
    `tls-${nowMs.toString(36)}-${Math.floor(Math.random() * 1_000_000).toString(36)}`;

  const keys = await new Promise<forge.pki.rsa.KeyPair>((resolve, reject) => {
    forgeLib.pki.rsa.generateKeyPair({ bits: keyBits }, (err, pair) => {
      if (err) {
        reject(err);
        return;
      }
      resolve(pair);
    });
  });

  const cert = forgeLib.pki.createCertificate();
  cert.publicKey = keys.publicKey;
  cert.serialNumber = generatePositiveSerialHex();
  cert.validity.notBefore = new Date(nowMs - CLOCK_SKEW_LEEWAY_MS);
  cert.validity.notAfter = new Date(nowMs + EPHEMERAL_CERT_VALIDITY_MS);

  const attrs: forge.pki.CertificateField[] = [
    { name: "commonName", value: commonName },
    { name: "organizationName", value: "uKit Mobile uShare" },
    { name: "organizationalUnitName", value: sessionId },
  ];
  cert.setSubject(attrs);
  cert.setIssuer(attrs);

  const altNames: { type: number; value?: string; ip?: string }[] = [
    { type: 2, value: "ushare.local" },
  ];
  if (
    options?.localIp !== undefined &&
    /^\d{1,3}(\.\d{1,3}){3}$/.test(options.localIp.trim())
  ) {
    altNames.push({ type: 7, ip: options.localIp.trim() });
  }

  cert.setExtensions([
    { name: "basicConstraints", cA: true },
    {
      name: "keyUsage",
      keyCertSign: true,
      digitalSignature: true,
      keyEncipherment: true,
    },
    {
      name: "extKeyUsage",
      serverAuth: true,
      clientAuth: true,
    },
    {
      name: "subjectAltName",
      altNames,
    },
  ]);

  cert.sign(keys.privateKey, forgeLib.md.sha256.create());

  const derBytes = forgeLib.asn1
    .toDer(forgeLib.pki.certificateToAsn1(cert))
    .getBytes();
  const fingerprint = computeDerCertificateFingerprint(derBytes);
  const formattedFingerprint = formatFingerprintColonHex(fingerprint);
  const certPem = forgeLib.pki.certificateToPem(cert);
  const privateKeyPem = forgeLib.pki.privateKeyToPem(keys.privateKey);

  const p12Asn1 = forgeLib.pkcs12.toPkcs12Asn1(keys.privateKey, [cert], "", {
    algorithm: "3des",
    generateLocalKeyId: true,
    friendlyName: "ushare-ephemeral",
  });
  const p12Der = forgeLib.asn1.toDer(p12Asn1).getBytes();
  const p12Bytes = forgeBinaryStringToUint8(p12Der);
  const keystoreUri = persistPkcs12Keystore(sessionId, p12Bytes);

  const dispose = () => {
    try {
      const tlsDir = new Directory(Paths.cache, TLS_STAGING_DIR);
      const safeId = sessionId.replace(/[^A-Za-z0-9._-]/g, "_").slice(0, 64) || "tls";
      const file = new File(tlsDir, `${safeId}.p12`);
      if (file.exists) {
        file.delete();
      }
    } catch {
      // Ignore cleanup failures for ephemeral keystores.
    }
  };

  return {
    sessionId,
    commonName,
    fingerprint,
    formattedFingerprint,
    certPem,
    privateKeyPem,
    p12Bytes,
    keystoreUri,
    createdAt: nowMs,
    expiresAt: nowMs + EPHEMERAL_CERT_VALIDITY_MS,
    dispose,
  };
}

/**
 * Extracts normalized SHA-256 certificate fingerprint from native peer certificate info
 * returned by react-native-tcp-socket `getPeerCertificate()`.
 */
export function extractSocketPeerFingerprint(peerCertInfo: unknown): string | null {
  if (peerCertInfo === null || typeof peerCertInfo !== "object") {
    return null;
  }
  const record = peerCertInfo as Record<string, unknown>;

  const direct256 =
    record["fingerprint256"] ?? record["sha256"] ?? record["sha256Fingerprint"];
  if (typeof direct256 === "string") {
    const normalized = normalizeSha256Fingerprint(direct256);
    if (normalized.length === 64) {
      return normalized;
    }
  }

  const pem = record["pem"];
  if (typeof pem === "string" && pem.includes("BEGIN CERTIFICATE")) {
    try {
      return computePemCertificateFingerprint(pem);
    } catch {
      return null;
    }
  }

  const raw = record["raw"];
  if (raw instanceof Uint8Array && raw.byteLength > 0) {
    return computeDerCertificateFingerprint(uint8ToForgeBinaryString(raw));
  }
  if (typeof raw === "string" && raw.length > 0) {
    try {
      const forgeLib = getLoadedNodeForgeSync();
      if (forgeLib === null) return null;
      const der = forgeLib.util.decode64(raw);
      return computeDerCertificateFingerprint(der);
    } catch {
      return null;
    }
  }

  return null;
}

/**
 * Verifies that a connected peer's TLS certificate matches the expected SHA-256 pin.
 * Fails strictly with CertificateMismatchError on missing, malformed, or mismatched certificates.
 */
export function verifyPeerCertificateFingerprint(input: {
  readonly peerIp: string;
  readonly expectedFingerprint: string;
  readonly peerCertInfo: unknown;
}): Effect.Effect<string, CertificateMismatchError> {
  const expectedNormalized = normalizeSha256Fingerprint(input.expectedFingerprint);
  const actualNormalized = extractSocketPeerFingerprint(input.peerCertInfo);

  if (expectedNormalized.length !== 64) {
    return Effect.fail(
      new CertificateMismatchError({
        peerIp: input.peerIp,
        expectedFingerprint: input.expectedFingerprint,
        actualFingerprint: actualNormalized ?? "",
        message: `Expected SHA-256 pin for ${input.peerIp} is missing or malformed.`,
      }),
    );
  }

  if (actualNormalized === null || actualNormalized !== expectedNormalized) {
    return Effect.fail(
      new CertificateMismatchError({
        peerIp: input.peerIp,
        expectedFingerprint: expectedNormalized,
        actualFingerprint: actualNormalized ?? "UNAVAILABLE",
        message: `TLS certificate fingerprint pin mismatch for peer ${input.peerIp}.`,
      }),
    );
  }

  return Effect.succeed(actualNormalized);
}

export interface ConnectPinnedTlsOptions {
  readonly host: string;
  readonly port: number;
  readonly expectedFingerprint: string;
  readonly caCertPem?: string;
  readonly timeoutMs?: number;
}

/**
 * Opens a TLS socket connection and pins the peer certificate SHA-256 fingerprint
 * during handshake before any application payload is written.
 */
export function connectPinnedTlsSocket(
  options: ConnectPinnedTlsOptions,
): Effect.Effect<TLSSocket, CertificateMismatchError> {
  return Effect.tryPromise({
    try: async () => {
      const tcpSocket = await loadTcpSocketModule();
      if (tcpSocket === null || typeof tcpSocket.connectTLS !== "function") {
        throw new CertificateMismatchError({
          peerIp: options.host,
          expectedFingerprint: normalizeSha256Fingerprint(
            options.expectedFingerprint,
          ),
          actualFingerprint: "UNAVAILABLE",
          message: "Development Build Required for LAN Sockets",
        });
      }

      return new Promise<TLSSocket>((resolve, reject) => {
        let settled = false;
        const timeoutMs = options.timeoutMs ?? DEFAULT_TLS_CONNECT_TIMEOUT_MS;

        const timer = setTimeout(() => {
          if (settled) return;
          settled = true;
          try {
            socket.destroy();
          } catch {
            // Ignore close failure on timeout.
          }
          reject(
            new CertificateMismatchError({
              peerIp: options.host,
              expectedFingerprint: normalizeSha256Fingerprint(
                options.expectedFingerprint,
              ),
              actualFingerprint: "TIMEOUT",
              message: `TLS handshake timed out with peer ${options.host}:${options.port}.`,
            }),
          );
        }, timeoutMs);

        const cleanupTimer = () => {
          clearTimeout(timer);
        };

        const tlsOptions = {
          host: options.host,
          port: options.port,
          tls: true,
          tlsCheckValidity: options.caCertPem !== undefined,
          ...(options.caCertPem !== undefined ? { ca: options.caCertPem } : {}),
        };

        const socket = tcpSocket.connectTLS(tlsOptions, async () => {
          if (settled) return;
          try {
            const peerCert = await Promise.resolve(socket.getPeerCertificate());
            const verifiedExit = Effect.runSyncExit(
              verifyPeerCertificateFingerprint({
                peerIp: options.host,
                expectedFingerprint: options.expectedFingerprint,
                peerCertInfo: peerCert,
              }),
            );
            if (verifiedExit._tag === "Failure") {
              cleanupTimer();
              settled = true;
              try {
                socket.destroy();
              } catch {
                // Ignore close failure on pin mismatch.
              }
              reject(
                new CertificateMismatchError({
                  peerIp: options.host,
                  expectedFingerprint: normalizeSha256Fingerprint(
                    options.expectedFingerprint,
                  ),
                  actualFingerprint:
                    extractSocketPeerFingerprint(peerCert) ?? "UNAVAILABLE",
                  message: `TLS certificate fingerprint pin mismatch for peer ${options.host}.`,
                }),
              );
              return;
            }
            cleanupTimer();
            settled = true;
            resolve(socket);
          } catch (err) {
            cleanupTimer();
            settled = true;
            try {
              socket.destroy();
            } catch {
              // Ignore close failure on inspection error.
            }
            reject(
              new CertificateMismatchError({
                peerIp: options.host,
                expectedFingerprint: normalizeSha256Fingerprint(
                  options.expectedFingerprint,
                ),
                actualFingerprint: "INSPECTION_FAILED",
                message: `Failed to verify TLS peer certificate for ${options.host}: ${String(err)}`,
              }),
            );
          }
        });

        socket.on("error", (err: Error) => {
          if (settled) return;
          cleanupTimer();
          settled = true;
          try {
            socket.destroy();
          } catch {
            // Ignore close failure.
          }
          reject(
            new CertificateMismatchError({
              peerIp: options.host,
              expectedFingerprint: normalizeSha256Fingerprint(
                options.expectedFingerprint,
              ),
              actualFingerprint: "TLS_ERROR",
              message: `TLS handshake failed with ${options.host}: ${err.message}`,
            }),
          );
        });
      });
    },
    catch: (error) =>
      error instanceof CertificateMismatchError
        ? error
        : new CertificateMismatchError({
            peerIp: options.host,
            expectedFingerprint: normalizeSha256Fingerprint(
              options.expectedFingerprint,
            ),
            actualFingerprint: "UNKNOWN",
            message: `Pinned TLS connection failed: ${String(error)}`,
          }),
  });
}

/**
 * Sends a single HTTP/1.1 JSON GET/POST request over an already-verified pinned TLSSocket.
 */
export async function exchangeJsonOverPinnedTlsSocket(
  socket: TLSSocket,
  request: {
    readonly method: "GET" | "POST";
    readonly path: string;
    readonly hostHeader: string;
    readonly body?: unknown;
  },
): Promise<{ readonly status: number; readonly body: unknown }> {
  const payloadText =
    request.body !== undefined ? JSON.stringify(request.body) : "";
  const payloadBytes = utf8Encoder.encode(payloadText);

  const headers = [
    `${request.method} ${request.path} HTTP/1.1`,
    `Host: ${request.hostHeader}`,
    "Accept: application/json",
    ...(request.body !== undefined
      ? [
          "Content-Type: application/json; charset=utf-8",
          `Content-Length: ${payloadBytes.byteLength}`,
        ]
      : []),
    "Connection: close",
    "",
    "",
  ].join("\r\n");

  return new Promise((resolve, reject) => {
    const chunks: Uint8Array[] = [];
    let settled = false;

    socket.on("data", (chunk: Buffer | string) => {
      chunks.push(
        typeof chunk === "string"
          ? utf8Encoder.encode(chunk)
          : new Uint8Array(chunk),
      );
    });

    socket.on("error", (err: Error) => {
      if (settled) return;
      settled = true;
      reject(err);
    });

    socket.on("close", () => {
      if (settled) return;
      settled = true;
      const total = chunks.reduce((acc, c) => acc + c.byteLength, 0);
      const merged = new Uint8Array(total);
      let offset = 0;
      for (const part of chunks) {
        merged.set(part, offset);
        offset += part.byteLength;
      }
      const raw = utf8Decoder.decode(merged);
      const sep = raw.indexOf("\r\n\r\n");
      if (sep < 0) {
        reject(new Error("Malformed HTTP response from pinned TLS peer."));
        return;
      }
      const head = raw.slice(0, sep);
      const bodyRaw = raw.slice(sep + 4);
      const statusMatch = /^HTTP\/1\.\d\s+(\d+)/i.exec(head);
      const status = statusMatch ? Number(statusMatch[1]) : 0;
      try {
        resolve({ status, body: JSON.parse(bodyRaw) as unknown });
      } catch (parseErr) {
        reject(parseErr);
      }
    });

    socket.write(headers);
    if (payloadBytes.byteLength > 0) {
      socket.write(payloadBytes);
    }
  });
}

export interface TlsSecurityServiceShape {
  readonly createSessionIdentity: (
    options?: GenerateTlsIdentityOptions,
  ) => Effect.Effect<EphemeralTlsIdentity, CertificateMismatchError>;
  readonly getActiveIdentity: Effect.Effect<EphemeralTlsIdentity | null, never>;
  readonly disposeActiveIdentity: Effect.Effect<void, never>;
  readonly verifyPeerCertificate: (input: {
    readonly peerIp: string;
    readonly expectedFingerprint: string;
    readonly peerCertInfo: unknown;
  }) => Effect.Effect<string, CertificateMismatchError>;
  readonly connectPinnedTls: (
    options: ConnectPinnedTlsOptions,
  ) => Effect.Effect<TLSSocket, CertificateMismatchError>;
}

export class TlsSecurityService extends Context.Service<
  TlsSecurityService,
  TlsSecurityServiceShape
>()("@ukit/core/transfer/TlsSecurityService") {}

export const TlsSecurityLive: Layer.Layer<TlsSecurityService> = Layer.effect(
  TlsSecurityService,
  Effect.sync(() => {
    let activeIdentity: EphemeralTlsIdentity | null = null;

    const disposeActiveSync = () => {
      if (activeIdentity !== null) {
        activeIdentity.dispose();
        activeIdentity = null;
      }
    };

    const createSessionIdentity = (
      options?: GenerateTlsIdentityOptions,
    ): Effect.Effect<EphemeralTlsIdentity, CertificateMismatchError> =>
      Effect.tryPromise({
        try: async () => {
          disposeActiveSync();
          const created = await generateEphemeralTlsIdentity(options);
          activeIdentity = created;
          return created;
        },
        catch: (error) =>
          new CertificateMismatchError({
            peerIp: options?.localIp ?? "127.0.0.1",
            expectedFingerprint: "",
            actualFingerprint: "KEYGEN_FAILED",
            message: `Failed to generate ephemeral TLS session certificate: ${String(error)}`,
          }),
      });

    return {
      createSessionIdentity,
      getActiveIdentity: Effect.sync(() => activeIdentity),
      disposeActiveIdentity: Effect.sync(disposeActiveSync),
      verifyPeerCertificate: verifyPeerCertificateFingerprint,
      connectPinnedTls: connectPinnedTlsSocket,
    };
  }),
);
