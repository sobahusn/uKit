import { Native } from "@effect/ui-native";
import { Schema } from "effect";
import { getCurrentThemeId } from "../../core/SettingsLayer";
import {
  detectDeviceModel,
  detectDeviceOs,
  generateRandomDeviceAlias,
  isValidTransferPin,
  USHARE_PORT,
} from "../../core/transfer/TransferProtocol.schema";
import { formatBytes } from "../../utils/formatters";
import {
  ApplyServerPolicyCommand,
  CancelTransferCommand,
  CopyTextToClipboardCommand,
  InitializeUShareCommand,
  PickSendFilesCommand,
  PickSendFolderCommand,
  ProbeManualIpCommand,
  RespondIncomingCommand,
  SendFilesCommand,
  SendTextCommand,
  ToggleFavoritePeerCommand,
} from "./UShare.commands";
import {
  type DiscoveredPeerItem,
  type IncomingApprovalPrompt,
  type TransferProgressState,
  UShareMessage,
  UShareModel,
  type UShareModelType,
  type UShareSessionSnapshot,
} from "./UShare.schema";

function makeInitialUShareModel(): UShareModelType {
  return {
    themeId: getCurrentThemeId(),
    localAlias: generateRandomDeviceAlias(),
    localOs: detectDeviceOs(),
    localDeviceModel: detectDeviceModel(),
    localIp: null,
    localPort: USHARE_PORT,
    localProtocol: "https",
    localFingerprint: "",
    availableDiskBytes: 0,
    lanStatus: "starting",
    lanStatusMessage: null,
    serverRunning: false,
    multicastBlocked: false,
    quickSaveFavorites: true,
    pinEnabled: false,
    pinCode: "4821",
    autoCopyClipboard: true,
    sendMode: "files",
    sendQueue: [],
    textDraft: "",
    peers: [],
    selectedPeerIp: null,
    manualIpModalOpen: false,
    manualIpInput: "",
    outboundPinInput: "",
    pendingApproval: null,
    activeTransfer: null,
    receivedTexts: [],
    favorites: [],
    toastLabel: null,
    toastIcon: "Check",
    toastRevision: 0,
    errorMessage: null,
  };
}

function resolveSelectedPeer(model: UShareModelType): DiscoveredPeerItem | null {
  if (model.selectedPeerIp !== null) {
    const found = model.peers.find((p) => p.ip === model.selectedPeerIp);
    if (found !== undefined) return found;
  }
  return model.peers[0] ?? null;
}

function buildPendingApproval(
  sessions: readonly UShareSessionSnapshot[],
  availableDiskBytes: number,
): IncomingApprovalPrompt | null {
  const req = sessions.find((s) => s.status === "Request");
  if (req === undefined) return null;
  return {
    sessionId: req.sessionId,
    senderAlias: req.senderAlias,
    senderDeviceModel: req.senderDeviceModel,
    senderOs: req.senderOs,
    senderFingerprint: req.senderFingerprint,
    senderIp: req.senderIp,
    totalBytes: req.totalBytes,
    availableDiskBytes,
    fileCount: req.fileCount,
    fileNames: [...req.fileNames],
    hasTextPayload: req.hasTextPayload,
    textPreview: req.textPreview,
  };
}

function buildActiveReceiveTransfer(
  sessions: readonly UShareSessionSnapshot[],
  currentActive: TransferProgressState | null,
): {
  readonly active: TransferProgressState | null;
  readonly completedSession: UShareSessionSnapshot | null;
  readonly canceledSession: UShareSessionSnapshot | null;
} {
  if (currentActive?.direction === "send") {
    return {
      active: currentActive,
      completedSession: null,
      canceledSession: null,
    };
  }

  const running = sessions.find(
    (s) => s.status === "Accepted" || s.status === "Uploading",
  );
  if (running !== undefined) {
    return {
      active: {
        sessionId: running.sessionId,
        status: running.status,
        peerAlias: running.senderAlias,
        direction: "receive",
        bytesTransferred: running.bytesReceived,
        totalBytes: running.totalBytes,
        currentFileName: running.currentFileName,
      },
      completedSession: null,
      canceledSession: null,
    };
  }

  if (currentActive?.direction === "receive") {
    const finished = sessions.find(
      (s) => s.sessionId === currentActive.sessionId && s.status === "Finished",
    );
    if (finished !== undefined) {
      return {
        active: null,
        completedSession: finished,
        canceledSession: null,
      };
    }
    const canceled = sessions.find(
      (s) => s.sessionId === currentActive.sessionId && s.status === "Canceled",
    );
    if (canceled !== undefined) {
      return {
        active: null,
        completedSession: null,
        canceledSession: canceled,
      };
    }
  }

  return {
    active: null,
    completedSession: null,
    canceledSession: null,
  };
}

function bumpToast(
  model: UShareModelType,
  label: string,
  icon: "Check" | "CheckCircle2" | "Trash2" | "Copy" = "Check",
) {
  return {
    toastLabel: label,
    toastIcon: icon,
    toastRevision: model.toastRevision + 1,
  };
}

export const UShareDef = Native.component({
  name: "UShare",
  props: Schema.Struct({}),
  model: UShareModel,
  message: UShareMessage,
});

export const initUShare = UShareDef.init(($) => {
  const initial = makeInitialUShareModel();
  return $.set(initial).run(
    InitializeUShareCommand.make({
      pinEnabled: initial.pinEnabled,
      pinCode: initial.pinCode,
      quickSaveFavorites: initial.quickSaveFavorites,
      autoCopyClipboard: initial.autoCopyClipboard,
    }),
  );
});

export const updateUShare = UShareDef.update(($, message) =>
  UShareMessage.match(message, {
    ThemeChanged: ({ themeId }) => $.evolve({ themeId }),

    RequestedInitialize: () => {
      if ($.model.lanStatus === "starting") {
        return $.model;
      }
      return $.evolve({ lanStatus: "starting", lanStatusMessage: null, errorMessage: null }).run(
        InitializeUShareCommand.make({
          pinEnabled: $.model.pinEnabled,
          pinCode: $.model.pinCode,
          quickSaveFavorites: $.model.quickSaveFavorites,
          autoCopyClipboard: $.model.autoCopyClipboard,
        }),
      );
    },

    SucceededInitialize: (payload) =>
      $.evolve({
        localAlias: payload.localAlias,
        localOs: payload.localOs,
        localDeviceModel: payload.localDeviceModel,
        localIp: payload.localIp,
        localPort: payload.localPort,
        localProtocol: payload.localProtocol,
        localFingerprint: payload.localFingerprint,
        availableDiskBytes: payload.availableDiskBytes,
        lanStatus: payload.lanStatus,
        lanStatusMessage: payload.lanStatusMessage,
        serverRunning: payload.serverRunning,
        multicastBlocked: payload.multicastBlocked,
        favorites: [...payload.favorites],
        errorMessage: null,
        ...(payload.handoffMode !== null
          ? {
              sendMode: payload.handoffMode,
              sendQueue: [...payload.handoffItems],
              ...(payload.handoffText !== null
                ? { textDraft: payload.handoffText }
                : {}),
              ...bumpToast($.model, "Loaded items into uShare", "Check"),
            }
          : {}),
      }),

    FailedInitialize: ({ reason }) =>
      $.evolve({
        lanStatus: "error",
        lanStatusMessage: reason,
        errorMessage: reason,
      }),

    RuntimeStatusUpdated: (payload) =>
      $.evolve({
        localIp: payload.localIp,
        localPort: payload.localPort,
        localProtocol: payload.localProtocol,
        localFingerprint: payload.localFingerprint,
        availableDiskBytes: payload.availableDiskBytes,
        lanStatus: payload.lanStatus,
        lanStatusMessage: payload.lanStatusMessage,
        serverRunning: payload.serverRunning,
        multicastBlocked: payload.multicastBlocked,
      }),

    ToggledQuickSave: ({ enabled }) => {
      const next = $.evolve({
        quickSaveFavorites: enabled,
        ...bumpToast($.model, enabled ? "Quick Save enabled" : "Quick Save disabled"),
      });
      return $.model.lanStatus === "ready"
        ? next.run(
            ApplyServerPolicyCommand.make({
              localAlias: $.model.localAlias,
              localFingerprint: $.model.localFingerprint,
              localPort: $.model.localPort,
              pinEnabled: $.model.pinEnabled,
              pinCode: $.model.pinCode,
              quickSaveFavorites: enabled,
              autoCopyClipboard: $.model.autoCopyClipboard,
            }),
          )
        : next;
    },

    ToggledPinEnabled: ({ enabled }) => {
      const next = $.evolve({
        pinEnabled: enabled,
        errorMessage: null,
        ...bumpToast(
          $.model,
          enabled ? `PIN lock enabled (${$.model.pinCode})` : "PIN lock disabled",
        ),
      });
      return $.model.lanStatus === "ready"
        ? next.run(
            ApplyServerPolicyCommand.make({
              localAlias: $.model.localAlias,
              localFingerprint: $.model.localFingerprint,
              localPort: $.model.localPort,
              pinEnabled: enabled,
              pinCode: $.model.pinCode,
              quickSaveFavorites: $.model.quickSaveFavorites,
              autoCopyClipboard: $.model.autoCopyClipboard,
            }),
          )
        : next;
    },

    UpdatedPinCode: ({ pin }) => {
      const digitsOnly = pin.replace(/[^0-9]/g, "").slice(0, 6);
      const next = $.evolve({ pinCode: digitsOnly, errorMessage: null });
      if (
        $.model.lanStatus === "ready" &&
        $.model.pinEnabled &&
        isValidTransferPin(digitsOnly)
      ) {
        return next.run(
          ApplyServerPolicyCommand.make({
            localAlias: $.model.localAlias,
            localFingerprint: $.model.localFingerprint,
            localPort: $.model.localPort,
            pinEnabled: true,
            pinCode: digitsOnly,
            quickSaveFavorites: $.model.quickSaveFavorites,
            autoCopyClipboard: $.model.autoCopyClipboard,
          }),
        );
      }
      return next;
    },

    ToggledAutoCopyClipboard: ({ enabled }) => {
      const next = $.evolve({
        autoCopyClipboard: enabled,
        ...bumpToast(
          $.model,
          enabled ? "Auto-copy clipboard on" : "Auto-copy clipboard off",
          "Copy",
        ),
      });
      return $.model.lanStatus === "ready"
        ? next.run(
            ApplyServerPolicyCommand.make({
              localAlias: $.model.localAlias,
              localFingerprint: $.model.localFingerprint,
              localPort: $.model.localPort,
              pinEnabled: $.model.pinEnabled,
              pinCode: $.model.pinCode,
              quickSaveFavorites: $.model.quickSaveFavorites,
              autoCopyClipboard: enabled,
            }),
          )
        : next;
    },

    AppliedServerPolicy: () => $.model,
    FailedServerPolicy: ({ reason }) => $.evolve({ errorMessage: reason }),

    SelectedSendMode: ({ mode }) =>
      $.evolve({ sendMode: mode, errorMessage: null }),

    ClickedPickSendFiles: () =>
      $.evolve({ errorMessage: null }).run(PickSendFilesCommand.make()),

    ClickedPickFolderFiles: () =>
      $.evolve({ errorMessage: null }).run(PickSendFolderCommand.make()),

    SucceededPickSendItems: ({ items, mode }) =>
      $.evolve({
        sendMode: mode,
        sendQueue: [...items],
        errorMessage: null,
        ...bumpToast(
          $.model,
          `${items.length} item${items.length === 1 ? "" : "s"} queued`,
        ),
      }),

    CanceledPickSendItems: () => $.model,
    FailedPickSendItems: ({ reason }) => $.evolve({ errorMessage: reason }),

    RemovedQueuedItem: ({ id }) =>
      $.evolve({
        sendQueue: $.model.sendQueue.filter((item) => item.id !== id),
      }),

    ClearedSendQueue: () => $.evolve({ sendQueue: [] }),

    UpdatedTextDraft: ({ text }) => $.evolve({ textDraft: text }),

    PeersUpdated: ({ peers }) => {
      const favoriteKeys = new Set(
        $.model.favorites.map((f) => f.fingerprint.toUpperCase()),
      );
      const enriched = peers.map((peer) => ({
        ...peer,
        isFavorite:
          peer.isFavorite || favoriteKeys.has(peer.fingerprint.toUpperCase()),
      }));
      const selectedStillExists =
        $.model.selectedPeerIp !== null &&
        enriched.some((p) => p.ip === $.model.selectedPeerIp);
      return $.evolve({
        peers: enriched,
        selectedPeerIp: selectedStillExists
          ? $.model.selectedPeerIp
          : (enriched[0]?.ip ?? null),
      });
    },

    FavoritesUpdated: ({ favorites }) => {
      const favKeys = new Set(favorites.map((f) => f.fingerprint.toUpperCase()));
      return $.evolve({
        favorites: [...favorites],
        peers: $.model.peers.map((peer) => ({
          ...peer,
          isFavorite: favKeys.has(peer.fingerprint.toUpperCase()),
        })),
      });
    },

    SucceededToggleFavorite: ({ favorites }) => {
      const favKeys = new Set(favorites.map((f) => f.fingerprint.toUpperCase()));
      return $.evolve({
        favorites: [...favorites],
        peers: $.model.peers.map((peer) => ({
          ...peer,
          isFavorite: favKeys.has(peer.fingerprint.toUpperCase()),
        })),
        ...bumpToast($.model, "Trusted peers updated", "Check"),
      });
    },

    ToggledFavoritePeer: ({
      fingerprint,
      alias,
      deviceModel,
      os,
      currentlyFavorite,
    }) =>
      $.evolve({ errorMessage: null }).run(
        ToggleFavoritePeerCommand.make({
          fingerprint,
          alias,
          deviceModel,
          os,
          currentlyFavorite,
        }),
      ),

    SelectedPeer: ({ ip }) =>
      $.evolve({ selectedPeerIp: ip, errorMessage: null }),

    OpenedManualIpModal: () =>
      $.evolve({ manualIpModalOpen: true, errorMessage: null }),

    ClosedManualIpModal: () => $.evolve({ manualIpModalOpen: false }),

    UpdatedManualIpInput: ({ ip }) => $.evolve({ manualIpInput: ip }),

    SubmittedManualIpProbe: () => {
      const targetIp = $.model.manualIpInput.trim();
      if (targetIp.length === 0) {
        return $.evolve({ errorMessage: "Enter a peer IPv4 address first." });
      }
      return $.evolve({ errorMessage: null }).run(
        ProbeManualIpCommand.make({ ip: targetIp }),
      );
    },

    SucceededManualIpProbe: ({ peer }) => {
      const withoutDup = $.model.peers.filter((p) => p.ip !== peer.ip);
      return $.evolve({
        peers: [peer, ...withoutDup],
        selectedPeerIp: peer.ip,
        manualIpModalOpen: false,
        manualIpInput: "",
        multicastBlocked: false,
        errorMessage: null,
        ...bumpToast($.model, `Connected to ${peer.alias}`, "CheckCircle2"),
      });
    },

    FailedManualIpProbe: ({ reason }) => $.evolve({ errorMessage: reason }),

    UpdatedOutboundPinInput: ({ pin }) =>
      $.evolve({ outboundPinInput: pin.replace(/[^0-9]/g, "").slice(0, 6) }),

    ClickedSendQueuedItems: () => {
      const peer = resolveSelectedPeer($.model);
      if (peer === null) {
        return $.evolve({
          errorMessage: "Select a nearby peer or add one manually by IP first.",
        });
      }
      if ($.model.sendQueue.length === 0) {
        return $.evolve({ errorMessage: "Pick files or a folder before sending." });
      }
      const totalBytes = $.model.sendQueue.reduce((acc, item) => acc + item.size, 0);
      return $.evolve({
        errorMessage: null,
        activeTransfer: {
          sessionId: "pending-send",
          status: "Request",
          peerAlias: peer.alias,
          direction: "send",
          bytesTransferred: 0,
          totalBytes,
          currentFileName: $.model.sendQueue[0]?.name ?? "Transfer",
        },
      }).run(
        SendFilesCommand.make({
          peer,
          senderAlias: $.model.localAlias,
          senderOs: $.model.localOs,
          senderDeviceModel: $.model.localDeviceModel,
          senderFingerprint: $.model.localFingerprint || "local-fp",
          senderPort: $.model.localPort,
          senderProtocol: $.model.localProtocol,
          items: [...$.model.sendQueue],
          ...( $.model.outboundPinInput.length > 0
            ? { pin: $.model.outboundPinInput }
            : {} ),
        }),
      );
    },

    ClickedSendTextPayload: () => {
      const peer = resolveSelectedPeer($.model);
      if (peer === null) {
        return $.evolve({
          errorMessage: "Select a nearby peer or add one manually by IP first.",
        });
      }
      const text = $.model.textDraft.trim();
      if (text.length === 0) {
        return $.evolve({ errorMessage: "Enter text or a link to share." });
      }
      return $.evolve({
        errorMessage: null,
        activeTransfer: {
          sessionId: "pending-text",
          status: "Request",
          peerAlias: peer.alias,
          direction: "send",
          bytesTransferred: 0,
          totalBytes: text.length,
          currentFileName: "ushare-clipboard.txt",
        },
      }).run(
        SendTextCommand.make({
          peer,
          senderAlias: $.model.localAlias,
          senderOs: $.model.localOs,
          senderDeviceModel: $.model.localDeviceModel,
          senderFingerprint: $.model.localFingerprint || "local-fp",
          senderPort: $.model.localPort,
          senderProtocol: $.model.localProtocol,
          text,
          ...( $.model.outboundPinInput.length > 0
            ? { pin: $.model.outboundPinInput }
            : {} ),
        }),
      );
    },

    OutboundProgressUpdated: ({ progress }) => {
      if (progress === null) {
        return $.model;
      }
      return $.evolve({ activeTransfer: progress });
    },

    SucceededSendTransfer: ({
      peerAlias,
      filesTransferred,
      bytesTransferred,
      isText,
    }) =>
      $.evolve({
        activeTransfer: null,
        sendQueue: isText ? $.model.sendQueue : [],
        textDraft: isText ? "" : $.model.textDraft,
        outboundPinInput: "",
        errorMessage: null,
        ...bumpToast(
          $.model,
          isText
            ? `Text sent to ${peerAlias}`
            : `Sent ${filesTransferred} file${filesTransferred === 1 ? "" : "s"} (${formatBytes(bytesTransferred)})`,
          "CheckCircle2",
        ),
      }),

    FailedTransfer: ({ reason }) =>
      $.evolve({
        activeTransfer: null,
        errorMessage: reason,
      }),

    SessionsUpdated: ({ sessions }) => {
      const nextPending = buildPendingApproval(
        sessions,
        $.model.availableDiskBytes,
      );
      const { active, completedSession, canceledSession } =
        buildActiveReceiveTransfer(sessions, $.model.activeTransfer);

      if (completedSession !== null) {
        return $.evolve({
          pendingApproval: nextPending,
          activeTransfer: null,
          ...bumpToast(
            $.model,
            `Received from ${completedSession.senderAlias}`,
            "CheckCircle2",
          ),
        });
      }

      if (canceledSession !== null) {
        return $.evolve({
          pendingApproval: nextPending,
          activeTransfer: null,
          ...bumpToast($.model, "Transfer canceled & cleaned", "Trash2"),
        });
      }

      return $.evolve({
        pendingApproval: nextPending,
        activeTransfer: active,
      });
    },

    ReceivedTextAutoCopied: ({ entry }) =>
      $.evolve({
        receivedTexts: [entry, ...$.model.receivedTexts].slice(0, 20),
        ...bumpToast(
          $.model,
          entry.copiedToClipboard
            ? `Copied text from ${entry.senderAlias}`
            : `Received text from ${entry.senderAlias}`,
          "Copy",
        ),
      }),

    ReceivedHandoff: ({ mode, items, text }) =>
      $.evolve({
        sendMode: mode,
        sendQueue: [...items],
        ...(text !== null ? { textDraft: text } : {}),
        errorMessage: null,
        ...bumpToast(
          $.model,
          mode === "text"
            ? "Ready to share text via uShare"
            : `Ready to send ${items.length} file${items.length === 1 ? "" : "s"}`,
          "Check",
        ),
      }),

    ClickedRespondIncoming: ({ sessionId, accept }) => {
      const prompt = $.model.pendingApproval;
      return $.evolve({ errorMessage: null }).run(
        RespondIncomingCommand.make({
          sessionId,
          accept,
          peerAlias: prompt?.senderAlias ?? "Peer",
          totalBytes: prompt?.totalBytes ?? 0,
        }),
      );
    },

    SucceededRespondIncoming: ({ sessionId, accepted }) => {
      const prompt = $.model.pendingApproval;
      if (!accepted) {
        return $.evolve({
          pendingApproval: null,
          activeTransfer: null,
          ...bumpToast($.model, "Transfer declined", "Trash2"),
        });
      }
      return $.evolve({
        pendingApproval: null,
        activeTransfer: {
          sessionId,
          status: "Accepted",
          peerAlias: prompt?.senderAlias ?? "Peer",
          direction: "receive",
          bytesTransferred: 0,
          totalBytes: prompt?.totalBytes ?? 0,
          currentFileName: prompt?.fileNames[0] ?? "Incoming transfer",
        },
      });
    },

    FailedRespondIncoming: ({ reason }) =>
      $.evolve({
        pendingApproval: null,
        errorMessage: reason,
      }),

    ClickedCancelTransfer: ({ sessionId }) => {
      const direction = $.model.activeTransfer?.direction ?? "receive";
      return $.evolve({ errorMessage: null }).run(
        CancelTransferCommand.make({ sessionId, direction }),
      );
    },

    SucceededCancelTransfer: ({ cleanedTempFiles }) =>
      $.evolve({
        activeTransfer: null,
        pendingApproval: null,
        ...bumpToast(
          $.model,
          cleanedTempFiles > 0
            ? `Canceled (${cleanedTempFiles} temp removed)`
            : "Transfer canceled",
          "Trash2",
        ),
      }),

    FailedCancelTransfer: ({ reason }) =>
      $.evolve({
        activeTransfer: null,
        errorMessage: reason,
      }),

    ClickedCopyReceivedText: ({ text }) =>
      $.evolve({ errorMessage: null }).run(
        CopyTextToClipboardCommand.make({ text }),
      ),

    SucceededCopyText: () =>
      $.evolve(bumpToast($.model, "Copied to clipboard", "Copy")),

    DismissedError: () => $.evolve({ errorMessage: null }),
  }),
);
