import { Platform } from "react-native";

export const colors = {
  bg: {
    canvas: "#252627",
    surface: "#2E3032",
    elevated: "#3A3D40",
  },
  ink: {
    primary: "#F2EFE9",
    secondary: "#A1A1AA",
  },
  border: {
    hard: "#F2EFE9",
    muted: "#45484C",
  },
  accent: {
    primary: "#E5A93C",
    ink: "#18181B",
  },
  status: {
    success: "#4ADE80",
    danger: "#F87171",
  },
} as const;

const monoFontFamily = Platform.select({
  ios: "Menlo",
  android: "monospace",
  default: "monospace",
});

export const typography = {
  wordmark: {
    fontSize: 22,
    fontWeight: "700" as const,
    letterSpacing: -0.8,
    color: colors.ink.primary,
  },
  screenTitle: {
    fontSize: 18,
    fontWeight: "700" as const,
    letterSpacing: 0.5,
    color: colors.ink.primary,
  },
  tileLabel: {
    fontSize: 14,
    fontWeight: "600" as const,
    color: colors.ink.primary,
  },
  bodyFileName: {
    fontSize: 13,
    fontWeight: "500" as const,
    color: colors.ink.primary,
  },
  monoMeta: {
    fontSize: 11.5,
    fontFamily: monoFontFamily,
    fontVariant: ["tabular-nums"] as const,
    color: colors.ink.secondary,
  },
} as const;

export const layout = {
  screenPaddingH: 16,
  radiusSm: 4,
  radiusMd: 6,
  radiusLg: 8,
  borderWidth: 1.5,
  thickBorderWidth: 2,
  minTouchTarget: 44,
} as const;

export const hardShadow = {
  shadowColor: colors.border.hard,
  shadowOffset: { width: 3, height: 3 },
  shadowOpacity: 1,
  shadowRadius: 0,
  elevation: 0,
} as const;

export const ctaShadow = {
  shadowColor: colors.border.hard,
  shadowOffset: { width: 4, height: 4 },
  shadowOpacity: 1,
  shadowRadius: 0,
  elevation: 0,
} as const;

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) {
    return "0 B";
  }
  const units = ["B", "KB", "MB", "GB"];
  let value = bytes;
  let unitIndex = 0;
  while (value >= 1024 && unitIndex < units.length - 1) {
    value /= 1024;
    unitIndex += 1;
  }
  const decimals = unitIndex === 0 ? 0 : value >= 10 ? 1 : 2;
  return `${value.toFixed(decimals)} ${units[unitIndex] ?? "B"}`;
}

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
    return { label: `${formatted}% SAVED`, isReduced: true };
  }
  return { label: `+${formatted}%`, isReduced: false };
}
