import { UiSchema } from "@effect/ui";
import { Schema } from "effect";
import {
  DeviceFormFactorSchema,
  DeviceOsSchema,
  TransferProtocolSchemeSchema,
  TransferSessionStatusSchema,
} from "../../core/transfer/TransferProtocol.schema";
import { ThemeIdSchema } from "../../theme/themes";

export const SendModeSchema = Schema.Literals(["files", "folder", "text"]);
export type SendMode = typeof SendModeSchema.Type;

export const QueuedTransferItemSchema = Schema.Struct({
  id: Schema.String,
  uri: Schema.String,
  name: Schema.String,
  size: Schema.Number,
  mimeType: Schema.String,
  relativePath: Schema.optional(Schema.String),
});
export type QueuedTransferItem = typeof QueuedTransferItemSchema.Type;

export const DiscoveredPeerItemSchema = Schema.Struct({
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
  isFavorite: Schema.Boolean,
});
export type DiscoveredPeerItem = typeof DiscoveredPeerItemSchema.Type;

export const FavoritePeerItemSchema = Schema.Struct({
  fingerprint: Schema.String,
  alias: Schema.String,
  deviceModel: Schema.String,
  os: DeviceOsSchema,
  addedAt: Schema.Number,
});
export type FavoritePeerItem = typeof FavoritePeerItemSchema.Type;

export const IncomingApprovalPromptSchema = Schema.Struct({
  sessionId: Schema.String,
  senderAlias: Schema.String,
  senderDeviceModel: Schema.String,
  senderOs: DeviceOsSchema,
  senderFingerprint: Schema.String,
  senderIp: Schema.String,
  totalBytes: Schema.Number,
  availableDiskBytes: Schema.Number,
  fileCount: Schema.Number,
  fileNames: Schema.Array(Schema.String),
  hasTextPayload: Schema.Boolean,
  textPreview: Schema.NullOr(Schema.String),
});
export type IncomingApprovalPrompt = typeof IncomingApprovalPromptSchema.Type;

export const TransferProgressStateSchema = Schema.Struct({
  sessionId: Schema.String,
  status: TransferSessionStatusSchema,
  peerAlias: Schema.String,
  direction: Schema.Literals(["send", "receive"]),
  bytesTransferred: Schema.Number,
  totalBytes: Schema.Number,
  currentFileName: Schema.String,
});
export type TransferProgressState = typeof TransferProgressStateSchema.Type;

export const ReceivedTextItemSchema = Schema.Struct({
  id: Schema.String,
  senderAlias: Schema.String,
  text: Schema.String,
  copiedToClipboard: Schema.Boolean,
  receivedAt: Schema.Number,
});
export type ReceivedTextItem = typeof ReceivedTextItemSchema.Type;

export const UShareToastIconSchema = Schema.Literals([
  "Check",
  "CheckCircle2",
  "Trash2",
  "Copy",
]);

export const LanEngineStatusSchema = Schema.Literals([
  "idle",
  "starting",
  "ready",
  "dev-build-required",
  "error",
]);
export type LanEngineStatus = typeof LanEngineStatusSchema.Type;

export const UShareSessionSnapshotSchema = Schema.Struct({
  sessionId: Schema.String,
  senderAlias: Schema.String,
  senderDeviceModel: Schema.String,
  senderOs: DeviceOsSchema,
  senderFingerprint: Schema.String,
  senderIp: Schema.String,
  status: TransferSessionStatusSchema,
  totalBytes: Schema.Number,
  bytesReceived: Schema.Number,
  fileCount: Schema.Number,
  fileNames: Schema.Array(Schema.String),
  currentFileName: Schema.String,
  hasTextPayload: Schema.Boolean,
  textPreview: Schema.NullOr(Schema.String),
  autoAcceptedByFavorite: Schema.Boolean,
});
export type UShareSessionSnapshot = typeof UShareSessionSnapshotSchema.Type;

export const UShareModel = Schema.Struct({
  themeId: ThemeIdSchema,
  localAlias: Schema.String,
  localOs: DeviceOsSchema,
  localDeviceModel: Schema.String,
  localIp: Schema.NullOr(Schema.String),
  localPort: Schema.Number,
  localProtocol: TransferProtocolSchemeSchema,
  localFingerprint: Schema.String,
  availableDiskBytes: Schema.Number,
  lanStatus: LanEngineStatusSchema,
  lanStatusMessage: Schema.NullOr(Schema.String),
  serverRunning: Schema.Boolean,
  multicastBlocked: Schema.Boolean,
  quickSaveFavorites: Schema.Boolean,
  pinEnabled: Schema.Boolean,
  pinCode: Schema.String,
  autoCopyClipboard: Schema.Boolean,
  sendMode: SendModeSchema,
  sendQueue: Schema.Array(QueuedTransferItemSchema),
  textDraft: Schema.String,
  peers: Schema.Array(DiscoveredPeerItemSchema),
  selectedPeerIp: Schema.NullOr(Schema.String),
  manualIpModalOpen: Schema.Boolean,
  manualIpInput: Schema.String,
  outboundPinInput: Schema.String,
  pendingApproval: Schema.NullOr(IncomingApprovalPromptSchema),
  activeTransfer: Schema.NullOr(TransferProgressStateSchema),
  receivedTexts: Schema.Array(ReceivedTextItemSchema),
  favorites: Schema.Array(FavoritePeerItemSchema),
  toastLabel: Schema.NullOr(Schema.String),
  toastIcon: UShareToastIconSchema,
  toastRevision: Schema.Number,
  errorMessage: Schema.NullOr(Schema.String),
});
export type UShareModelType = typeof UShareModel.Type;

export const UShareMessage = UiSchema.TaggedEnum({
  ThemeChanged: { themeId: ThemeIdSchema },
  RequestedInitialize: {},
  SucceededInitialize: {
    localAlias: Schema.String,
    localOs: DeviceOsSchema,
    localDeviceModel: Schema.String,
    localIp: Schema.NullOr(Schema.String),
    localPort: Schema.Number,
    localProtocol: TransferProtocolSchemeSchema,
    localFingerprint: Schema.String,
    availableDiskBytes: Schema.Number,
    lanStatus: LanEngineStatusSchema,
    lanStatusMessage: Schema.NullOr(Schema.String),
    serverRunning: Schema.Boolean,
    multicastBlocked: Schema.Boolean,
    favorites: Schema.Array(FavoritePeerItemSchema),
    handoffMode: Schema.NullOr(SendModeSchema),
    handoffItems: Schema.Array(QueuedTransferItemSchema),
    handoffText: Schema.NullOr(Schema.String),
  },
  FailedInitialize: { reason: Schema.String },
  RuntimeStatusUpdated: {
    localIp: Schema.NullOr(Schema.String),
    localPort: Schema.Number,
    localProtocol: TransferProtocolSchemeSchema,
    localFingerprint: Schema.String,
    availableDiskBytes: Schema.Number,
    lanStatus: LanEngineStatusSchema,
    lanStatusMessage: Schema.NullOr(Schema.String),
    serverRunning: Schema.Boolean,
    multicastBlocked: Schema.Boolean,
  },

  ToggledQuickSave: { enabled: Schema.Boolean },
  ToggledPinEnabled: { enabled: Schema.Boolean },
  UpdatedPinCode: { pin: Schema.String },
  ToggledAutoCopyClipboard: { enabled: Schema.Boolean },
  AppliedServerPolicy: {},
  FailedServerPolicy: { reason: Schema.String },

  SelectedSendMode: { mode: SendModeSchema },
  ClickedPickSendFiles: {},
  ClickedPickFolderFiles: {},
  SucceededPickSendItems: {
    items: Schema.Array(QueuedTransferItemSchema),
    mode: SendModeSchema,
  },
  CanceledPickSendItems: {},
  FailedPickSendItems: { reason: Schema.String },
  RemovedQueuedItem: { id: Schema.String },
  ClearedSendQueue: {},
  UpdatedTextDraft: { text: Schema.String },

  PeersUpdated: { peers: Schema.Array(DiscoveredPeerItemSchema) },
  FavoritesUpdated: { favorites: Schema.Array(FavoritePeerItemSchema) },
  SucceededToggleFavorite: { favorites: Schema.Array(FavoritePeerItemSchema) },
  ToggledFavoritePeer: {
    fingerprint: Schema.String,
    alias: Schema.String,
    deviceModel: Schema.String,
    os: DeviceOsSchema,
    currentlyFavorite: Schema.Boolean,
  },

  SelectedPeer: { ip: Schema.String },
  OpenedManualIpModal: {},
  ClosedManualIpModal: {},
  UpdatedManualIpInput: { ip: Schema.String },
  SubmittedManualIpProbe: {},
  SucceededManualIpProbe: { peer: DiscoveredPeerItemSchema },
  FailedManualIpProbe: { reason: Schema.String },
  UpdatedOutboundPinInput: { pin: Schema.String },

  ClickedSendQueuedItems: {},
  ClickedSendTextPayload: {},
  OutboundProgressUpdated: {
    progress: Schema.NullOr(TransferProgressStateSchema),
  },
  SucceededSendTransfer: {
    sessionId: Schema.String,
    peerAlias: Schema.String,
    filesTransferred: Schema.Number,
    bytesTransferred: Schema.Number,
    isText: Schema.Boolean,
  },
  FailedTransfer: { reason: Schema.String },

  SessionsUpdated: {
    sessions: Schema.Array(UShareSessionSnapshotSchema),
  },
  ReceivedTextAutoCopied: {
    entry: ReceivedTextItemSchema,
  },
  ReceivedHandoff: {
    mode: SendModeSchema,
    items: Schema.Array(QueuedTransferItemSchema),
    text: Schema.NullOr(Schema.String),
  },

  ClickedRespondIncoming: {
    sessionId: Schema.String,
    accept: Schema.Boolean,
  },
  SucceededRespondIncoming: {
    sessionId: Schema.String,
    accepted: Schema.Boolean,
  },
  FailedRespondIncoming: { reason: Schema.String },

  ClickedCancelTransfer: { sessionId: Schema.String },
  SucceededCancelTransfer: {
    sessionId: Schema.String,
    cleanedTempFiles: Schema.Number,
  },
  FailedCancelTransfer: { reason: Schema.String },

  ClickedCopyReceivedText: { text: Schema.String },
  SucceededCopyText: {},
  DismissedError: {},
});
export type UShareMessageType = typeof UShareMessage.Type;

export const UShareEvents = UiSchema.TaggedEnum({});
export type UShareEventsType = typeof UShareEvents.Type;
