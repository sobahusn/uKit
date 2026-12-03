import { Native } from "@effect/ui-native";
import { type AppTheme, layout, m3Elevation, THEMES } from "../../theme/themes";

export type CardTone = "surface" | "elevated" | "tonal";

export interface M3CardOptions {
  readonly theme?: AppTheme | undefined;
  readonly tone?: CardTone | undefined;
  readonly radius?: number | undefined;
  readonly padding?: number | undefined;
  readonly outlined?: boolean | undefined;
  readonly style?: Native.ViewStyle | undefined;
}

export function m3Card<Msg, R = never>(
  h: Native.H<Msg>,
  options: M3CardOptions,
  ...children: readonly Native.NoTextInput<Msg, R>[]
) {
  const theme = options.theme ?? THEMES.charcoal;
  const tone = options.tone ?? "surface";
  const backgroundColor =
    tone === "tonal"
      ? theme.colors.bg.tonal
      : tone === "elevated"
        ? theme.colors.bg.elevated
        : theme.colors.bg.surface;

  const subtleBorderColor = theme.isLight
    ? "rgba(0, 0, 0, 0.08)"
    : "rgba(255, 255, 255, 0.08)";

  const baseStyle: Native.ViewStyle = {
    backgroundColor,
    borderRadius: options.radius ?? layout.radiusLg,
    overflow: "hidden",
    padding: options.padding ?? 16,
    borderWidth: options.outlined === false ? 0 : layout.borderWidth,
    borderColor: subtleBorderColor,
    ...m3Elevation(theme, 1),
    ...options.style,
  };

  return h.view.style(baseStyle).children(...children);
}
