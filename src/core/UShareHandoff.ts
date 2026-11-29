import { Effect, Queue, Stream } from "effect";

export interface UShareHandoffItem {
  readonly id: string;
  readonly uri: string;
  readonly name: string;
  readonly size: number;
  readonly mimeType: string;
  readonly relativePath?: string | undefined;
}

export interface UShareHandoffPayload {
  readonly id: string;
  readonly mode: "files" | "folder" | "text";
  readonly items: readonly UShareHandoffItem[];
  readonly text?: string | undefined;
}

let pendingUShareHandoff: UShareHandoffPayload | null = null;
const uShareHandoffListeners = new Set<
  (payload: UShareHandoffPayload) => void
>();

export function publishUShareHandoff(payload: UShareHandoffPayload): void {
  pendingUShareHandoff = payload;
  for (const listener of uShareHandoffListeners) {
    listener(payload);
  }
}

export function consumePendingUShareHandoff(): UShareHandoffPayload | null {
  const current = pendingUShareHandoff;
  pendingUShareHandoff = null;
  return current;
}

export const uShareHandoffStream: Stream.Stream<UShareHandoffPayload> =
  Stream.callback<UShareHandoffPayload>((queue) =>
    Effect.sync(() => {
      const listener = (payload: UShareHandoffPayload) => {
        Queue.offerUnsafe(queue, payload);
      };
      uShareHandoffListeners.add(listener);
      return Effect.sync(() => {
        uShareHandoffListeners.delete(listener);
      });
    }),
  );

function extractNameFromUri(rawUri: string, index: number): string {
  const clean = rawUri.split("?")[0]?.split("#")[0] ?? "";
  const seg = clean.split("/").pop() ?? "";
  try {
    const decoded = decodeURIComponent(seg);
    return decoded.length > 0 ? decoded : `shared-file-${index + 1}`;
  } catch {
    return seg.length > 0 ? seg : `shared-file-${index + 1}`;
  }
}

/**
 * Parses an incoming OS Share Sheet deep link (e.g., `ukit://share?uri=...&text=...`,
 * Android `content://`, or iOS `file://` share handoff URLs) into a normalized uShare payload.
 */
export function parseExternalShareUrl(
  rawUrl: string | null | undefined,
): UShareHandoffPayload | null {
  if (!rawUrl || rawUrl.trim().length === 0) {
    return null;
  }

  const trimmed = rawUrl.trim();
  const id = `share-${Date.now().toString(36)}`;

  // Direct content:// or file:// share URI from OS intent
  if (trimmed.startsWith("content://") || trimmed.startsWith("file://")) {
    const name = extractNameFromUri(trimmed, 0);
    return {
      id,
      mode: "files",
      items: [
        {
          id: `${id}-0`,
          uri: trimmed,
          name,
          size: 0,
          mimeType: "application/octet-stream",
        },
      ],
    };
  }

  // Deep link ukit://ushare or ukit://share?uri=...&uris=...&text=...&mimeType=...
  try {
    const parsed = new URL(trimmed);
    const params = parsed.searchParams;
    const textParam = params.get("text");
    const singleUri = params.get("uri");
    const multiUris = params.getAll("uris");
    const joinedUris = params.get("uris")?.includes(",")
      ? params.get("uris")!.split(",").filter((u) => u.trim().length > 0)
      : [];
    const uris = Array.from(
      new Set([
        ...(singleUri ? [singleUri] : []),
        ...multiUris,
        ...joinedUris,
      ]),
    ).filter((u) => u.trim().length > 0);
    const mimeType = params.get("mimeType") ?? "application/octet-stream";

    if (uris.length > 0) {
      return {
        id,
        mode: "files",
        items: uris.map((uri, idx) => ({
          id: `${id}-${idx}`,
          uri,
          name: extractNameFromUri(uri, idx),
          size: 0,
          mimeType,
        })),
      };
    }

    if (textParam && textParam.trim().length > 0) {
      return {
        id,
        mode: "text",
        items: [],
        text: textParam,
      };
    }
  } catch {
    // Ignore non-URL strings.
  }

  return null;
}

let lastHandledShareUrl: string | null = null;

/**
 * Deduplicates incoming OS Share Sheet URLs so a single launch intent is queued once.
 */
export function handleExternalShareUrlOnce(
  rawUrl: string | null | undefined,
): boolean {
  if (!rawUrl || rawUrl === lastHandledShareUrl) {
    return false;
  }
  const parsed = parseExternalShareUrl(rawUrl);
  if (parsed === null) {
    return false;
  }
  lastHandledShareUrl = rawUrl;
  publishUShareHandoff(parsed);
  return true;
}
