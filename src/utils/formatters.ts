/**
 * Formats a byte count into a human-readable string (B, KB, MB, GB).
 */
export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) {
    return "0 B";
  }
  const units = ["B", "KB", "MB", "GB"] as const;
  let value = bytes;
  let unitIndex = 0;
  while (value >= 1024 && unitIndex < units.length - 1) {
    value /= 1024;
    unitIndex += 1;
  }
  const decimals = unitIndex === 0 ? 0 : value >= 10 ? 1 : 2;
  return `${value.toFixed(decimals)} ${units[unitIndex] ?? "B"}`;
}

/**
 * Computes a concise percentage change label comparing output size to input size.
 */
export function formatSizeDeltaPercent(
  beforeBytes: number,
  afterBytes: number,
): { readonly label: string; readonly isReduced: boolean } {
  if (beforeBytes <= 0) {
    return { label: "0%", isReduced: false };
  }
  const delta = ((afterBytes - beforeBytes) / beforeBytes) * 100;
  const formatted = Math.abs(delta) >= 10 ? delta.toFixed(0) : delta.toFixed(1);
  if (delta <= 0) {
    return { label: `${formatted}% saved`, isReduced: true };
  }
  return { label: `+${formatted}%`, isReduced: false };
}

/**
 * Formats an epoch timestamp (ms) as `HH:mm · YYYY-MM-DD`.
 */
export function formatTimestamp(ms: number): string {
  const date = new Date(ms);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${pad(date.getHours())}:${pad(date.getMinutes())} · ${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/**
 * Extracts a clean, non-empty message string from an unknown thrown value.
 */
export function formatCauseMessage(
  cause: unknown,
  fallback = "Unknown error",
): string {
  if (cause instanceof Error && cause.message.trim().length > 0) {
    return cause.message;
  }
  if (typeof cause === "string" && cause.trim().length > 0) {
    return cause;
  }
  return fallback;
}
