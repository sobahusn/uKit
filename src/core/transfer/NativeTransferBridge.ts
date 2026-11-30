import { Data } from "effect";
import * as ReactNative from "react-native";
import type TcpSocketNamespace from "react-native-tcp-socket";
import type UdpSocketsNamespace from "react-native-udp";
import type ForgeNamespace from "node-forge";

/**
 * Raised when custom native TCP/UDP socket modules are unavailable (e.g. inside Expo Go or Web).
 */
export class NativeSocketsUnavailableError extends Data.TaggedError(
  "NativeSocketsUnavailableError",
)<{
  readonly missingModules: readonly string[];
  readonly message: string;
}> {}

export interface LanSocketAvailability {
  readonly available: boolean;
  readonly missingModules: readonly string[];
  readonly message: string | null;
}

let cachedTcpSocket: typeof TcpSocketNamespace | null | undefined;
let cachedUdpSocket: typeof UdpSocketsNamespace | null | undefined;
let cachedForge: typeof ForgeNamespace | null | undefined;

function isReactNativeDeviceRuntime(): boolean {
  const os = ReactNative.Platform?.OS;
  if (os !== "android" && os !== "ios") {
    return false;
  }
  const nav = (globalThis as { readonly navigator?: { readonly product?: string } })
    .navigator;
  return nav?.product === "ReactNative";
}

function getLinkedNativeModuleNames(): {
  readonly tcpLinked: boolean;
  readonly udpLinked: boolean;
} {
  if (!isReactNativeDeviceRuntime()) {
    // Under Jest / Vitest / Node test environments, native imports are mocked via module loader.
    return { tcpLinked: true, udpLinked: true };
  }
  const mods =
    (ReactNative as { readonly NativeModules?: Record<string, unknown> })
      .NativeModules ?? {};
  return {
    tcpLinked: mods["TcpSockets"] !== undefined && mods["TcpSockets"] !== null,
    udpLinked: mods["UdpSockets"] !== undefined && mods["UdpSockets"] !== null,
  };
}

/**
 * Safely checks whether native TCP and UDP socket modules are linked in the current build
 * without throwing or loading heavy JS wrappers up front.
 */
export async function checkLanSocketAvailability(): Promise<LanSocketAvailability> {
  if (ReactNative.Platform?.OS === "web") {
    return {
      available: false,
      missingModules: ["react-native-tcp-socket", "react-native-udp"],
      message: "Development Build Required for LAN Sockets",
    };
  }

  const { tcpLinked, udpLinked } = getLinkedNativeModuleNames();
  const missing: string[] = [];
  if (!tcpLinked) missing.push("react-native-tcp-socket");
  if (!udpLinked) missing.push("react-native-udp");

  if (missing.length > 0) {
    return {
      available: false,
      missingModules: missing,
      message: "Development Build Required for LAN Sockets",
    };
  }

  const [tcp, udp] = await Promise.all([
    loadTcpSocketModule(),
    loadUdpSocketModule(),
  ]);
  if (tcp === null) missing.push("react-native-tcp-socket");
  if (udp === null) missing.push("react-native-udp");

  if (missing.length > 0) {
    return {
      available: false,
      missingModules: missing,
      message: "Development Build Required for LAN Sockets",
    };
  }

  return {
    available: true,
    missingModules: [],
    message: null,
  };
}

/**
 * Lazily loads `react-native-tcp-socket` only when TCP/TLS networking is invoked.
 */
export async function loadTcpSocketModule(): Promise<
  typeof TcpSocketNamespace | null
> {
  if (cachedTcpSocket !== undefined) {
    return cachedTcpSocket;
  }
  if (!getLinkedNativeModuleNames().tcpLinked) {
    cachedTcpSocket = null;
    return null;
  }
  try {
    const imported = await import("react-native-tcp-socket");
    const mod = (imported.default ?? imported) as typeof TcpSocketNamespace;
    if (
      mod !== null &&
      typeof mod === "object" &&
      typeof mod.createServer === "function"
    ) {
      cachedTcpSocket = mod;
      return mod;
    }
  } catch {
    // Degrade gracefully when running inside Expo Go or missing native binaries.
  }
  cachedTcpSocket = null;
  return null;
}

/**
 * Lazily loads `react-native-udp` only when UDP multicast discovery is started.
 */
export async function loadUdpSocketModule(): Promise<
  typeof UdpSocketsNamespace | null
> {
  if (cachedUdpSocket !== undefined) {
    return cachedUdpSocket;
  }
  if (!getLinkedNativeModuleNames().udpLinked) {
    cachedUdpSocket = null;
    return null;
  }
  try {
    const imported = await import("react-native-udp");
    const mod = ((imported as { readonly default?: unknown }).default ??
      imported) as unknown as Record<string, unknown> | null;
    if (
      mod !== null &&
      typeof mod === "object" &&
      typeof mod["createSocket"] === "function"
    ) {
      const typed = mod as unknown as typeof UdpSocketsNamespace;
      cachedUdpSocket = typed;
      return typed;
    }
  } catch {
    // Degrade gracefully when running inside Expo Go or missing native binaries.
  }
  cachedUdpSocket = null;
  return null;
}

/**
 * Lazily loads `node-forge` outside top-level imports so app startup and tab transitions
 * never block on cryptographic module evaluation.
 */
export async function loadNodeForgeModule(): Promise<typeof ForgeNamespace> {
  if (cachedForge !== undefined && cachedForge !== null) {
    return cachedForge;
  }
  const imported = await import("node-forge");
  const mod = ((imported as { readonly default?: typeof ForgeNamespace }).default ??
    imported) as typeof ForgeNamespace;
  cachedForge = mod;
  return mod;
}

/**
 * Returns the cached `node-forge` instance if already loaded asynchronously.
 */
export function getLoadedNodeForgeSync(): typeof ForgeNamespace | null {
  return cachedForge ?? null;
}
