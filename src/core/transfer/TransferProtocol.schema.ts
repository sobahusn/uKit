import { Data, Schema } from "effect";
import * as Device from "expo-device";
import { Platform } from "react-native";
import {
  MAX_FILENAME_UTF8_BYTES,
  sanitizeCrossOsFileName,
  sanitizeRelativeDirectoryPath,
  type SanitizedRelativePath,
  truncateUtf8ToMaxBytes,
  utf8ByteLength,
} from "../../utils/pathSanitizer";

export const USHARE_MULTICAST_GROUP = "224.0.0.167";
export const USHARE_PORT = 53317;
export const USHARE_CHUNK_SIZE_BYTES = 64 * 1024;
export const USHARE_DISK_SAFETY_MULTIPLIER = 1.1;
export const USHARE_PROTOCOL_VERSION = "1.0";
export const USHARE_API_PREFIX = "/api/ushare/v1";
export {
  MAX_FILENAME_UTF8_BYTES,
  sanitizeCrossOsFileName,
  sanitizeRelativeDirectoryPath,
  type SanitizedRelativePath,
  truncateUtf8ToMaxBytes,
  utf8ByteLength,
};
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
