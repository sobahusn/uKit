import { Native } from "@effect/ui-native";
import type * as View from "@effect/ui/View";
import {
  colors,
  ctaShadow,
  hardShadow,
  layout,
  typography,
} from "../../theme/tokens";
import { type UkitIconName, ukitIcon } from "./Icon";

export type ButtonVariant = "primary" | "secondary" | "ghost" | "danger";

export interface BrutalistButtonOptions<Msg> {
  readonly label: string;
  readonly onPress: View.Handler<Msg, Native.PressPayload>;
  readonly variant?: ButtonVariant | undefined;
  readonly disabled?: boolean | undefined;
  readonly icon?: UkitIconName | undefined;
  readonly fullWidth?: boolean | undefined;
  readonly shadow?: boolean | undefined;
  readonly style?: Native.ViewStyle | undefined;
}

export function brutalistButton<Msg>(
  h: Native.H<Msg>,
  options: BrutalistButtonOptions<Msg>,
) {
  const variant = options.variant ?? "primary";
  const disabled = options.disabled ?? false;
  const fullWidth = options.fullWidth ?? false;
  const useShadow = options.shadow ?? variant === "primary";

  const backgroundColor =
    variant === "primary"
      ? colors.accent.primary
      : variant === "secondary"
        ? colors.bg.surface
        : variant === "danger"
          ? colors.bg.surface
          : "transparent";

  const borderColor =
    variant === "danger"
      ? colors.status.danger
      : variant === "ghost"
        ? colors.border.muted
        : colors.border.hard;

  const textColor =
    variant === "primary"
      ? colors.accent.ink
      : variant === "danger"
        ? colors.status.danger
        : variant === "ghost"
          ? colors.ink.secondary
          : colors.ink.primary;

  const baseStyle: Native.ViewStyle = {
    minHeight: layout.minTouchTarget,
    minWidth: layout.minTouchTarget,
    borderRadius: layout.radiusSm,
    borderWidth: variant === "primary" ? layout.thickBorderWidth : layout.borderWidth,
    borderColor,
    backgroundColor,
    paddingHorizontal: 14,
    paddingVertical: 10,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    ...(fullWidth ? { width: "100%" } : {}),
    ...(useShadow && !disabled
      ? variant === "primary"
        ? ctaShadow
        : hardShadow
      : {}),
    ...(disabled ? { opacity: 0.45 } : {}),
    ...options.style,
  };

  const view = h.view
    .style(baseStyle)
    .prop("role", "button")
    .prop("accessibilityLabel", options.label)
    .prop("accessibilityState", { disabled });

  const interactive = disabled
    ? view
    : view.on("press", options.onPress);

  return interactive.children(
    options.icon !== undefined
      ? ukitIcon(h, {
          name: options.icon,
          size: 17,
          color: textColor,
          strokeWidth: 2,
        })
      : null,
    h.text
      .style({
        ...typography.tileLabel,
        color: textColor,
        fontWeight: variant === "primary" ? "700" : "600",
        letterSpacing: variant === "primary" ? 0.5 : 0.2,
      })
      .children(options.label),
  );
}
