import { Data, Schema } from "effect";
import * as Device from "expo-device";
import { Platform } from "react-native";

export const USHARE_MULTICAST_GROUP = "224.0.0.167";
export const USHARE_PORT = 53317;
export const USHARE_CHUNK_SIZE_BYTES = 64 * 1024;
export const USHARE_DISK_SAFETY_MULTIPLIER = 1.1;
export const USHARE_PROTOCOL_VERSION = "1.0";
export const USHARE_API_PREFIX = "/api/ushare/v1";
export const MAX_FILENAME_UTF8_BYTES = 255;
export const USHARE_PIN_MIN_LENGTH = 4;
export const USHARE_PIN_MAX_LENGTH = 6;
export const USHARE_PIN_MAX_ATTEMPTS = 5;
export const USHARE_PIN_WINDOW_MS = 60_000;
export const USHARE_PIN_LOCKOUT_MS = 60_000;

export const DeviceOsSchema = Schema.Literals([
  "android",
  "ios",
  "macos",
  "windows",
  "linux",
  "web",
  "unknown",
]);
export type DeviceOs = typeof DeviceOsSchema.Type;

export const DeviceFormFactorSchema = Schema.Literals([
  "mobile",
  "tablet",
  "desktop",
  "unknown",
]);
export type DeviceFormFactor = typeof DeviceFormFactorSchema.Type;

export const TransferProtocolSchemeSchema = Schema.Literals(["https", "http"]);
export type TransferProtocolScheme = typeof TransferProtocolSchemeSchema.Type;

export const TransferSessionStatusSchema = Schema.Literals([
  "Request",
  "Accepted",
  "Declined",
  "Uploading",
  "Finished",
  "Canceled",
]);
export type TransferSessionStatus = typeof TransferSessionStatusSchema.Type;

/**
 * UDP multicast announcement payload broadcast to 224.0.0.167:53317.
 */
export const PeerAnnouncementSchema = Schema.Struct({
  alias: Schema.String,
  version: Schema.String,
  deviceModel: Schema.String,
  deviceType: DeviceFormFactorSchema,
  os: DeviceOsSchema,
  fingerprint: Schema.String,
  port: Schema.Number,
  protocol: TransferProtocolSchemeSchema,
  announce: Schema.Boolean,
});
export type PeerAnnouncement = typeof PeerAnnouncementSchema.Type;

/**
 * Discovered peer device stored in the active LAN peer table.
 */
export const PeerDeviceSchema = Schema.Struct({
  alias: Schema.String,
  version: Schema.String,
  deviceModel: Schema.String,
  deviceType: DeviceFormFactorSchema,
  os: DeviceOsSchema,
  fingerprint: Schema.String,
  ip: Schema.String,
  port: Schema.Number,
  protocol: TransferProtocolSchemeSchema,
  discoveryMethod: Schema.Literals(["multicast", "manual"]),
  lastSeenAt: Schema.Number,
});
export type PeerDevice = typeof PeerDeviceSchema.Type;

/**
 * Response payload for GET /api/ushare/v1/info.
 */
export const TransferInfoResponseSchema = Schema.Struct({
  alias: Schema.String,
  version: Schema.String,
  deviceModel: Schema.String,
  deviceType: DeviceFormFactorSchema,
  os: DeviceOsSchema,
  fingerprint: Schema.String,
  port: Schema.Number,
  protocol: TransferProtocolSchemeSchema,
  requiresPin: Schema.Boolean,
});
export type TransferInfoResponse = typeof TransferInfoResponseSchema.Type;

/**
 * File metadata descriptor inside a prepare-upload manifest.
 */
export const TransferFileMetadataSchema = Schema.Struct({
  id: Schema.String,
  fileName: Schema.String,
  size: Schema.Number,
  fileType: Schema.String,
  relativePath: Schema.optional(Schema.String),
  textPayload: Schema.optional(Schema.String),
  sha256: Schema.optional(Schema.String),
  preview: Schema.optional(Schema.String),
});
export type TransferFileMetadata = typeof TransferFileMetadataSchema.Type;

/**
 * Sender identity block embedded inside POST /api/ushare/v1/prepare-upload.
 */
export const SenderPeerInfoSchema = Schema.Struct({
  alias: Schema.String,
  version: Schema.String,
  deviceModel: Schema.String,
  deviceType: DeviceFormFactorSchema,
  os: DeviceOsSchema,
  fingerprint: Schema.String,
  port: Schema.Number,
  protocol: TransferProtocolSchemeSchema,
});
export type SenderPeerInfo = typeof SenderPeerInfoSchema.Type;

/**
 * Request body for POST /api/ushare/v1/prepare-upload.
 */
export const PrepareUploadRequestSchema = Schema.Struct({
  info: SenderPeerInfoSchema,
  pin: Schema.optional(Schema.String),
  files: Schema.Record(Schema.String, TransferFileMetadataSchema),
});
export type PrepareUploadRequest = typeof PrepareUploadRequestSchema.Type;

/**
 * Response body for POST /api/ushare/v1/prepare-upload.
 */
export const PrepareUploadResponseSchema = Schema.Struct({
  sessionId: Schema.String,
  accepted: Schema.Boolean,
  files: Schema.Record(Schema.String, Schema.String),
  expiresAt: Schema.optional(Schema.Number),
});
export type PrepareUploadResponse = typeof PrepareUploadResponseSchema.Type;

/**
 * Response body for POST /api/ushare/v1/upload.
 */
export const UploadResponseSchema = Schema.Struct({
  sessionId: Schema.String,
  fileId: Schema.String,
  bytesWritten: Schema.Number,
  sessionStatus: TransferSessionStatusSchema,
  savedUri: Schema.optional(Schema.String),
});
export type UploadResponse = typeof UploadResponseSchema.Type;

/**
 * Request body for POST /api/ushare/v1/cancel.
 */
export const CancelTransferRequestSchema = Schema.Struct({
  sessionId: Schema.String,
  reason: Schema.optional(Schema.String),
});
export type CancelTransferRequest = typeof CancelTransferRequestSchema.Type;

/**
 * Response body for POST /api/ushare/v1/cancel.
 */
export const CancelTransferResponseSchema = Schema.Struct({
  sessionId: Schema.String,
  status: TransferSessionStatusSchema,
  cleanedTempFiles: Schema.Number,
});
export type CancelTransferResponse = typeof CancelTransferResponseSchema.Type;

/**
 * Trusted peer persisted for Quick Save auto-accept transfers.
 */
export const FavoritePeerSchema = Schema.Struct({
  fingerprint: Schema.String,
  alias: Schema.String,
  deviceModel: Schema.String,
  os: DeviceOsSchema,
  addedAt: Schema.Number,
});
export type FavoritePeer = typeof FavoritePeerSchema.Type;

/**
 * Validates that an optional transfer PIN strictly consists of 4 to 6 ASCII digits.
 */
export function isValidTransferPin(pin: string): boolean {
  return /^\d{4,6}$/.test(pin);
}

/**
 * Raised when UDP multicast is unavailable or blocked by router AP Isolation.
 */
export class MulticastBlockedError extends Data.TaggedError(
  "MulticastBlockedError",
)<{
  readonly interfaceIp?: string | undefined;
  readonly reason: string;
  readonly message: string;
  readonly cause?: unknown;
}> {}

/**
 * Raised when target disk free space is below required totalBytes * 1.1 safety margin.
 */
export class InsufficientStorageError extends Data.TaggedError(
  "InsufficientStorageError",
)<{
  readonly requiredBytes: number;
  readonly availableBytes: number;
  readonly message: string;
}> {}

/**
 * Raised when an active transfer is declined, canceled, or dropped mid-stream.
 */
export class TransferAbortedError extends Data.TaggedError(
  "TransferAbortedError",
)<{
  readonly sessionId: string;
  readonly reason: string;
  readonly message: string;
}> {}

/**
 * Raised when the sender's PIN is missing or fails verification.
 */
export class PinInvalidError extends Data.TaggedError("PinInvalidError")<{
  readonly message: string;
  readonly remainingAttempts?: number | undefined;
}> {}

/**
 * Raised when a peer IP exceeds 5 failed PIN attempts and is temporarily locked out.
 */
export class PinRateLimitedError extends Data.TaggedError("PinRateLimitedError")<{
  readonly peerIp: string;
  readonly retryAfterSeconds: number;
  readonly lockedUntil: number;
  readonly message: string;
}> {}

/**
 * Raised when a peer's TLS certificate / identity fingerprint fails verification.
 */
export class CertificateMismatchError extends Data.TaggedError(
  "CertificateMismatchError",
)<{
  readonly peerIp: string;
  readonly expectedFingerprint: string;
  readonly actualFingerprint: string;
  readonly message: string;
}> {}

const WINDOWS_RESERVED_BASES = new Set([
  "CON",
  "PRN",
  "AUX",
  "NUL",
  "COM1",
  "COM2",
  "COM3",
  "COM4",
  "COM5",
  "COM6",
  "COM7",
  "COM8",
  "COM9",
  "LPT1",
  "LPT2",
  "LPT3",
  "LPT4",
  "LPT5",
  "LPT6",
  "LPT7",
  "LPT8",
  "LPT9",
]);

function codePointUtf8Bytes(cp: number): number {
  if (cp <= 0x7f) return 1;
  if (cp <= 0x7ff) return 2;
  if (cp <= 0xffff) return 3;
  return 4;
}

/**
 * Computes exact UTF-8 byte length for a JavaScript string without relying on Node Buffer.
 */
export function utf8ByteLength(text: string): number {
  let total = 0;
  for (const ch of text) {
    const cp = ch.codePointAt(0);
    if (cp !== undefined) {
      total += codePointUtf8Bytes(cp);
    }
  }
  return total;
}

/**
 * Truncates a string to at most `maxBytes` UTF-8 bytes without splitting multi-byte codepoints.
 */
export function truncateUtf8ToMaxBytes(text: string, maxBytes: number): string {
  if (maxBytes <= 0) return "";
  let used = 0;
  let result = "";
  for (const ch of text) {
    const cp = ch.codePointAt(0);
    const step = cp !== undefined ? codePointUtf8Bytes(cp) : 1;
    if (used + step > maxBytes) {
      break;
    }
    used += step;
    result += ch;
  }
  return result;
}

function replaceReservedChars(input: string): string {
  let out = "";
  for (const ch of input) {
    const code = ch.charCodeAt(0);
    if (
      code <= 0x1f ||
      code === 0x7f ||
      ch === "<" ||
      ch === ">" ||
      ch === ":" ||
      ch === '"' ||
      ch === "/" ||
      ch === "\\" ||
      ch === "|" ||
      ch === "?" ||
      ch === "*"
    ) {
      out += "_";
    } else {
      out += ch;
    }
  }
  return out;
}

/**
 * Sanitizes an untrusted peer filename across Windows, Android, iOS, macOS, and Linux
 * filesystem rules, stripping traversal segments, reserved characters, Windows device names,
 * trailing dots/spaces, and clamping to 255 UTF-8 bytes while preserving file extensions.
 */
export function sanitizeCrossOsFileName(
  rawName: string,
  options?: {
    readonly fallbackBase?: string | undefined;
    readonly maxBytes?: number | undefined;
  },
): string {
  const fallbackBase = options?.fallbackBase ?? "ushare_file";
  const maxBytes = Math.max(16, options?.maxBytes ?? MAX_FILENAME_UTF8_BYTES);

  // Extract final basename across both POSIX '/' and Windows '\' separators
  const trimmedRaw = rawName.trim();
  const segments = trimmedRaw.split(/[\\/]+/).filter((seg) => seg.length > 0);
  const leaf = segments[segments.length - 1] ?? "";

  let cleaned = replaceReservedChars(leaf)
    .trim()
    .replace(/[. ]+$/g, "");

  if (cleaned.length === 0 || cleaned === "." || cleaned === "..") {
    cleaned = fallbackBase;
  }

  // Separate stem and extension to guard Windows reserved device names & preserve ext under clamp
  const dotIdx = cleaned.lastIndexOf(".");
  let stem = dotIdx > 0 ? cleaned.slice(0, dotIdx) : cleaned;
  let ext = dotIdx > 0 ? cleaned.slice(dotIdx) : "";

  if (utf8ByteLength(ext) >= maxBytes - 4) {
    // Pathological long "extension": treat whole string as stem before clamping
    stem = cleaned;
    ext = "";
  }

  if (WINDOWS_RESERVED_BASES.has(stem.toUpperCase())) {
    stem = `_${stem}`;
  }

  const maxStemBytes = Math.max(1, maxBytes - utf8ByteLength(ext));
  let clampedStem = truncateUtf8ToMaxBytes(stem, maxStemBytes).replace(
    /[. ]+$/g,
    "",
  );
  if (clampedStem.length === 0) {
    clampedStem = truncateUtf8ToMaxBytes(fallbackBase, maxStemBytes) || "file";
  }

  return `${clampedStem}${ext}`;
}

export interface SanitizedRelativePath {
  readonly folders: readonly string[];
  readonly fileName: string;
  readonly normalizedPath: string;
}

/**
 * Sanitizes an untrusted nested relative path (e.g. "Photos/2026/img.jpg")
 * into safe folder segments and leaf filename while eliminating traversal segments.
 */
export function sanitizeRelativeDirectoryPath(
  rawRelativePath: string | undefined,
  fallbackFileName: string,
): SanitizedRelativePath {
  if (rawRelativePath === undefined || rawRelativePath.trim().length === 0) {
    const safeLeaf = sanitizeCrossOsFileName(fallbackFileName);
    return {
      folders: [],
      fileName: safeLeaf,
      normalizedPath: safeLeaf,
    };
  }

  const rawSegments = rawRelativePath
    .trim()
    .split(/[\\/]+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 0 && s !== "." && s !== "..");

  if (rawSegments.length === 0) {
    const safeLeaf = sanitizeCrossOsFileName(fallbackFileName);
    return {
      folders: [],
      fileName: safeLeaf,
      normalizedPath: safeLeaf,
    };
  }

  const leafRaw = rawSegments[rawSegments.length - 1] ?? fallbackFileName;
  const safeLeaf = sanitizeCrossOsFileName(leafRaw);
  const safeFolders = rawSegments
    .slice(0, -1)
    .map((folder) => sanitizeCrossOsFileName(folder, { maxBytes: 120 }))
    .filter((folder) => folder.length > 0);

  return {
    folders: safeFolders,
    fileName: safeLeaf,
    normalizedPath:
      safeFolders.length > 0 ? `${safeFolders.join("/")}/${safeLeaf}` : safeLeaf,
  };
}

const ALIAS_ADJECTIVES = [
  "Amber",
  "Brisk",
  "Cobalt",
  "Coral",
  "Crisp",
  "Emerald",
  "Frost",
  "Golden",
  "Harbor",
  "Indigo",
  "Ivory",
  "Jade",
  "Lumen",
  "Misty",
  "Nordic",
  "Silver",
] as const;

const ALIAS_ANIMALS = [
  "Badger",
  "Condor",
  "Dolphin",
  "Falcon",
  "Fox",
  "Heron",
  "Kestrel",
  "Lynx",
  "Marten",
  "Osprey",
  "Otter",
  "Owl",
  "Puffin",
  "Raven",
  "Swift",
  "Wolf",
] as const;

/**
 * Generates a readable two-word peer alias such as "Amber Falcon".
 */
export function generateRandomDeviceAlias(seed?: number): string {
  const randA =
    seed !== undefined
      ? Math.abs(Math.floor(seed)) % ALIAS_ADJECTIVES.length
      : Math.floor(Math.random() * ALIAS_ADJECTIVES.length);
  const randB =
    seed !== undefined
      ? Math.abs(Math.floor(seed / ALIAS_ADJECTIVES.length + seed * 7)) %
        ALIAS_ANIMALS.length
      : Math.floor(Math.random() * ALIAS_ANIMALS.length);
  const adj = ALIAS_ADJECTIVES[randA] ?? "Amber";
  const animal = ALIAS_ANIMALS[randB] ?? "Falcon";
  return `${adj} ${animal}`;
}

/**
 * Detects normalized operating system via expo-device with Platform fallback.
 */
export function detectDeviceOs(): DeviceOs {
  const rawName = (Device.osName ?? "").trim().toLowerCase();
  if (rawName.includes("android") || Platform.OS === "android") {
    return "android";
  }
  if (
    rawName.includes("ios") ||
    rawName.includes("ipados") ||
    Platform.OS === "ios"
  ) {
    return "ios";
  }
  if (rawName.includes("mac")) {
    return "macos";
  }
  if (rawName.includes("win")) {
    return "windows";
  }
  if (rawName.includes("linux")) {
    return "linux";
  }
  if (Platform.OS === "web") {
    return "web";
  }
  return "unknown";
}

/**
 * Maps expo-device DeviceType enum into protocol device form factor literals.
 */
export function detectDeviceFormFactor(): DeviceFormFactor {
  switch (Device.deviceType) {
    case Device.DeviceType.PHONE:
      return "mobile";
    case Device.DeviceType.TABLET:
      return "tablet";
    case Device.DeviceType.DESKTOP:
    case Device.DeviceType.TV:
      return "desktop";
    default:
      return Platform.OS === "web" ? "desktop" : "mobile";
  }
}

/**
 * Resolves a human-friendly hardware model string for LAN peer display.
 */
export function detectDeviceModel(): string {
  const model = Device.modelName?.trim();
  if (model && model.length > 0) {
    return model;
  }
  const brand = Device.brand?.trim();
  if (brand && brand.length > 0) {
    return `${brand} Device`;
  }
  return "uKit Mobile";
}

/**
 * Builds the local peer identity block advertised over discovery and /info.
 */
export function buildLocalDeviceInfo(options: {
  readonly alias?: string | undefined;
  readonly fingerprint: string;
  readonly port?: number | undefined;
  readonly protocol?: TransferProtocolScheme | undefined;
  readonly requiresPin?: boolean | undefined;
}): TransferInfoResponse {
  return {
    alias: options.alias ?? generateRandomDeviceAlias(),
    version: USHARE_PROTOCOL_VERSION,
    deviceModel: detectDeviceModel(),
    deviceType: detectDeviceFormFactor(),
    os: detectDeviceOs(),
    fingerprint: options.fingerprint,
    port: options.port ?? USHARE_PORT,
    protocol: options.protocol ?? "http",
    requiresPin: options.requiresPin ?? false,
  };
}
