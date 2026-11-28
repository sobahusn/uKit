import { Platform, type TextStyle } from "react-native";

export const colors = {
  bg: {
    canvas: "#252627",
    surface: "#2E3032",
    elevated: "#383A3D",
  },
  border: {
    subtle: "#3E4144",
  },
  text: {
    primary: "#F2EFE9",
    secondary: "#A1A1AA",
  },
  accent: {
    primary: "#E5A93C",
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
  screenTitle: {
    fontSize: 20,
    fontWeight: "600",
    letterSpacing: -0.4,
    color: colors.text.primary,
  } satisfies TextStyle,
  sectionLabel: {
    fontSize: 15,
    fontWeight: "500",
    color: colors.text.primary,
  } satisfies TextStyle,
  bodyFileName: {
    fontSize: 14,
    fontWeight: "400",
    color: colors.text.primary,
  } satisfies TextStyle,
  monoMeta: {
    fontSize: 12,
    fontFamily: monoFontFamily,
    fontVariant: ["tabular-nums"],
    color: colors.text.secondary,
  } satisfies TextStyle,
} as const;

export const layout = {
  screenPaddingH: 20,
  cardRadius: 14,
  pillRadius: 10,
  minTouchTarget: 44,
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
  const delta = Math.round(((afterBytes - beforeBytes) / beforeBytes) * 100);
  if (delta <= 0) {
    return { label: `${delta}%`, isReduced: true };
  }
  return { label: `+${delta}%`, isReduced: false };
}
