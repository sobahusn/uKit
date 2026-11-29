import type { Native } from "@effect/ui-native";
import { Schema } from "effect";
import { Platform } from "react-native";

export const THEME_IDS = [
  "charcoal",
  "material-light",
  "amoled-obsidian",
  "nordic-slate",
  "sage-forest",
] as const;

export type ThemeId = (typeof THEME_IDS)[number];

export const ThemeIdSchema = Schema.Literals([...THEME_IDS]);

export interface AppThemeColors {
  readonly bg: {
    readonly canvas: string;
    readonly surface: string;
    readonly elevated: string;
    readonly tonal: string;
  };
  readonly ink: {
    readonly primary: string;
    readonly secondary: string;
    readonly muted: string;
  };
  readonly border: {
    readonly subtle: string;
    readonly focus: string;
  };
  readonly accent: {
    readonly primary: string;
    readonly ink: string;
    readonly soft: string;
  };
  readonly status: {
    readonly success: string;
    readonly successSoft: string;
    readonly danger: string;
    readonly dangerSoft: string;
    readonly warning: string;
    readonly warningSoft: string;
  };
}

export interface AppTheme {
  readonly id: ThemeId;
  readonly name: string;
  readonly subtitle: string;
  readonly isLight: boolean;
  readonly colors: AppThemeColors;
}

const DARK_SEMANTIC = {
  success: "#4ADE80",
  successSoft: "rgba(74, 222, 128, 0.14)",
  danger: "#F87171",
  dangerSoft: "rgba(248, 113, 113, 0.14)",
  warning: "#FACC15",
  warningSoft: "rgba(250, 204, 21, 0.14)",
} as const;

const LIGHT_SEMANTIC = {
  success: "#34A853",
  successSoft: "rgba(52, 168, 83, 0.12)",
  danger: "#EA4335",
  dangerSoft: "rgba(234, 67, 53, 0.12)",
  warning: "#FBBC04",
  warningSoft: "rgba(251, 188, 4, 0.16)",
} as const;

export const THEMES: Readonly<Record<ThemeId, AppTheme>> = {
  charcoal: {
    id: "charcoal",
    name: "Warm Charcoal",
    subtitle: "Default matte dark",
    isLight: false,
    colors: {
      bg: {
        canvas: "#252627",
        surface: "#2E3032",
        elevated: "#383A3D",
        tonal: "#35322D",
      },
      ink: {
        primary: "#F2EFE9",
        secondary: "#A1A1AA",
        muted: "#71717A",
      },
      border: {
        subtle: "#3E4145",
        focus: "#E5A93C",
      },
      accent: {
        primary: "#E5A93C",
        ink: "#18181B",
        soft: "rgba(229, 169, 60, 0.16)",
      },
      status: DARK_SEMANTIC,
    },
  },
  "material-light": {
    id: "material-light",
    name: "Material Light",
    subtitle: "Clean daylight UI",
    isLight: true,
    colors: {
      bg: {
        canvas: "#F8F9FA",
        surface: "#FFFFFF",
        elevated: "#F1F3F4",
        tonal: "#E8F0FE",
      },
      ink: {
        primary: "#1F1F1F",
        secondary: "#5F6368",
        muted: "#80868B",
      },
      border: {
        subtle: "#DADCE0",
        focus: "#1A73E8",
      },
      accent: {
        primary: "#1A73E8",
        ink: "#FFFFFF",
        soft: "rgba(26, 115, 232, 0.12)",
      },
      status: LIGHT_SEMANTIC,
    },
  },
  "amoled-obsidian": {
    id: "amoled-obsidian",
    name: "AMOLED Obsidian",
    subtitle: "Pure black OLED",
    isLight: false,
    colors: {
      bg: {
        canvas: "#000000",
        surface: "#121212",
        elevated: "#1E1E1E",
        tonal: "#1F1A28",
      },
      ink: {
        primary: "#FFFFFF",
        secondary: "#9E9E9E",
        muted: "#6B6B6B",
      },
      border: {
        subtle: "#262626",
        focus: "#BB86FC",
      },
      accent: {
        primary: "#BB86FC",
        ink: "#121212",
        soft: "rgba(187, 134, 252, 0.18)",
      },
      status: DARK_SEMANTIC,
    },
  },
  "nordic-slate": {
    id: "nordic-slate",
    name: "Nordic Slate",
    subtitle: "Cool deep slate",
    isLight: false,
    colors: {
      bg: {
        canvas: "#1E222A",
        surface: "#262B35",
        elevated: "#313744",
        tonal: "#293540",
      },
      ink: {
        primary: "#ECEFF4",
        secondary: "#9AA5B8",
        muted: "#6B768A",
      },
      border: {
        subtle: "#373E4D",
        focus: "#88C0D0",
      },
      accent: {
        primary: "#88C0D0",
        ink: "#161920",
        soft: "rgba(136, 192, 208, 0.18)",
      },
      status: DARK_SEMANTIC,
    },
  },
  "sage-forest": {
    id: "sage-forest",
    name: "Sage Forest",
    subtitle: "Calm organic dark",
    isLight: false,
    colors: {
      bg: {
        canvas: "#1B221E",
        surface: "#232C27",
        elevated: "#2D3832",
        tonal: "#23342B",
      },
      ink: {
        primary: "#EDF2EE",
        secondary: "#9BA89F",
        muted: "#6F7D74",
      },
      border: {
        subtle: "#34413A",
        focus: "#6BCB9B",
      },
      accent: {
        primary: "#6BCB9B",
        ink: "#111C16",
        soft: "rgba(107, 203, 155, 0.16)",
      },
      status: DARK_SEMANTIC,
    },
  },
};

export const THEME_LIST: readonly AppTheme[] = THEME_IDS.map((id) => THEMES[id]);

export function getTheme(id: ThemeId | string | undefined): AppTheme {
  if (id && id in THEMES) {
    return THEMES[id as ThemeId];
  }
  return THEMES.charcoal;
}

export function getThemeStatusBarStyle(theme: AppTheme): "dark" | "light" {
  return theme.isLight ? "dark" : "light";
}

export type ThemeColorToken =
  | "bgCanvas"
  | "bgSurface"
  | "bgElevated"
  | "bgTonal"
  | "inkPrimary"
  | "inkSecondary"
  | "inkMuted"
  | "borderSubtle"
  | "borderFocus"
  | "accentPrimary"
  | "accentInk"
  | "accentSoft";

export type ThemeColorPalette = Readonly<Record<ThemeColorToken, string>>;

export function flattenThemeColors(theme: AppTheme): ThemeColorPalette {
  return {
    bgCanvas: theme.colors.bg.canvas,
    bgSurface: theme.colors.bg.surface,
    bgElevated: theme.colors.bg.elevated,
    bgTonal: theme.colors.bg.tonal,
    inkPrimary: theme.colors.ink.primary,
    inkSecondary: theme.colors.ink.secondary,
    inkMuted: theme.colors.ink.muted,
    borderSubtle: theme.colors.border.subtle,
    borderFocus: theme.colors.border.focus,
    accentPrimary: theme.colors.accent.primary,
    accentInk: theme.colors.accent.ink,
    accentSoft: theme.colors.accent.soft,
  };
}

function normalizeColorKey(color: string): string {
  return color.trim().toLowerCase();
}

function buildTokenMapForTheme(id: ThemeId): ReadonlyMap<string, ThemeColorToken> {
  const palette = flattenThemeColors(THEMES[id]);
  const map = new Map<string, ThemeColorToken>();
  for (const [token, value] of Object.entries(palette)) {
    map.set(normalizeColorKey(value), token as ThemeColorToken);
  }
  return map;
}

export type ThemeColorRole = "bg" | "border" | "text";

type RoleTokenMaps = Readonly<
  Record<ThemeColorRole, ReadonlyMap<string, ThemeColorToken>>
>;

function buildRoleTokenMapsForTheme(id: ThemeId): RoleTokenMaps {
  const p = flattenThemeColors(THEMES[id]);
  const bg = new Map<string, ThemeColorToken>([
    [normalizeColorKey(p.bgCanvas), "bgCanvas"],
    [normalizeColorKey(p.bgSurface), "bgSurface"],
    [normalizeColorKey(p.bgElevated), "bgElevated"],
    [normalizeColorKey(p.bgTonal), "bgTonal"],
    [normalizeColorKey(p.accentPrimary), "accentPrimary"],
    [normalizeColorKey(p.accentSoft), "accentSoft"],
  ]);
  const border = new Map<string, ThemeColorToken>([
    [normalizeColorKey(p.borderSubtle), "borderSubtle"],
    [normalizeColorKey(p.borderFocus), "borderFocus"],
  ]);
  const text = new Map<string, ThemeColorToken>([
    [normalizeColorKey(p.inkPrimary), "inkPrimary"],
    [normalizeColorKey(p.inkSecondary), "inkSecondary"],
    [normalizeColorKey(p.inkMuted), "inkMuted"],
    [normalizeColorKey(p.accentPrimary), "accentPrimary"],
    [normalizeColorKey(p.accentInk), "accentInk"],
  ]);
  return { bg, border, text };
}

const THEME_TOKEN_MAPS: Readonly<
  Record<ThemeId, ReadonlyMap<string, ThemeColorToken>>
> = {
  charcoal: buildTokenMapForTheme("charcoal"),
  "material-light": buildTokenMapForTheme("material-light"),
  "amoled-obsidian": buildTokenMapForTheme("amoled-obsidian"),
  "nordic-slate": buildTokenMapForTheme("nordic-slate"),
  "sage-forest": buildTokenMapForTheme("sage-forest"),
};

const THEME_ROLE_MAPS: Readonly<Record<ThemeId, RoleTokenMaps>> = {
  charcoal: buildRoleTokenMapsForTheme("charcoal"),
  "material-light": buildRoleTokenMapsForTheme("material-light"),
  "amoled-obsidian": buildRoleTokenMapsForTheme("amoled-obsidian"),
  "nordic-slate": buildRoleTokenMapsForTheme("nordic-slate"),
  "sage-forest": buildRoleTokenMapsForTheme("sage-forest"),
};

export function resolveThemeTokenForColor(
  theme: AppTheme,
  color: unknown,
): ThemeColorToken | null {
  if (typeof color !== "string" || color.trim().length === 0) {
    return null;
  }
  return THEME_TOKEN_MAPS[theme.id].get(normalizeColorKey(color)) ?? null;
}

export function resolveThemeTokenForRole(
  theme: AppTheme,
  role: ThemeColorRole,
  color: unknown,
  fallbackTheme?: AppTheme | null,
): ThemeColorToken | null {
  if (typeof color !== "string" || color.trim().length === 0) {
    return null;
  }
  const key = normalizeColorKey(color);
  const direct = THEME_ROLE_MAPS[theme.id][role].get(key);
  if (direct !== undefined) {
    return direct;
  }
  if (fallbackTheme && fallbackTheme.id !== theme.id) {
    return THEME_ROLE_MAPS[fallbackTheme.id][role].get(key) ?? null;
  }
  return null;
}

export const monoFontFamily = Platform.select({
  ios: "Menlo",
  android: "monospace",
  default: "monospace",
});

export const layout = {
  screenPaddingH: 16,
  radiusSm: 10,
  radiusMd: 12,
  radiusLg: 16,
  radiusXl: 20,
  radiusPill: 999,
  borderWidth: 1,
  minTouchTarget: 44,
  tabBarHeight: 68,
} as const;

export function m3Elevation(theme: AppTheme, level: 1 | 2 = 1): Native.ViewStyle {
  if (theme.isLight) {
    return {
      shadowColor: "#000000",
      shadowOffset: { width: 0, height: level === 1 ? 1 : 3 },
      shadowOpacity: level === 1 ? 0.06 : 0.1,
      shadowRadius: level === 1 ? 4 : 8,
      elevation: level === 1 ? 1 : 3,
    };
  }
  return {
    shadowColor: "#000000",
    shadowOffset: { width: 0, height: level === 1 ? 2 : 4 },
    shadowOpacity: level === 1 ? 0.2 : 0.28,
    shadowRadius: level === 1 ? 4 : 8,
    elevation: level === 1 ? 1 : 2,
  };
}

export function makeTypography(theme: AppTheme): {
  readonly wordmark: Native.TextStyle;
  readonly screenTitle: Native.TextStyle;
  readonly sectionTitle: Native.TextStyle;
  readonly tileLabel: Native.TextStyle;
  readonly bodyFileName: Native.TextStyle;
  readonly bodyMuted: Native.TextStyle;
  readonly monoMeta: Native.TextStyle;
} {
  return {
    wordmark: {
      fontSize: 22,
      fontWeight: "700",
      letterSpacing: -0.5,
      color: theme.colors.ink.primary,
    },
    screenTitle: {
      fontSize: 20,
      fontWeight: "700",
      letterSpacing: -0.2,
      color: theme.colors.ink.primary,
    },
    sectionTitle: {
      fontSize: 13,
      fontWeight: "600",
      letterSpacing: 0.4,
      color: theme.colors.ink.secondary,
    },
    tileLabel: {
      fontSize: 15,
      fontWeight: "600",
      color: theme.colors.ink.primary,
    },
    bodyFileName: {
      fontSize: 13.5,
      fontWeight: "500",
      color: theme.colors.ink.primary,
    },
    bodyMuted: {
      fontSize: 12.5,
      fontWeight: "400",
      color: theme.colors.ink.secondary,
    },
    monoMeta: {
      fontSize: 11.5,
      ...(monoFontFamily ? { fontFamily: monoFontFamily } : {}),
      fontVariant: ["tabular-nums"],
      color: theme.colors.ink.secondary,
    },
  };
}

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
    return { label: `${formatted}% saved`, isReduced: true };
  }
  return { label: `+${formatted}%`, isReduced: false };
}
