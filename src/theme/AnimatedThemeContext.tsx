import React, {
  createContext,
  useContext,
  useLayoutEffect,
  useMemo,
} from "react";
import { type SharedValue, useSharedValue } from "react-native-reanimated";
import {
  type AppTheme,
  flattenThemeColors,
  type ThemeColorToken,
} from "./themes";

export const THEME_TRANSITION_DURATION_MS = 0;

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

/**
 * Provides theme color SharedValues that snap synchronously in 1 frame
 * when the active theme changes, avoiding multi-frame color interpolation loops.
 */
export function AnimatedThemeProvider({
  theme,
  children,
}: {
  readonly theme: AppTheme;
  readonly children: React.ReactNode;
}) {
  const initialPalette = useMemo(() => flattenThemeColors(theme), []); // eslint-disable-line react-hooks/exhaustive-deps
  const targetThemeId = useSharedValue<string>(theme.id);
  const progress = useSharedValue(1);

  const bgCanvas = useSharedValue(initialPalette.bgCanvas);
  const bgSurface = useSharedValue(initialPalette.bgSurface);
  const bgElevated = useSharedValue(initialPalette.bgElevated);
  const bgTonal = useSharedValue(initialPalette.bgTonal);
  const inkPrimary = useSharedValue(initialPalette.inkPrimary);
  const inkSecondary = useSharedValue(initialPalette.inkSecondary);
  const inkMuted = useSharedValue(initialPalette.inkMuted);
  const borderSubtle = useSharedValue(initialPalette.borderSubtle);
  const borderFocus = useSharedValue(initialPalette.borderFocus);
  const accentPrimary = useSharedValue(initialPalette.accentPrimary);
  const accentInk = useSharedValue(initialPalette.accentInk);
  const accentSoft = useSharedValue(initialPalette.accentSoft);

  useLayoutEffect(() => {
    if (targetThemeId.get() === theme.id) {
      return;
    }
    const nextPalette = flattenThemeColors(theme);
    targetThemeId.set(theme.id);
    progress.set(1);
    bgCanvas.set(nextPalette.bgCanvas);
    bgSurface.set(nextPalette.bgSurface);
    bgElevated.set(nextPalette.bgElevated);
    bgTonal.set(nextPalette.bgTonal);
    inkPrimary.set(nextPalette.inkPrimary);
    inkSecondary.set(nextPalette.inkSecondary);
    inkMuted.set(nextPalette.inkMuted);
    borderSubtle.set(nextPalette.borderSubtle);
    borderFocus.set(nextPalette.borderFocus);
    accentPrimary.set(nextPalette.accentPrimary);
    accentInk.set(nextPalette.accentInk);
    accentSoft.set(nextPalette.accentSoft);
  }, [
    theme,
    targetThemeId,
    progress,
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
  ]);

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
