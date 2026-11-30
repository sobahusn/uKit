import { Subscription } from "@effect/ui";
import type { Native } from "@effect/ui-native";
import { SafeArea } from "@effect/ui-native/kit";
import { Stream } from "effect";
import {
  m3AnimatedSwitch,
  m3BottomDrawer,
  m3Button,
  m3Card,
  m3Chip,
  m3ProgressBar,
  m3SettingsDivider,
  m3SettingsGroup,
  m3SettingsRow,
  m3StatusToastPill,
  type UkitIconName,
  ukitIcon,
} from "../../components/ui";
import { themeChangesStream } from "../../core/SettingsLayer";
import { uSharePeerChangesStream } from "../../core/transfer/DiscoveryLayer";
import { uShareSendProgressStream } from "../../core/transfer/TransferClientLayer";
import { USHARE_DISK_SAFETY_MULTIPLIER } from "../../core/transfer/TransferProtocol.schema";
import {
  type ReceivedTextEntry,
  uShareFavoritesChangesStream,
  uShareReceivedTextStream,
  uShareSessionChangesStream,
} from "../../core/transfer/TransferServerLayer";
import { uShareHandoffStream } from "../../core/UShareHandoff";
import {
  type AppTheme,
  formatBytes,
  getTheme,
  layout,
  makeTypography,
} from "../../theme/themes";
import {
  CancelTransferCommand,
  InitializeUShareCommand,
  PickSendFilesCommand,
  PickSendFolderCommand,
  ProbeManualIpCommand,
  RespondIncomingCommand,
  SendFilesCommand,
  SendTextCommand,
  uShareRuntimeStatusStream,
} from "./UShare.commands";
import { UShareMessage, type UShareModelType } from "./UShare.schema";
import { initUShare, updateUShare, UShareDef } from "./UShare.update";

type UShareH = Native.H<typeof UShareMessage.Type>;

function osDeviceIconName(os: string, deviceType?: string): UkitIconName {
  if (deviceType === "desktop" || os === "macos" || os === "windows" || os === "linux") {
    return "Laptop";
  }
  return "Smartphone";
}

function osDisplayLabel(os: string): string {
  switch (os) {
    case "android":
      return "Android";
    case "ios":
      return "iOS";
    case "macos":
      return "macOS";
    case "windows":
      return "Windows";
    case "linux":
      return "Linux";
    default:
      return "Device";
  }
}

function shortFingerprint(fp: string): string {
  const clean = fp.trim();
  if (clean.length <= 12) return clean || "Ephemeral TLS";
  return `${clean.slice(0, 6)}:${clean.slice(-6)}`;
}

const UShareThemeSub = Subscription.make(
  "ushare/theme",
  themeChangesStream.pipe(
    Stream.map((themeId) => UShareMessage.ThemeChanged({ themeId })),
  ),
);

const USharePeersSub = Subscription.make(
  "ushare/peers",
  uSharePeerChangesStream.pipe(
    Stream.map((peers) =>
      UShareMessage.PeersUpdated({
        peers: peers.map((peer) => ({ ...peer, isFavorite: false })),
      }),
    ),
  ),
);

const UShareFavoritesSub = Subscription.make(
  "ushare/favorites",
  uShareFavoritesChangesStream.pipe(
    Stream.map((favorites) =>
      UShareMessage.FavoritesUpdated({ favorites: [...favorites] }),
    ),
  ),
);

const UShareSessionsSub = Subscription.make(
  "ushare/sessions",
  uShareSessionChangesStream.pipe(
    Stream.map((sessions) =>
      UShareMessage.SessionsUpdated({
        sessions: sessions.map((s) => {
          const filesList = Object.values(s.files);
          const firstText = filesList.find((f) => f.textContent !== undefined)?.textContent ?? null;
          const activeFile = filesList.find((f) => !f.completed) ?? filesList[0];
          return {
            sessionId: s.sessionId,
            senderAlias: s.sender.alias,
            senderDeviceModel: s.sender.deviceModel,
            senderOs: s.sender.os,
            senderFingerprint: s.sender.fingerprint,
            senderIp: s.senderIp,
            status: s.status,
            totalBytes: s.totalBytes,
            bytesReceived: s.bytesReceived,
            fileCount: filesList.length,
            fileNames: filesList.map((f) =>
              f.relativeFolders.length > 0
                ? `${f.relativeFolders.join("/")}/${f.sanitizedFileName}`
                : f.sanitizedFileName,
            ),
            currentFileName: activeFile?.sanitizedFileName ?? "Transfer",
            hasTextPayload:
              firstText !== null ||
              filesList.some((f) => f.metadata.fileType.startsWith("text/plain")),
            textPreview: firstText !== null ? firstText.slice(0, 140) : null,
            autoAcceptedByFavorite: Boolean(s.autoAcceptedByFavorite),
          };
        }),
      }),
    ),
  ),
);

const UShareReceivedTextSub = Subscription.make(
  "ushare/receivedText",
  uShareReceivedTextStream.pipe(
    Stream.map((entry: ReceivedTextEntry) =>
      UShareMessage.ReceivedTextAutoCopied({
        entry: {
          id: entry.id,
          senderAlias: entry.senderAlias,
          text: entry.text,
          copiedToClipboard: entry.copiedToClipboard,
          receivedAt: entry.receivedAt,
        },
      }),
    ),
  ),
);

const UShareSendProgressSub = Subscription.make(
  "ushare/sendProgress",
  uShareSendProgressStream.pipe(
    Stream.map((progress) =>
      UShareMessage.OutboundProgressUpdated({
        progress:
          progress === null
            ? null
            : {
                sessionId: progress.sessionId,
                status: "Uploading",
                peerAlias: progress.peerAlias,
                direction: "send",
                bytesTransferred: progress.bytesSent,
                totalBytes: progress.totalBytes,
                currentFileName: progress.currentFileName,
              },
      }),
    ),
  ),
);

const UShareHandoffSub = Subscription.make(
  "ushare/handoff",
  uShareHandoffStream.pipe(
    Stream.map((payload) =>
      UShareMessage.ReceivedHandoff({
        mode: payload.mode,
        items: payload.items.map((item) => ({ ...item })),
        text: payload.text ?? null,
      }),
    ),
  ),
);

const UShareRuntimeStatusSub = Subscription.make(
  "ushare/runtimeStatus",
  uShareRuntimeStatusStream.pipe(
    Stream.map((status) => UShareMessage.RuntimeStatusUpdated(status)),
  ),
);

function renderSendComposer(
  h: UShareH,
  model: UShareModelType,
  theme: AppTheme,
) {
  const typo = makeTypography(theme);
  const isPickingFiles = h.isRunning(PickSendFilesCommand);
  const isPickingFolder = h.isRunning(PickSendFolderCommand);
  const isSending =
    h.isRunning(SendFilesCommand) || h.isRunning(SendTextCommand);

  const selectedPeer =
    model.peers.find((p) => p.ip === model.selectedPeerIp) ?? model.peers[0] ?? null;

  return m3Card(
    h,
    { theme, tone: "surface", padding: 14 },
    h.view
      .style({ gap: 12 })
      .children(
        h.view
          .style({
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "space-between",
          })
          .children(
            h.text.style({ ...typo.sectionTitle }).children("Send Payload"),
            h.text
              .style({ ...typo.monoMeta, fontSize: 11.5 })
              .children(
                model.sendMode === "text"
                  ? "Clipboard Text"
                  : `${model.sendQueue.length} queued`,
              ),
          ),

        // Mode switcher: Files | Folder | Send Text
        h.view
          .style({ flexDirection: "row", flexWrap: "wrap", gap: 8 })
          .children(
            m3Chip(h, {
              label: "Files",
              active: model.sendMode === "files",
              theme,
              onPress: UShareMessage.SelectedSendMode({ mode: "files" }),
            }),
            m3Chip(h, {
              label: "Folder",
              active: model.sendMode === "folder",
              theme,
              onPress: UShareMessage.SelectedSendMode({ mode: "folder" }),
            }),
            m3Chip(h, {
              label: "Send Text",
              active: model.sendMode === "text",
              theme,
              onPress: UShareMessage.SelectedSendMode({ mode: "text" }),
            }),
          ),

        // Mode-specific controls
        model.sendMode === "text"
          ? h.view
              .style({ gap: 10 })
              .children(
                h.view
                  .style({
                    backgroundColor: theme.colors.bg.elevated,
                    borderWidth: layout.borderWidth,
                    borderColor: theme.colors.border.subtle,
                    borderRadius: layout.radiusMd,
                    padding: 12,
                  })
                  .children(
                    h.input
                      .value(model.textDraft)
                      .placeholder("Type or paste plain text or links to auto-copy on peer...")
                      .prop("placeholderTextColor", theme.colors.ink.muted)
                      .prop("multiline", true)
                      .prop("autoCapitalize", "none")
                      .prop("autoCorrect", false)
                      .style({
                        ...typo.bodyFileName,
                        fontSize: 14,
                        color: theme.colors.ink.primary,
                        minHeight: 84,
                        textAlignVertical: "top",
                      })
                      .on("input", ({ value }) =>
                        UShareMessage.UpdatedTextDraft({ text: value }),
                      ),
                  ),
                m3Button(h, {
                  label: isSending
                    ? "Sending text..."
                    : selectedPeer
                      ? `Send Text to ${selectedPeer.alias}`
                      : "Send Text",
                  icon: "Send",
                  variant: "filled",
                  fullWidth: true,
                  disabled:
                    isSending ||
                    selectedPeer === null ||
                    model.textDraft.trim().length === 0,
                  theme,
                  onPress: UShareMessage.ClickedSendTextPayload(),
                }),
              )
          : h.view
              .style({ gap: 10 })
              .children(
                h.view
                  .style({ flexDirection: "row", gap: 10 })
                  .children(
                    h.view.style({ flex: 1 }).children(
                      m3Button(h, {
                        label:
                          model.sendMode === "folder"
                            ? isPickingFolder
                              ? "Scanning..."
                              : "Pick Folder"
                            : isPickingFiles
                              ? "Opening..."
                              : "Pick Files",
                        icon: model.sendMode === "folder" ? "FolderPlus" : "FilePlus2",
                        variant: "tonal",
                        fullWidth: true,
                        disabled: isPickingFiles || isPickingFolder,
                        theme,
                        onPress:
                          model.sendMode === "folder"
                            ? UShareMessage.ClickedPickFolderFiles()
                            : UShareMessage.ClickedPickSendFiles(),
                      }),
                    ),
                    model.sendQueue.length > 0
                      ? m3Button(h, {
                          label: "Clear",
                          variant: "outlined",
                          theme,
                          onPress: UShareMessage.ClearedSendQueue(),
                        })
                      : null,
                  ),

                model.sendQueue.length > 0
                  ? h.view
                      .style({ gap: 6 })
                      .children(
                        ...model.sendQueue.slice(0, 6).map((item) =>
                          h.view
                            .key(item.id)
                            .style({
                              flexDirection: "row",
                              alignItems: "center",
                              justifyContent: "space-between",
                              backgroundColor: theme.colors.bg.elevated,
                              borderRadius: 10,
                              paddingHorizontal: 10,
                              paddingVertical: 8,
                              gap: 8,
                            })
                            .children(
                              h.view
                                .style({ flex: 1, gap: 2 })
                                .children(
                                  h.text
                                    .style({ ...typo.bodyFileName, fontSize: 13 })
                                    .prop("numberOfLines", 1)
                                    .prop("ellipsizeMode", "middle")
                                    .children(item.relativePath ?? item.name),
                                  h.text
                                    .style({ ...typo.monoMeta, fontSize: 11 })
                                    .children(formatBytes(item.size)),
                                ),
                              h.view
                                .prop("role", "button")
                                .prop("accessibilityLabel", `Remove ${item.name}`)
                                .on("press", UShareMessage.RemovedQueuedItem({ id: item.id }))
                                .children(
                                  ukitIcon(h, {
                                    name: "X",
                                    size: 16,
                                    color: theme.colors.ink.muted,
                                  }),
                                ),
                            ),
                        ),
                        model.sendQueue.length > 6
                          ? h.text
                              .style({ ...typo.monoMeta, fontSize: 11.5 })
                              .children(`+ ${model.sendQueue.length - 6} more files in folder tree`)
                          : null,
                      )
                  : h.text
                      .style({ ...typo.bodyMuted, color: theme.colors.ink.muted })
                      .children(
                        model.sendMode === "folder"
                          ? "Pick a folder to transfer nested subdirectories intact."
                          : "Choose files from device storage or share from any app.",
                      ),

                model.sendQueue.length > 0
                  ? h.view
                      .style({ gap: 8 })
                      .children(
                        h.view
                          .style({
                            backgroundColor: theme.colors.bg.elevated,
                            borderRadius: 10,
                            borderWidth: layout.borderWidth,
                            borderColor: theme.colors.border.subtle,
                            paddingHorizontal: 12,
                            paddingVertical: 8,
                          })
                          .children(
                            h.input
                              .value(model.outboundPinInput)
                              .placeholder("Peer PIN (optional 4–6 digits)")
                              .prop("placeholderTextColor", theme.colors.ink.muted)
                              .prop("keyboardType", "numeric")
                              .style({
                                ...typo.monoMeta,
                                fontSize: 13,
                                color: theme.colors.ink.primary,
                              })
                              .on("input", ({ value }) =>
                                UShareMessage.UpdatedOutboundPinInput({ pin: value }),
                              ),
                          ),
                        m3Button(h, {
                          label: isSending
                            ? "Streaming..."
                            : selectedPeer
                              ? `Send to ${selectedPeer.alias}`
                              : "Send Files",
                          icon: "Send",
                          variant: "filled",
                          fullWidth: true,
                          disabled: isSending || selectedPeer === null,
                          theme,
                          onPress: UShareMessage.ClickedSendQueuedItems(),
                        }),
                      )
                  : null,
              ),
      ),
  );
}

export const UShareComponent = UShareDef.make({
  init: initUShare,
  update: updateUShare,
  subscriptions: () => [
    UShareThemeSub,
    USharePeersSub,
    UShareFavoritesSub,
    UShareSessionsSub,
    UShareReceivedTextSub,
    UShareSendProgressSub,
    UShareHandoffSub,
    UShareRuntimeStatusSub,
  ],
  view: (h, model) => {
    const theme = getTheme(model.themeId);
    const typo = makeTypography(theme);
    const isInitializing = h.isRunning(InitializeUShareCommand);
    const isProbingIp = h.isRunning(ProbeManualIpCommand);
    const isResponding = h.isRunning(RespondIncomingCommand);
    const isCanceling = h.isRunning(CancelTransferCommand);

    return SafeArea(h)
      .style({ flex: 1, backgroundColor: theme.colors.bg.canvas })
      .children(
        h.view
          .style({ flex: 1, backgroundColor: theme.colors.bg.canvas })
          .children(
            // Header
            h.view
              .style({
                paddingHorizontal: layout.screenPaddingH,
                paddingVertical: 14,
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 8,
              })
              .children(
                h.view.style({ flex: 1, gap: 2 }).children(
                  h.text.style({ ...typo.screenTitle }).children("uShare"),
                  h.text
                    .style({ ...typo.bodyMuted, color: theme.colors.ink.secondary })
                    .children("Offline encrypted LAN P2P transfer"),
                ),
                h.view
                  .style({
                    width: 40,
                    height: 40,
                    borderRadius: layout.radiusPill,
                    backgroundColor: theme.colors.bg.surface,
                    borderWidth: layout.borderWidth,
                    borderColor: theme.colors.border.subtle,
                    alignItems: "center",
                    justifyContent: "center",
                  })
                  .prop("role", "button")
                  .prop("accessibilityLabel", "Refresh LAN discovery")
                  .on("press", UShareMessage.RequestedInitialize())
                  .children(
                    ukitIcon(h, {
                      name: "RefreshCw",
                      size: 17,
                      color: isInitializing
                        ? theme.colors.accent.primary
                        : theme.colors.ink.primary,
                    }),
                  ),
              ),

            // Scroll body
            h.scroll
              .style({ flex: 1 })
              .prop("contentContainerStyle", {
                paddingHorizontal: layout.screenPaddingH,
                paddingBottom: 110,
                gap: 14,
              })
              .children(
                // Native Socket Availability Banner (e.g. Expo Go)
                model.lanStatus === "dev-build-required"
                  ? m3Card(
                      h,
                      { theme, tone: "surface", padding: 14 },
                      h.view
                        .style({
                          flexDirection: "row",
                          alignItems: "flex-start",
                          gap: 10,
                        })
                        .children(
                          ukitIcon(h, {
                            name: "ShieldAlert",
                            size: 19,
                            color: theme.colors.accent.primary,
                          }),
                          h.view.style({ flex: 1, gap: 4 }).children(
                            h.text
                              .style({ ...typo.bodyFileName, fontWeight: "700" })
                              .children(
                                model.lanStatusMessage ??
                                  "Development Build Required for LAN Sockets",
                              ),
                            h.text
                              .style({
                                ...typo.bodyMuted,
                                color: theme.colors.ink.secondary,
                              })
                              .children(
                                "Expo Go does not include custom TCP/UDP sockets. Use an Expo Development Build to discover devices and stream files over Wi-Fi.",
                              ),
                          ),
                        ),
                    )
                  : null,

                // Error banner
                model.errorMessage !== null
                  ? m3Card(
                      h,
                      { theme, tone: "surface", padding: 12 },
                      h.view
                        .style({
                          flexDirection: "row",
                          alignItems: "center",
                          justifyContent: "space-between",
                          gap: 10,
                        })
                        .children(
                          h.text
                            .style({
                              ...typo.bodyMuted,
                              color: theme.colors.status.danger,
                              flex: 1,
                            })
                            .children(model.errorMessage),
                          m3Chip(h, {
                            label: "Dismiss",
                            theme,
                            onPress: UShareMessage.DismissedError(),
                          }),
                        ),
                    )
                  : null,

                // Local Device Identity Card
                m3Card(
                  h,
                  { theme, tone: "surface", padding: 14 },
                  h.view
                    .style({ gap: 10 })
                    .children(
                      h.view
                        .style({
                          flexDirection: "row",
                          alignItems: "center",
                          justifyContent: "space-between",
                          gap: 10,
                        })
                        .children(
                          h.view
                            .style({
                              flexDirection: "row",
                              alignItems: "center",
                              gap: 10,
                              flex: 1,
                            })
                            .children(
                              h.view
                                .style({
                                  width: 40,
                                  height: 40,
                                  borderRadius: 12,
                                  backgroundColor: theme.colors.accent.soft,
                                  alignItems: "center",
                                  justifyContent: "center",
                                })
                                .children(
                                  ukitIcon(h, {
                                    name: osDeviceIconName(model.localOs),
                                    size: 20,
                                    color: theme.colors.accent.primary,
                                  }),
                                ),
                              h.view.style({ flex: 1, gap: 2 }).children(
                                h.text
                                  .style({ ...typo.bodyFileName, fontWeight: "700" })
                                  .children(model.localAlias),
                                h.text
                                  .style({ ...typo.monoMeta, fontSize: 12 })
                                  .children(
                                    `${osDisplayLabel(model.localOs)} · ${model.localIp ?? "No Wi-Fi LAN"}:${model.localPort}`,
                                  ),
                              ),
                            ),
                          h.view
                            .style({
                              paddingHorizontal: 10,
                              paddingVertical: 5,
                              borderRadius: layout.radiusPill,
                              backgroundColor: model.serverRunning
                                ? theme.colors.status.successSoft
                                : theme.colors.bg.elevated,
                              flexDirection: "row",
                              alignItems: "center",
                              gap: 5,
                            })
                            .children(
                              ukitIcon(h, {
                                name: model.localProtocol === "https" ? "Lock" : "Wifi",
                                size: 12,
                                color: model.serverRunning
                                  ? theme.colors.status.success
                                  : theme.colors.ink.muted,
                              }),
                              h.text
                                .style({
                                  ...typo.monoMeta,
                                  fontSize: 11,
                                  fontWeight: "700",
                                  color: model.serverRunning
                                    ? theme.colors.status.success
                                    : theme.colors.ink.muted,
                                })
                                .children(
                                  model.serverRunning
                                    ? model.localProtocol.toUpperCase()
                                    : model.lanStatus === "starting"
                                      ? "STARTING"
                                      : model.lanStatus === "dev-build-required"
                                        ? "EXPO GO"
                                        : "OFFLINE",
                                ),
                            ),
                        ),

                      h.view
                        .style({
                          flexDirection: "row",
                          justifyContent: "space-between",
                          alignItems: "center",
                          backgroundColor: theme.colors.bg.elevated,
                          borderRadius: 10,
                          paddingHorizontal: 12,
                          paddingVertical: 8,
                        })
                        .children(
                          h.text
                            .style({ ...typo.monoMeta, fontSize: 11.5 })
                            .children(`TLS: ${shortFingerprint(model.localFingerprint)}`),
                          h.text
                            .style({ ...typo.monoMeta, fontSize: 11.5 })
                            .children(`Free: ${formatBytes(model.availableDiskBytes)}`),
                        ),
                    ),
                ),

                // Active transfer card
                model.activeTransfer !== null
                  ? m3Card(
                      h,
                      { theme, tone: "surface", padding: 14 },
                      h.view
                        .style({ gap: 10 })
                        .children(
                          h.view
                            .style({
                              flexDirection: "row",
                              alignItems: "center",
                              justifyContent: "space-between",
                            })
                            .children(
                              h.text
                                .style({ ...typo.bodyFileName, fontWeight: "700" })
                                .children(
                                  `${model.activeTransfer.direction === "send" ? "Sending to" : "Receiving from"} ${model.activeTransfer.peerAlias}`,
                                ),
                              h.text
                                .style({
                                  ...typo.monoMeta,
                                  fontSize: 11.5,
                                  color: theme.colors.accent.primary,
                                })
                                .children(model.activeTransfer.status),
                            ),
                          h.text
                            .style({ ...typo.bodyMuted, color: theme.colors.ink.secondary })
                            .prop("numberOfLines", 1)
                            .children(
                              `${model.activeTransfer.currentFileName} · ${formatBytes(model.activeTransfer.bytesTransferred)} / ${formatBytes(model.activeTransfer.totalBytes)}`,
                            ),
                          m3ProgressBar(h, {
                            progress:
                              model.activeTransfer.totalBytes > 0
                                ? Math.round(
                                    (model.activeTransfer.bytesTransferred /
                                      model.activeTransfer.totalBytes) *
                                      100,
                                  )
                                : 10,
                            theme,
                          }),
                          m3Button(h, {
                            label: isCanceling ? "Canceling..." : "Cancel Transfer",
                            icon: "X",
                            variant: "outlined",
                            disabled: isCanceling,
                            theme,
                            onPress: UShareMessage.ClickedCancelTransfer({
                              sessionId: model.activeTransfer.sessionId,
                            }),
                          }),
                        ),
                    )
                  : null,

                // Nearby Radar Peers
                m3Card(
                  h,
                  { theme, tone: "surface", padding: 14 },
                  h.view
                    .style({ gap: 10 })
                    .children(
                      h.view
                        .style({
                          flexDirection: "row",
                          alignItems: "center",
                          justifyContent: "space-between",
                        })
                        .children(
                          h.view
                            .style({
                              flexDirection: "row",
                              alignItems: "center",
                              gap: 8,
                            })
                            .children(
                              ukitIcon(h, {
                                name: "Radio",
                                size: 17,
                                color: theme.colors.accent.primary,
                              }),
                              h.text
                                .style({ ...typo.sectionTitle })
                                .children(`Nearby Devices (${model.peers.length})`),
                            ),
                          m3Chip(h, {
                            label: "Manual IP",
                            theme,
                            onPress: UShareMessage.OpenedManualIpModal(),
                          }),
                        ),

                      model.multicastBlocked
                        ? h.view
                            .style({
                              backgroundColor: theme.colors.bg.elevated,
                              borderRadius: 10,
                              padding: 10,
                              gap: 4,
                            })
                            .children(
                              h.text
                                .style({ ...typo.bodyMuted, color: theme.colors.ink.secondary })
                                .children(
                                  "Multicast radar is restricted on this Wi-Fi. Tap Manual IP to connect directly over LAN.",
                                ),
                            )
                        : null,

                      model.peers.length === 0
                        ? h.text
                            .style({ ...typo.bodyMuted, color: theme.colors.ink.muted })
                            .children(
                              "Scanning local Wi-Fi subnet (224.0.0.167:53317)...",
                            )
                        : h.view
                            .style({ gap: 8 })
                            .children(
                              ...model.peers.map((peer) => {
                                const selected = peer.ip === model.selectedPeerIp;
                                return h.view
                                  .key(`${peer.ip}:${peer.port}`)
                                  .style({
                                    flexDirection: "row",
                                    alignItems: "center",
                                    justifyContent: "space-between",
                                    padding: 10,
                                    borderRadius: 12,
                                    backgroundColor: selected
                                      ? theme.colors.accent.soft
                                      : theme.colors.bg.elevated,
                                    borderWidth: layout.borderWidth,
                                    borderColor: selected
                                      ? theme.colors.border.focus
                                      : theme.colors.border.subtle,
                                    gap: 10,
                                  })
                                  .prop("role", "button")
                                  .prop("accessibilityLabel", `Select peer ${peer.alias}`)
                                  .on("press", UShareMessage.SelectedPeer({ ip: peer.ip }))
                                  .children(
                                    ukitIcon(h, {
                                      name: osDeviceIconName(peer.os, peer.deviceType),
                                      size: 20,
                                      color: selected
                                        ? theme.colors.accent.primary
                                        : theme.colors.ink.secondary,
                                    }),
                                    h.view.style({ flex: 1, gap: 2 }).children(
                                      h.text
                                        .style({
                                          ...typo.bodyFileName,
                                          fontWeight: selected ? "700" : "600",
                                        })
                                        .children(peer.alias),
                                      h.text
                                        .style({ ...typo.monoMeta, fontSize: 11.5 })
                                        .children(
                                          `${peer.ip} · ${osDisplayLabel(peer.os)} · ${peer.discoveryMethod === "manual" ? "Manual" : "Radar"}`,
                                        ),
                                    ),
                                    h.view
                                      .prop("role", "button")
                                      .prop("accessibilityLabel", `Toggle favorite ${peer.alias}`)
                                      .on(
                                        "press",
                                        UShareMessage.ToggledFavoritePeer({
                                          fingerprint: peer.fingerprint,
                                          alias: peer.alias,
                                          deviceModel: peer.deviceModel,
                                          os: peer.os,
                                          currentlyFavorite: peer.isFavorite,
                                        }),
                                      )
                                      .children(
                                        ukitIcon(h, {
                                          name: "Star",
                                          size: 18,
                                          color: peer.isFavorite
                                            ? theme.colors.accent.primary
                                            : theme.colors.ink.muted,
                                        }),
                                      ),
                                  );
                              }),
                            ),
                    ),
                ),

                // Send File / Folder / Text Composer
                renderSendComposer(h, model, theme),

                // Received Text & Clipboard Snippets
                model.receivedTexts.length > 0
                  ? m3Card(
                      h,
                      { theme, tone: "surface", padding: 14 },
                      h.view
                        .style({ gap: 10 })
                        .children(
                          h.text
                            .style({ ...typo.sectionTitle })
                            .children("Received Clipboard Texts"),
                          ...model.receivedTexts.map((entry) =>
                            h.view
                              .key(entry.id)
                              .style({
                                backgroundColor: theme.colors.bg.elevated,
                                borderRadius: 10,
                                padding: 10,
                                gap: 6,
                              })
                              .children(
                                h.view
                                  .style({
                                    flexDirection: "row",
                                    alignItems: "center",
                                    justifyContent: "space-between",
                                  })
                                  .children(
                                    h.text
                                      .style({ ...typo.monoMeta, fontSize: 11.5 })
                                      .children(`From ${entry.senderAlias}`),
                                    m3Chip(h, {
                                      label: "Copy",
                                      theme,
                                      onPress: UShareMessage.ClickedCopyReceivedText({
                                        text: entry.text,
                                      }),
                                    }),
                                  ),
                                h.text
                                  .style({ ...typo.bodyFileName, fontSize: 13.5 })
                                  .prop("numberOfLines", 4)
                                  .children(entry.text),
                              ),
                          ),
                        ),
                    )
                  : null,

                // Receiver Security & Quick Save Controls
                m3SettingsGroup(
                  h,
                  { title: "Receiver Controls", theme },
                  m3SettingsRow(h, {
                    icon: "Star",
                    title: "Quick Save Favorites",
                    subtitle: "Auto-accept transfers from trusted peers",
                    theme,
                    rightContent: m3AnimatedSwitch(h, {
                      checked: model.quickSaveFavorites,
                      theme,
                      accessibilityLabel: "Toggle Quick Save Favorites",
                      onToggle: ({ checked }) =>
                        UShareMessage.ToggledQuickSave({ enabled: checked }),
                    }),
                  }),
                  m3SettingsDivider(h, theme),
                  m3SettingsRow(h, {
                    icon: "Lock",
                    title: "Require Transfer PIN",
                    subtitle: "4–6 digit handshake code (5 attempts / 60s lock)",
                    theme,
                    rightContent: m3AnimatedSwitch(h, {
                      checked: model.pinEnabled,
                      theme,
                      accessibilityLabel: "Toggle Transfer PIN",
                      onToggle: ({ checked }) =>
                        UShareMessage.ToggledPinEnabled({ enabled: checked }),
                    }),
                  }),
                  m3SettingsDivider(h, theme),
                  m3SettingsRow(h, {
                    icon: "Copy",
                    title: "Auto-Copy Received Text",
                    subtitle: "Automatically place incoming links in clipboard",
                    theme,
                    rightContent: m3AnimatedSwitch(h, {
                      checked: model.autoCopyClipboard,
                      theme,
                      accessibilityLabel: "Toggle Auto-Copy Clipboard",
                      onToggle: ({ checked }) =>
                        UShareMessage.ToggledAutoCopyClipboard({ enabled: checked }),
                    }),
                  }),
                ),

                model.pinEnabled
                  ? m3Card(
                      h,
                      { theme, tone: "surface", padding: 12 },
                      h.view
                        .style({
                          flexDirection: "row",
                          alignItems: "center",
                          justifyContent: "space-between",
                          gap: 12,
                        })
                        .children(
                          h.text
                            .style({ ...typo.bodyFileName, fontSize: 13.5 })
                            .children("Session PIN Code"),
                          h.view
                            .style({
                              minWidth: 120,
                              backgroundColor: theme.colors.bg.elevated,
                              borderRadius: 10,
                              borderWidth: layout.borderWidth,
                              borderColor: theme.colors.border.subtle,
                              paddingHorizontal: 12,
                              paddingVertical: 6,
                            })
                            .children(
                              h.input
                                .value(model.pinCode)
                                .placeholder("4–6 digits")
                                .prop("placeholderTextColor", theme.colors.ink.muted)
                                .prop("keyboardType", "numeric")
                                .style({
                                  ...typo.monoMeta,
                                  fontSize: 15,
                                  fontWeight: "700",
                                  color: theme.colors.ink.primary,
                                  textAlign: "center",
                                })
                                .on("input", ({ value }) =>
                                  UShareMessage.UpdatedPinCode({ pin: value }),
                                ),
                            ),
                        ),
                    )
                  : null,
              ),

            // Manual IP Entry Modal Drawer
            model.manualIpModalOpen
              ? m3BottomDrawer(
                  h,
                  {
                    fullscreen: false,
                    theme,
                    onDismiss: UShareMessage.ClosedManualIpModal(),
                  },
                  h.view
                    .style({ padding: 18, gap: 14 })
                    .children(
                      h.text
                        .style({ ...typo.screenTitle, fontSize: 19 })
                        .children("Connect by LAN IP"),
                      h.text
                        .style({ ...typo.bodyMuted, color: theme.colors.ink.secondary })
                        .children(
                          "Enter the peer device's Wi-Fi IPv4 address shown on their uShare screen.",
                        ),
                      h.view
                        .style({
                          backgroundColor: theme.colors.bg.elevated,
                          borderRadius: layout.radiusMd,
                          borderWidth: layout.borderWidth,
                          borderColor: theme.colors.border.subtle,
                          paddingHorizontal: 14,
                          paddingVertical: 10,
                        })
                        .children(
                          h.input
                            .value(model.manualIpInput)
                            .placeholder("e.g. 192.168.1.77")
                            .prop("placeholderTextColor", theme.colors.ink.muted)
                            .prop("keyboardType", "url")
                            .prop("autoCapitalize", "none")
                            .style({
                              ...typo.monoMeta,
                              fontSize: 15,
                              color: theme.colors.ink.primary,
                            })
                            .on("input", ({ value }) =>
                              UShareMessage.UpdatedManualIpInput({ ip: value }),
                            ),
                        ),
                      h.view
                        .style({ flexDirection: "row", gap: 10 })
                        .children(
                          h.view.style({ flex: 1 }).children(
                            m3Button(h, {
                              label: "Cancel",
                              variant: "outlined",
                              fullWidth: true,
                              theme,
                              onPress: UShareMessage.ClosedManualIpModal(),
                            }),
                          ),
                          h.view.style({ flex: 1 }).children(
                            m3Button(h, {
                              label: isProbingIp ? "Connecting..." : "Connect",
                              variant: "filled",
                              fullWidth: true,
                              disabled: isProbingIp,
                              theme,
                              onPress: UShareMessage.SubmittedManualIpProbe(),
                            }),
                          ),
                        ),
                    ),
                )
              : null,

            // Incoming Transfer Approval Bottom Drawer
            model.pendingApproval !== null
              ? m3BottomDrawer(
                  h,
                  {
                    fullscreen: false,
                    theme,
                    onDismiss: UShareMessage.ClickedRespondIncoming({
                      sessionId: model.pendingApproval.sessionId,
                      accept: false,
                    }),
                  },
                  h.view
                    .style({ padding: 18, gap: 14 })
                    .children(
                      h.view
                        .style({
                          flexDirection: "row",
                          alignItems: "center",
                          gap: 10,
                        })
                        .children(
                          ukitIcon(h, {
                            name: osDeviceIconName(model.pendingApproval.senderOs),
                            size: 22,
                            color: theme.colors.accent.primary,
                          }),
                          h.view.style({ flex: 1 }).children(
                            h.text
                              .style({ ...typo.screenTitle, fontSize: 18 })
                              .children(`Incoming from ${model.pendingApproval.senderAlias}`),
                            h.text
                              .style({ ...typo.monoMeta, fontSize: 12 })
                              .children(
                                `${osDisplayLabel(model.pendingApproval.senderOs)} · ${model.pendingApproval.senderIp}`,
                              ),
                          ),
                        ),

                      h.view
                        .style({
                          backgroundColor: theme.colors.bg.elevated,
                          borderRadius: 12,
                          padding: 12,
                          gap: 6,
                        })
                        .children(
                          h.text
                            .style({ ...typo.monoMeta, fontSize: 12 })
                            .children(
                              `Payload: ${model.pendingApproval.fileCount} item${model.pendingApproval.fileCount === 1 ? "" : "s"} · ${formatBytes(model.pendingApproval.totalBytes)}`,
                            ),
                          h.text
                            .style({
                              ...typo.monoMeta,
                              fontSize: 12,
                              color:
                                model.pendingApproval.availableDiskBytes >=
                                Math.ceil(
                                  model.pendingApproval.totalBytes *
                                    USHARE_DISK_SAFETY_MULTIPLIER,
                                )
                                  ? theme.colors.status.success
                                  : theme.colors.status.danger,
                            })
                            .children(
                              `Available storage: ${formatBytes(model.pendingApproval.availableDiskBytes)} (1.1x safe)`,
                            ),
                          model.pendingApproval.textPreview !== null
                            ? h.text
                                .style({ ...typo.bodyMuted, color: theme.colors.ink.primary })
                                .prop("numberOfLines", 3)
                                .children(`"${model.pendingApproval.textPreview}"`)
                            : h.text
                                .style({ ...typo.bodyMuted, color: theme.colors.ink.secondary })
                                .prop("numberOfLines", 3)
                                .children(model.pendingApproval.fileNames.slice(0, 4).join(", ")),
                        ),

                      h.view
                        .style({ flexDirection: "row", gap: 10 })
                        .children(
                          h.view.style({ flex: 1 }).children(
                            m3Button(h, {
                              label: "Decline",
                              variant: "outlined",
                              fullWidth: true,
                              disabled: isResponding,
                              theme,
                              onPress: UShareMessage.ClickedRespondIncoming({
                                sessionId: model.pendingApproval.sessionId,
                                accept: false,
                              }),
                            }),
                          ),
                          h.view.style({ flex: 1 }).children(
                            m3Button(h, {
                              label: isResponding ? "Starting..." : "Accept",
                              icon: "Check",
                              variant: "filled",
                              fullWidth: true,
                              disabled: isResponding,
                              theme,
                              onPress: UShareMessage.ClickedRespondIncoming({
                                sessionId: model.pendingApproval.sessionId,
                                accept: true,
                              }),
                            }),
                          ),
                        ),
                    ),
                )
              : null,

            // Floating Status Toast Pill
            m3StatusToastPill(h, {
              revision: model.toastRevision,
              label: model.toastLabel,
              placement: "top-overlay",
              icon: model.toastIcon,
              theme,
            }),
          ),
      );
  },
});
