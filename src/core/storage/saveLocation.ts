export const DEFAULT_EXPORT_SUBDIR = "ukit";
export const DEFAULT_SAVE_DIRECTORY_LABEL = "Downloads/ukit";
export const ANDROID_PUBLIC_DOWNLOAD_INITIAL_URI =
  "content://com.android.externalstorage.documents/document/primary%3ADownload";

export interface SafDirectoryAdapter {
  readonly readDirectoryAsync: (dirUri: string) => Promise<readonly string[]>;
  readonly makeDirectoryAsync: (
    parentUri: string,
    dirName: string,
  ) => Promise<string>;
}

function safeDecodeUri(uri: string): string {
  try {
    return decodeURIComponent(uri);
  } catch {
    return uri;
  }
}

function extractSafTreePath(dirUri: string): string | null {
  const decoded = safeDecodeUri(dirUri);
  const treeMarker = "/tree/";
  const treeIdx = decoded.indexOf(treeMarker);
  if (treeIdx < 0) {
    return null;
  }
  const rawTree = decoded.slice(treeIdx + treeMarker.length);
  // Some SAF URIs include `/document/...` after the tree segment; inspect the tree portion first.
  const docMarker = "/document/";
  const docIdx = rawTree.indexOf(docMarker);
  const effective = docIdx >= 0 ? rawTree.slice(docIdx + docMarker.length) : rawTree;
  return effective.replace(/^primary:/i, "").replace(/\/+$/, "");
}

/**
 * Returns true when an Android SAF URI points directly to the root `Download`
 * or `Downloads` directory rather than a subfolder like `Download/ukit`.
 */
export function isRootDownloadsSafUri(dirUri: string): boolean {
  const treePath = extractSafTreePath(dirUri);
  if (treePath !== null) {
    const normalized = treePath.toLowerCase();
    return normalized === "download" || normalized === "downloads";
  }
  const decoded = safeDecodeUri(dirUri).replace(/\/+$/, "").toLowerCase();
  return (
    decoded.endsWith(":download") ||
    decoded.endsWith(":downloads") ||
    decoded.endsWith("/download") ||
    decoded.endsWith("/downloads")
  );
}

/**
 * Returns true when an Android SAF URI already targets the `ukit` subfolder.
 */
export function isUkitSubdirSafUri(dirUri: string): boolean {
  const decoded = safeDecodeUri(dirUri).replace(/\/+$/, "").toLowerCase();
  return decoded.endsWith(`/${DEFAULT_EXPORT_SUBDIR}`) || decoded.endsWith(`:${DEFAULT_EXPORT_SUBDIR}`);
}

/**
 * Formats an Android SAF or local file URI into a concise user-facing path label.
 */
export function formatSaveDirectoryLabel(
  dirUri: string | null | undefined,
): string {
  if (!dirUri || dirUri.trim().length === 0) {
    return DEFAULT_SAVE_DIRECTORY_LABEL;
  }

  const treePath = extractSafTreePath(dirUri);
  if (treePath !== null && treePath.length > 0) {
    const lower = treePath.toLowerCase();
    if (lower === "download" || lower === "downloads") {
      return "Downloads";
    }
    if (lower.startsWith("download/")) {
      return `Downloads/${treePath.slice("download/".length)}`;
    }
    return treePath;
  }

  const decoded = safeDecodeUri(dirUri).replace(/\/+$/, "");
  const lastSegment = decoded.split("/").pop() ?? "";
  return lastSegment.length > 0 ? lastSegment : DEFAULT_SAVE_DIRECTORY_LABEL;
}

/**
 * Ensures the `ukit` subfolder exists when the granted SAF URI points to root `Download`.
 * Returns the resolved `ukit` subfolder URI, or falls back to `dirUri` if creation/lookup fails.
 */
export async function ensureSafUkitSubdirectory(
  dirUri: string,
  saf: SafDirectoryAdapter,
): Promise<string> {
  if (!isRootDownloadsSafUri(dirUri) || isUkitSubdirSafUri(dirUri)) {
    return dirUri;
  }

  try {
    const children = await saf.readDirectoryAsync(dirUri);
    const existing = children.find((entry) => isUkitSubdirSafUri(entry));
    if (existing) {
      return existing;
    }
  } catch {
    // Directory listing may fail on scoped providers; proceed to makeDirectoryAsync.
  }

  try {
    return await saf.makeDirectoryAsync(dirUri, DEFAULT_EXPORT_SUBDIR);
  } catch {
    return dirUri;
  }
}
