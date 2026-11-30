import { Story } from "@effect/ui/testing";
import { Effect } from "effect";
import { describe, expect, it, vi } from "vitest";

vi.mock("react-native", () => ({
  Platform: {
    OS: "android",
    select: (map: Record<string, unknown>) => map.android ?? map.default,
  },
  AppState: {
    currentState: "active",
    addEventListener: vi.fn(() => ({ remove: () => {} })),
  },
  NativeModules: {},
}));

vi.mock("expo-crypto", () => ({
  getRandomBytes: (count: number) => new Uint8Array(count),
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
  getNetworkStateAsync: vi.fn(),
  getIpAddressAsync: vi.fn(),
}));

vi.mock("expo-clipboard", () => ({
  setStringAsync: vi.fn(async () => true),
  getStringAsync: vi.fn(async () => ""),
}));

vi.mock("expo-task-manager", () => ({
  defineTask: vi.fn(),
  isTaskDefined: vi.fn(() => true),
  isTaskRegisteredAsync: vi.fn(async () => false),
}));

vi.mock("expo-background-fetch", () => ({
  BackgroundFetchResult: { NoData: 1, NewData: 2, Failed: 3 },
  registerTaskAsync: vi.fn(async () => undefined),
  unregisterTaskAsync: vi.fn(async () => undefined),
}));

vi.mock("expo-file-system", () => ({
  Directory: class {},
  File: class {},
  FileMode: {
    ReadOnly: "readOnly",
    WriteOnly: "writeOnly",
    Append: "append",
    Truncate: "truncate",
  },
  Paths: { cache: "file:///cache", document: "file:///docs", availableDiskSpace: 10_000_000_000 },
}));

vi.mock("expo-file-system/legacy", () => ({
  readAsStringAsync: vi.fn(),
  writeAsStringAsync: vi.fn(),
  copyAsync: vi.fn(),
  getInfoAsync: vi.fn(async () => ({ exists: false })),
  getFreeDiskStorageAsync: vi.fn(async () => 10_000_000_000),
}));

vi.mock("expo-document-picker", () => ({ getDocumentAsync: vi.fn() }));
vi.mock("expo-image-picker", () => ({
  requestMediaLibraryPermissionsAsync: vi.fn(),
  launchImageLibraryAsync: vi.fn(),
  requestCameraPermissionsAsync: vi.fn(),
  launchCameraAsync: vi.fn(),
}));
vi.mock("expo-image-manipulator", () => ({
  FlipType: { Horizontal: "horizontal", Vertical: "vertical" },
  SaveFormat: { JPEG: "jpeg", PNG: "png", WEBP: "webp" },
  ImageManipulator: { manipulate: vi.fn() },
}));
vi.mock("expo-print", () => ({ printToFileAsync: vi.fn() }));
vi.mock("expo-sharing", () => ({ isAvailableAsync: vi.fn(), shareAsync: vi.fn() }));
vi.mock("expo-web-browser", () => ({ maybeCompleteAuthSession: vi.fn() }));
vi.mock("expo-secure-store", () => ({
  isAvailableAsync: vi.fn(async () => false),
  getItemAsync: vi.fn(async () => null),
  setItemAsync: vi.fn(async () => undefined),
  deleteItemAsync: vi.fn(async () => undefined),
}));
vi.mock("expo-auth-session", () => ({
  ResponseType: { Code: "code" },
  makeRedirectUri: vi.fn(() => "ukit://auth/callback"),
  AuthRequest: class {
    codeVerifier = "v";
    promptAsync = vi.fn();
  },
  exchangeCodeAsync: vi.fn(),
  fetchUserInfoAsync: vi.fn(),
}));
vi.mock("expo-haptics", () => ({
  ImpactFeedbackStyle: { Light: "light" },
  NotificationFeedbackType: { Success: "success" },
  impactAsync: vi.fn(async () => undefined),
  selectionAsync: vi.fn(async () => undefined),
  notificationAsync: vi.fn(async () => undefined),
}));
vi.mock("react-native-pdf-thumbnail", () => ({
  default: { generateAllPages: vi.fn() },
}));
vi.mock("react-native-udp", () => ({ default: { createSocket: vi.fn() } }));
vi.mock("react-native-tcp-socket", () => ({
  default: {
    createServer: vi.fn(),
    createTLSServer: vi.fn(),
    connectTLS: vi.fn(),
    createConnection: vi.fn(),
  },
}));

import {
  ApplyServerPolicyCommand,
  CancelTransferCommand,
  CopyTextToClipboardCommand,
  InitializeUShareCommand,
  PickSendFolderCommand,
  ProbeManualIpCommand,
  RespondIncomingCommand,
  SendTextCommand,
} from "../src/features/ushare/UShare.commands";
import { UShareMessage } from "../src/features/ushare/UShare.schema";
import { UShareComponent } from "../src/features/ushare/UShare.view";
import { parseExternalShareUrl } from "../src/core/UShareHandoff";
import { sanitizeRelativeDirectoryPath } from "../src/core/transfer/TransferProtocol.schema";
import {
  InspectPdfPagesCommand,
  ProcessFilesCommand,
  SendOutputsViaUShareCommand,
} from "../src/features/workspace/Workspace.commands";
import {
  WorkspaceEvents,
  WorkspaceMessage,
} from "../src/features/workspace/Workspace.schema";
import { WorkspaceComponent } from "../src/features/workspace/Workspace.view";

const INIT_SUCCESS = UShareMessage.SucceededInitialize({
  localAlias: "Amber Falcon",
  localOs: "android",
  localDeviceModel: "Pixel 9",
  localIp: "192.168.1.42",
  localPort: 53317,
  localProtocol: "https",
  localFingerprint: "AA".repeat(32),
  availableDiskBytes: 8_000_000_000,
  lanStatus: "ready",
  lanStatusMessage: null,
  serverRunning: true,
  multicastBlocked: false,
  favorites: [],
  handoffMode: null,
  handoffItems: [],
  handoffText: null,
});

describe("UShareComponent story", () => {
  it("mounts immediately in idle/starting state and degrades gracefully when native LAN sockets are missing", () => {
    Effect.gen(function* () {
      const s = yield* Story.make(UShareComponent, {});

      // Before init resolves, screen renders immediately with local identity
      expect(s.model.lanStatus).toBe("starting");
      expect(s.model.localAlias.length).toBeGreaterThan(0);

      // Duplicate refresh while starting must NOT re-trigger InitializeUShareCommand (prevents loops)
      s.send(UShareMessage.RequestedInitialize());

      s.expectExact(InitializeUShareCommand).resolve(
        InitializeUShareCommand,
        UShareMessage.SucceededInitialize({
          localAlias: "Amber Falcon",
          localOs: "android",
          localDeviceModel: "Pixel 9",
          localIp: null,
          localPort: 53317,
          localProtocol: "https",
          localFingerprint: "init-pending",
          availableDiskBytes: 8_000_000_000,
          lanStatus: "starting",
          lanStatusMessage: null,
          serverRunning: false,
          multicastBlocked: false,
          favorites: [],
          handoffMode: null,
          handoffItems: [],
          handoffText: null,
        }),
      );

      // Background forkDaemon emits Expo Go / missing dev build status cleanly
      s.send(
        UShareMessage.RuntimeStatusUpdated({
          localIp: null,
          localPort: 53317,
          localProtocol: "https",
          localFingerprint: "",
          availableDiskBytes: 8_000_000_000,
          lanStatus: "dev-build-required",
          lanStatusMessage: "Development Build Required for LAN Sockets",
          serverRunning: false,
          multicastBlocked: true,
        }),
      );
      expect(s.model.lanStatus).toBe("dev-build-required");
      expect(s.model.lanStatusMessage).toBe(
        "Development Build Required for LAN Sockets",
      );
      expect(s.model.serverRunning).toBe(false);

      // Policy toggles in dev-build-required mode do not invoke socket restart commands
      s.send(UShareMessage.ToggledPinEnabled({ enabled: true }));
      expect(s.model.pinEnabled).toBe(true);
    }).pipe(Effect.scoped, Effect.runSync);
  });

  it("drives Request -> Accepted -> Uploading -> Finished lifecycle cleanly", () => {
    Effect.gen(function* () {
      const s = yield* Story.make(UShareComponent, {});

      s.expectExact(InitializeUShareCommand).resolve(
        InitializeUShareCommand,
        INIT_SUCCESS,
      );
      expect(s.model.localAlias).toBe("Amber Falcon");
      expect(s.model.localIp).toBe("192.168.1.42");
      expect(s.model.serverRunning).toBe(true);

      // Incoming Request arrives via session stream
      s.send(
        UShareMessage.SessionsUpdated({
          sessions: [
            {
              sessionId: "sess-101",
              senderAlias: "Cobalt Lynx",
              senderDeviceModel: "MacBook Pro",
              senderOs: "macos",
              senderFingerprint: "BB".repeat(32),
              senderIp: "192.168.1.77",
              status: "Request",
              totalBytes: 2_000_000,
              bytesReceived: 0,
              fileCount: 2,
              fileNames: ["Photos/Trip/img1.jpg", "Photos/Trip/img2.jpg"],
              currentFileName: "img1.jpg",
              hasTextPayload: false,
              textPreview: null,
              autoAcceptedByFavorite: false,
            },
          ],
        }),
      );
      expect(s.model.pendingApproval?.sessionId).toBe("sess-101");
      expect(s.model.pendingApproval?.availableDiskBytes).toBe(8_000_000_000);

      // User taps Accept -> Request -> Accepted
      s.send(
        UShareMessage.ClickedRespondIncoming({
          sessionId: "sess-101",
          accept: true,
        }),
      )
        .expectExact(RespondIncomingCommand)
        .resolve(
          RespondIncomingCommand,
          UShareMessage.SucceededRespondIncoming({
            sessionId: "sess-101",
            accepted: true,
          }),
        );
      expect(s.model.pendingApproval).toBeNull();
      expect(s.model.activeTransfer?.status).toBe("Accepted");

      // Stream reports Uploading
      s.send(
        UShareMessage.SessionsUpdated({
          sessions: [
            {
              sessionId: "sess-101",
              senderAlias: "Cobalt Lynx",
              senderDeviceModel: "MacBook Pro",
              senderOs: "macos",
              senderFingerprint: "BB".repeat(32),
              senderIp: "192.168.1.77",
              status: "Uploading",
              totalBytes: 2_000_000,
              bytesReceived: 1_048_576,
              fileCount: 2,
              fileNames: ["Photos/Trip/img1.jpg", "Photos/Trip/img2.jpg"],
              currentFileName: "img1.jpg",
              hasTextPayload: false,
              textPreview: null,
              autoAcceptedByFavorite: false,
            },
          ],
        }),
      );
      expect(s.model.activeTransfer?.status).toBe("Uploading");
      expect(s.model.activeTransfer?.bytesTransferred).toBe(1_048_576);

      // Stream reports Finished
      s.send(
        UShareMessage.SessionsUpdated({
          sessions: [
            {
              sessionId: "sess-101",
              senderAlias: "Cobalt Lynx",
              senderDeviceModel: "MacBook Pro",
              senderOs: "macos",
              senderFingerprint: "BB".repeat(32),
              senderIp: "192.168.1.77",
              status: "Finished",
              totalBytes: 2_000_000,
              bytesReceived: 2_000_000,
              fileCount: 2,
              fileNames: ["Photos/Trip/img1.jpg", "Photos/Trip/img2.jpg"],
              currentFileName: "img2.jpg",
              hasTextPayload: false,
              textPreview: null,
              autoAcceptedByFavorite: false,
            },
          ],
        }),
      );
      expect(s.model.activeTransfer).toBeNull();
      expect(s.model.toastLabel).toBe("Received from Cobalt Lynx");
    }).pipe(Effect.scoped, Effect.runSync);
  });

  it("handles Canceled cleanup, PIN toggles, Manual IP fallback, Folder hierarchy, and Text clipboard copy", () => {
    Effect.gen(function* () {
      const s = yield* Story.make(UShareComponent, {});
      s.expectExact(InitializeUShareCommand).resolve(
        InitializeUShareCommand,
        INIT_SUCCESS,
      );

      // Enable PIN lock
      s.send(UShareMessage.ToggledPinEnabled({ enabled: true }))
        .expectExact(ApplyServerPolicyCommand)
        .resolve(
          ApplyServerPolicyCommand,
          UShareMessage.AppliedServerPolicy(),
        );
      expect(s.model.pinEnabled).toBe(true);

      // Manual IP fallback connects to peer
      s.send(UShareMessage.OpenedManualIpModal());
      expect(s.model.manualIpModalOpen).toBe(true);
      s.send(UShareMessage.UpdatedManualIpInput({ ip: "192.168.1.88" }));
      s.send(UShareMessage.SubmittedManualIpProbe())
        .expectExact(ProbeManualIpCommand)
        .resolve(
          ProbeManualIpCommand,
          UShareMessage.SucceededManualIpProbe({
            peer: {
              alias: "Silver Otter",
              version: "1.0",
              deviceModel: "iPhone 16",
              deviceType: "mobile",
              os: "ios",
              fingerprint: "CC".repeat(32),
              ip: "192.168.1.88",
              port: 53317,
              protocol: "https",
              discoveryMethod: "manual",
              lastSeenAt: 1000,
              isFavorite: false,
            },
          }),
        );
      expect(s.model.manualIpModalOpen).toBe(false);
      expect(s.model.selectedPeerIp).toBe("192.168.1.88");

      // Folder transfer queues nested items preserving relativePath
      s.send(UShareMessage.SelectedSendMode({ mode: "folder" }));
      s.send(UShareMessage.ClickedPickFolderFiles())
        .expectExact(PickSendFolderCommand)
        .resolve(
          PickSendFolderCommand,
          UShareMessage.SucceededPickSendItems({
            mode: "folder",
            items: [
              {
                id: "f1",
                uri: "file:///docs/Trip/day1/photo.jpg",
                name: "photo.jpg",
                size: 4096,
                mimeType: "image/jpeg",
                relativePath: "Trip/day1/photo.jpg",
              },
            ],
          }),
        );
      expect(s.model.sendQueue).toHaveLength(1);
      expect(s.model.sendQueue[0]?.relativePath).toBe("Trip/day1/photo.jpg");

      // Send Text mode
      s.send(UShareMessage.SelectedSendMode({ mode: "text" }));
      s.send(UShareMessage.UpdatedTextDraft({ text: "https://ukit.local/share" }));
      s.send(UShareMessage.ClickedSendTextPayload())
        .expectExact(SendTextCommand)
        .resolve(
          SendTextCommand,
          UShareMessage.SucceededSendTransfer({
            sessionId: "txt-1",
            peerAlias: "Silver Otter",
            filesTransferred: 1,
            bytesTransferred: 24,
            isText: true,
          }),
        );
      expect(s.model.textDraft).toBe("");
      expect(s.model.toastLabel).toBe("Text sent to Silver Otter");

      // Incoming auto-copied clipboard text & re-copy
      s.send(
        UShareMessage.ReceivedTextAutoCopied({
          entry: {
            id: "rx-1",
            senderAlias: "Silver Otter",
            text: "Meeting room code 9421",
            copiedToClipboard: true,
            receivedAt: 2000,
          },
        }),
      );
      expect(s.model.receivedTexts).toHaveLength(1);
      expect(s.model.toastIcon).toBe("Copy");

      s.send(
        UShareMessage.ClickedCopyReceivedText({ text: "Meeting room code 9421" }),
      )
        .expectExact(CopyTextToClipboardCommand)
        .resolve(CopyTextToClipboardCommand, UShareMessage.SucceededCopyText());
      expect(s.model.toastLabel).toBe("Copied to clipboard");

      // Incoming Uploading session Canceled cleans state & displays temp cleanup pill
      s.send(
        UShareMessage.SessionsUpdated({
          sessions: [
            {
              sessionId: "sess-cancel",
              senderAlias: "Silver Otter",
              senderDeviceModel: "iPhone 16",
              senderOs: "ios",
              senderFingerprint: "CC".repeat(32),
              senderIp: "192.168.1.88",
              status: "Uploading",
              totalBytes: 5_000_000,
              bytesReceived: 128_000,
              fileCount: 1,
              fileNames: ["large.bin"],
              currentFileName: "large.bin",
              hasTextPayload: false,
              textPreview: null,
              autoAcceptedByFavorite: false,
            },
          ],
        }),
      );
      expect(s.model.activeTransfer?.sessionId).toBe("sess-cancel");

      s.send(
        UShareMessage.ClickedCancelTransfer({ sessionId: "sess-cancel" }),
      )
        .expectExact(CancelTransferCommand)
        .resolve(
          CancelTransferCommand,
          UShareMessage.SucceededCancelTransfer({
            sessionId: "sess-cancel",
            cleanedTempFiles: 1,
          }),
        );
      expect(s.model.activeTransfer).toBeNull();
      expect(s.model.toastLabel).toBe("Canceled (1 temp removed)");
    }).pipe(Effect.scoped, Effect.runSync);
  });

  it("supports Workspace Send via uShare handoff, folder relativePath sanitization, and external share URL parsing", () => {
    expect(
      sanitizeRelativeDirectoryPath("../Photos/2026\\Day 1\\pic?.jpg", "pic.jpg"),
    ).toEqual({
      folders: ["Photos", "2026", "Day 1"],
      fileName: "pic_.jpg",
      normalizedPath: "Photos/2026/Day 1/pic_.jpg",
    });

    const parsedFiles = parseExternalShareUrl(
      "ukit://share?uri=file%3A%2F%2F%2Ftmp%2Freport.pdf&mimeType=application%2Fpdf",
    );
    expect(parsedFiles?.mode).toBe("files");
    expect(parsedFiles?.items[0]?.name).toBe("report.pdf");

    const parsedText = parseExternalShareUrl(
      "ukit://share?text=https%3A%2F%2Fexample.org%2Fdoc",
    );
    expect(parsedText?.mode).toBe("text");
    expect(parsedText?.text).toBe("https://example.org/doc");

    Effect.gen(function* () {
      const ws = yield* Story.make(WorkspaceComponent, {
        initialFiles: [
          {
            id: "pdf-1",
            uri: "file:///docs/a.pdf",
            name: "a.pdf",
            size: 1000,
            mimeType: "application/pdf",
            category: "pdf",
          },
          {
            id: "pdf-2",
            uri: "file:///docs/b.pdf",
            name: "b.pdf",
            size: 1000,
            mimeType: "application/pdf",
            category: "pdf",
          },
        ],
        preselectedAction: "pdf-merge",
      });

      ws.expectExact(InspectPdfPagesCommand).resolve(
        InspectPdfPagesCommand,
        WorkspaceMessage.LoadedPdfPageCount({ pageCount: 2 }),
      );

      ws.send(WorkspaceMessage.ClickedProcess())
        .expectExact(ProcessFilesCommand)
        .resolve(
          ProcessFilesCommand,
          WorkspaceMessage.SucceededProcess({
            outputs: [
              {
                id: "out-merged",
                uri: "file:///cache/merged.pdf",
                name: "merged.pdf",
                size: 1850,
                mimeType: "application/pdf",
                savedUri: null,
              },
            ],
            totalOutputBytes: 1850,
          }),
        );
      expect(ws.model.status).toBe("completed");

      ws.send(WorkspaceMessage.ClickedSendViaUShare())
        .expectExact(SendOutputsViaUShareCommand)
        .resolve(
          SendOutputsViaUShareCommand,
          WorkspaceMessage.SucceededSendViaUShare(),
        );
      ws.emitted(WorkspaceEvents.RequestedOpenUShare());
    }).pipe(Effect.scoped, Effect.runSync);
  });
});
