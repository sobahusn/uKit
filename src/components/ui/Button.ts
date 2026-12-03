import { Native } from "@effect/ui-native";
import type * as View from "effect/ui/View";
import {
  type AppTheme,
  layout,
  m3Elevation,
  makeTypography,
  THEMES,
} from "../../theme/themes";
import { type UkitIconName, ukitIcon } from "./Icon";

export type ButtonVariant = "filled" | "tonal" | "outlined" | "danger" | "ghost";

export interface M3ButtonOptions<Msg> {
  readonly label: string;
  readonly onPress: View.Handler<Msg, Native.PressPayload>;
  readonly variant?: ButtonVariant | undefined;
  readonly disabled?: boolean | undefined;
  readonly icon?: UkitIconName | undefined;
  readonly fullWidth?: boolean | undefined;
  readonly theme?: AppTheme | undefined;
  readonly style?: Native.ViewStyle | undefined;
}

export function m3Button<Msg>(
  h: Native.H<Msg>,
  options: M3ButtonOptions<Msg>,
) {
  const theme = options.theme ?? THEMES.charcoal;
  const variant = options.variant ?? "filled";
  const disabled = options.disabled ?? false;
  const fullWidth = options.fullWidth ?? false;
  const typo = makeTypography(theme);

  const backgroundColor =
    variant === "filled"
      ? theme.colors.accent.primary
      : variant === "tonal"
        ? theme.colors.accent.soft
        : variant === "danger"
          ? theme.colors.status.dangerSoft
          : variant === "outlined"
            ? theme.colors.bg.surface
            : "transparent";

  const borderColor =
    variant === "outlined"
      ? theme.colors.border.subtle
      : variant === "danger"
        ? theme.colors.status.danger
        : "transparent";

  const textColor =
    variant === "filled"
      ? theme.colors.accent.ink
      : variant === "tonal"
        ? theme.colors.accent.primary
        : variant === "danger"
          ? theme.colors.status.danger
          : variant === "ghost"
            ? theme.colors.ink.secondary
            : theme.colors.ink.primary;

  const baseStyle: Native.ViewStyle = {
    minHeight: layout.minTouchTarget,
    minWidth: layout.minTouchTarget,
    borderRadius: layout.radiusLg,
    overflow: "hidden",
    borderWidth:
      variant === "outlined" || variant === "danger" ? layout.borderWidth : 0,
    borderColor,
    backgroundColor,
    paddingHorizontal: 16,
    paddingVertical: 11,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    ...(fullWidth ? { width: "100%" } : {}),
    ...(variant === "filled" && !disabled ? m3Elevation(theme, 2) : {}),
    ...(disabled ? { opacity: 0.45 } : {}),
    ...options.style,
  };

  const view = h.view
    .style(baseStyle)
    .prop("role", "button")
    .prop("accessibilityLabel", options.label)
    .prop("accessibilityState", { disabled });

  const interactive = disabled ? view : view.on("press", options.onPress);

  return interactive.children(
    options.icon !== undefined
      ? ukitIcon(h, {
          name: options.icon,
          size: 18,
          color: textColor,
          strokeWidth: 2,
        })
      : null,
    h.text
      .style({
        ...typo.tileLabel,
        fontSize: 14,
        fontWeight: "600",
        color: textColor,
      })
      .children(options.label),
  );
}
