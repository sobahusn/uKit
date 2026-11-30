export const MAX_FILENAME_UTF8_BYTES = 255;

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

export interface FileNameParts {
  /** Filename stem without extension. */
  readonly stem: string;
  /** Lowercased extension without a leading dot (`""` when missing). */
  readonly ext: string;
  /** Original-case extension including the leading dot (`""` when missing). */
  readonly dotExt: string;
}

/**
 * Splits a filename into stem and extension (`ext` without dot, `dotExt` with dot).
 */
export function splitFileNameAndExtension(fileName: string): FileNameParts {
  const dotIdx = fileName.lastIndexOf(".");
  if (dotIdx <= 0 || dotIdx === fileName.length - 1) {
    return { stem: fileName, ext: "", dotExt: "" };
  }
  const dotExt = fileName.slice(dotIdx);
  return {
    stem: fileName.slice(0, dotIdx),
    ext: dotExt.slice(1).toLowerCase(),
    dotExt,
  };
}

/**
 * Sanitizes a filename to safe ASCII characters (`[a-zA-Z0-9._-]`) for managed app storage.
 */
export function sanitizeAsciiFileName(
  fileName: string,
  fallback = "output",
): string {
  const trimmed = fileName.trim();
  const base = trimmed.length > 0 ? trimmed : fallback;
  return base.replace(/[^a-zA-Z0-9._-]/g, "_");
}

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

  const trimmedRaw = rawName.trim();
  const segments = trimmedRaw.split(/[\\/]+/).filter((seg) => seg.length > 0);
  const leaf = segments[segments.length - 1] ?? "";

  let cleaned = replaceReservedChars(leaf)
    .trim()
    .replace(/[. ]+$/g, "");

  if (cleaned.length === 0 || cleaned === "." || cleaned === "..") {
    cleaned = fallbackBase;
  }

  const split = splitFileNameAndExtension(cleaned);
  let stem = split.stem;
  let ext = split.dotExt;

  if (utf8ByteLength(ext) >= maxBytes - 4) {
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

/**
 * Ensures unique filenames when collecting archive entries into a flat output set.
 */
export function deduplicateArchiveName(
  rawName: string,
  usedNames: Set<string>,
): string {
  const cleanBase = (rawName.split("/").pop() ?? "file")
    .replace(/[\0<>:"|?*]/g, "_")
    .trim();
  const safeBase = cleanBase.length > 0 ? cleanBase : "file";
  if (!usedNames.has(safeBase)) {
    usedNames.add(safeBase);
    return safeBase;
  }

  const { stem, dotExt } = splitFileNameAndExtension(safeBase);
  let counter = 2;
  while (usedNames.has(`${stem}-${counter}${dotExt}`)) {
    counter += 1;
  }
  const unique = `${stem}-${counter}${dotExt}`;
  usedNames.add(unique);
  return unique;
}

/**
 * Sanitizes an archive entry path, rejecting absolute or traversal paths and deduplicating names.
 */
export function sanitizeExtractedEntryName(
  entryPath: string,
  usedNames: Set<string>,
): string | null {
  const normalized = entryPath.replace(/\\/g, "/");
  if (normalized.startsWith("/") || /^[A-Za-z]:/.test(normalized)) {
    return null;
  }
  const segments = normalized.split("/").filter((seg) => seg.length > 0);
  if (segments.some((seg) => seg === "..")) {
    return null;
  }
  const leaf = segments[segments.length - 1];
  if (!leaf) {
    return null;
  }
  return deduplicateArchiveName(leaf, usedNames);
}
