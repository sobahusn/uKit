import React, {
  createContext,
  useContext,
  useLayoutEffect,
  useMemo,
} from "react";
import {
  cancelAnimation,
  interpolateColor,
  type SharedValue,
  useDerivedValue,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import {
  type AppTheme,
  flattenThemeColors,
  type ThemeColorPalette,
  type ThemeColorToken,
} from "./themes";

export const THEME_TRANSITION_DURATION_MS = 240;

export type AnimatedThemeColorMap = Readonly<
  Record<ThemeColorToken, SharedValue<string>>
>;

export interface AnimatedThemeContextValue {
  readonly theme: AppTheme;
  readonly progress: SharedValue<number>;
  readonly colors: AnimatedThemeColorMap;
}

const AnimatedThemeContext = createContext<AnimatedThemeContextValue | null>(
  null,
);

function parseRgba(input: string): readonly [number, number, number, number] | null {
  const hex = input.trim();
  if (hex.startsWith("#")) {
    const raw = hex.slice(1);
    if (raw.length === 6) {
      const r = Number.parseInt(raw.slice(0, 2), 16);
      const g = Number.parseInt(raw.slice(2, 4), 16);
      const b = Number.parseInt(raw.slice(4, 6), 16);
      if (Number.isFinite(r) && Number.isFinite(g) && Number.isFinite(b)) {
        return [r, g, b, 1];
      }
    }
    return null;
  }
  const match =
    /^rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)(?:\s*,\s*([\d.]+))?\s*\)$/i.exec(
      hex,
    );
  if (!match) return null;
  const r = Number(match[1]);
  const g = Number(match[2]);
  const b = Number(match[3]);
  const a = match[4] !== undefined ? Number(match[4]) : 1;
  if (
    !Number.isFinite(r) ||
    !Number.isFinite(g) ||
    !Number.isFinite(b) ||
    !Number.isFinite(a)
  ) {
    return null;
  }
  return [r, g, b, a];
}

function blendColorAt(from: string, to: string, t: number): string {
  const a = parseRgba(from);
  const b = parseRgba(to);
  if (!a || !b) {
    return t >= 0.5 ? to : from;
  }
  const clamped = Math.max(0, Math.min(1, t));
  const r = Math.round(a[0] + (b[0] - a[0]) * clamped);
  const g = Math.round(a[1] + (b[1] - a[1]) * clamped);
  const bl = Math.round(a[2] + (b[2] - a[2]) * clamped);
  const alpha = Number((a[3] + (b[3] - a[3]) * clamped).toFixed(3));
  return alpha >= 0.999
    ? `rgb(${r}, ${g}, ${bl})`
    : `rgba(${r}, ${g}, ${bl}, ${alpha})`;
}

function blendPalettes(
  from: ThemeColorPalette,
  to: ThemeColorPalette,
  t: number,
): ThemeColorPalette {
  return {
    bgCanvas: blendColorAt(from.bgCanvas, to.bgCanvas, t),
    bgSurface: blendColorAt(from.bgSurface, to.bgSurface, t),
    bgElevated: blendColorAt(from.bgElevated, to.bgElevated, t),
    bgTonal: blendColorAt(from.bgTonal, to.bgTonal, t),
    inkPrimary: blendColorAt(from.inkPrimary, to.inkPrimary, t),
    inkSecondary: blendColorAt(from.inkSecondary, to.inkSecondary, t),
    inkMuted: blendColorAt(from.inkMuted, to.inkMuted, t),
    borderSubtle: blendColorAt(from.borderSubtle, to.borderSubtle, t),
    borderFocus: blendColorAt(from.borderFocus, to.borderFocus, t),
    accentPrimary: blendColorAt(from.accentPrimary, to.accentPrimary, t),
    accentInk: blendColorAt(from.accentInk, to.accentInk, t),
    accentSoft: blendColorAt(from.accentSoft, to.accentSoft, t),
  };
}

export function AnimatedThemeProvider({
  theme,
  children,
}: {
  readonly theme: AppTheme;
  readonly children: React.ReactNode;
}) {
  const initialPalette = useMemo(() => flattenThemeColors(theme), [theme]);
  const fromPalette = useSharedValue<ThemeColorPalette>(initialPalette);
  const toPalette = useSharedValue<ThemeColorPalette>(initialPalette);
  const targetThemeId = useSharedValue<string>(theme.id);
  const progress = useSharedValue(1);

  useLayoutEffect(() => {
    if (targetThemeId.get() === theme.id) {
      return;
    }
    const currentT = progress.get();
    cancelAnimation(progress);

    const snapshot =
      currentT < 0.999
        ? blendPalettes(fromPalette.get(), toPalette.get(), currentT)
        : toPalette.get();

    fromPalette.set(snapshot);
    toPalette.set(flattenThemeColors(theme));
    targetThemeId.set(theme.id);
    progress.set(0);
    progress.set(
      withTiming(1, { duration: THEME_TRANSITION_DURATION_MS }),
    );
  }, [theme, fromPalette, toPalette, targetThemeId, progress]);

  const bgCanvas = useDerivedValue(() =>
    interpolateColor(
      progress.get(),
      [0, 1],
      [fromPalette.get().bgCanvas, toPalette.get().bgCanvas],
    ),
  );
  const bgSurface = useDerivedValue(() =>
    interpolateColor(
      progress.get(),
      [0, 1],
      [fromPalette.get().bgSurface, toPalette.get().bgSurface],
    ),
  );
  const bgElevated = useDerivedValue(() =>
    interpolateColor(
      progress.get(),
      [0, 1],
      [fromPalette.get().bgElevated, toPalette.get().bgElevated],
    ),
  );
  const bgTonal = useDerivedValue(() =>
    interpolateColor(
      progress.get(),
      [0, 1],
      [fromPalette.get().bgTonal, toPalette.get().bgTonal],
    ),
  );
  const inkPrimary = useDerivedValue(() =>
    interpolateColor(
      progress.get(),
      [0, 1],
      [fromPalette.get().inkPrimary, toPalette.get().inkPrimary],
    ),
  );
  const inkSecondary = useDerivedValue(() =>
    interpolateColor(
      progress.get(),
      [0, 1],
      [fromPalette.get().inkSecondary, toPalette.get().inkSecondary],
    ),
  );
  const inkMuted = useDerivedValue(() =>
    interpolateColor(
      progress.get(),
      [0, 1],
      [fromPalette.get().inkMuted, toPalette.get().inkMuted],
    ),
  );
  const borderSubtle = useDerivedValue(() =>
    interpolateColor(
      progress.get(),
      [0, 1],
      [fromPalette.get().borderSubtle, toPalette.get().borderSubtle],
    ),
  );
  const borderFocus = useDerivedValue(() =>
    interpolateColor(
      progress.get(),
      [0, 1],
      [fromPalette.get().borderFocus, toPalette.get().borderFocus],
    ),
  );
  const accentPrimary = useDerivedValue(() =>
    interpolateColor(
      progress.get(),
      [0, 1],
      [fromPalette.get().accentPrimary, toPalette.get().accentPrimary],
    ),
  );
  const accentInk = useDerivedValue(() =>
    interpolateColor(
      progress.get(),
      [0, 1],
      [fromPalette.get().accentInk, toPalette.get().accentInk],
    ),
  );
  const accentSoft = useDerivedValue(() =>
    interpolateColor(
      progress.get(),
      [0, 1],
      [fromPalette.get().accentSoft, toPalette.get().accentSoft],
    ),
  );

  const colors = useMemo<AnimatedThemeColorMap>(
    () => ({
      bgCanvas,
      bgSurface,
      bgElevated,
      bgTonal,
      inkPrimary,
      inkSecondary,
      inkMuted,
      borderSubtle,
      borderFocus,
      accentPrimary,
      accentInk,
      accentSoft,
    }),
    [
      bgCanvas,
      bgSurface,
      bgElevated,
      bgTonal,
      inkPrimary,
      inkSecondary,
      inkMuted,
      borderSubtle,
      borderFocus,
      accentPrimary,
      accentInk,
      accentSoft,
    ],
  );

  const value = useMemo<AnimatedThemeContextValue>(
    () => ({
      theme,
      progress,
      colors,
    }),
    [theme, progress, colors],
  );

  return (
    <AnimatedThemeContext.Provider value={value}>
      {children}
    </AnimatedThemeContext.Provider>
  );
}

export function useAnimatedTheme(): AnimatedThemeContextValue | null {
  return useContext(AnimatedThemeContext);
}
