import { Native } from "@effect/ui-native";
import type * as View from "@effect/ui/View";
import {
  type AppTheme,
  layout,
  makeTypography,
  THEMES,
} from "../../theme/themes";
import { type UkitIconName, ukitIcon } from "./Icon";

export interface M3ChipOptions<Msg> {
  readonly label: string;
  readonly active?: boolean | undefined;
  readonly onPress: View.Handler<Msg, Native.PressPayload>;
  readonly icon?: UkitIconName | undefined;
  readonly compact?: boolean | undefined;
  readonly theme?: AppTheme | undefined;
}

export function m3Chip<Msg>(h: Native.H<Msg>, options: M3ChipOptions<Msg>) {
  const theme = options.theme ?? THEMES.charcoal;
  const active = options.active ?? false;
  const compact = options.compact ?? false;

  const backgroundColor = active
    ? theme.colors.accent.soft
    : theme.colors.bg.surface;
  const borderColor = active
    ? theme.colors.accent.primary
    : theme.colors.border.subtle;
  const textColor = active
    ? theme.colors.accent.primary
    : theme.colors.ink.primary;
  const typo = makeTypography(theme);

  return h.view
    .style({
      minHeight: compact ? 36 : layout.minTouchTarget,
      minWidth: layout.minTouchTarget,
      borderRadius: layout.radiusPill,
      borderWidth: layout.borderWidth,
      borderColor,
      backgroundColor,
      paddingHorizontal: compact ? 12 : 16,
      paddingVertical: compact ? 7 : 10,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 6,
    })
    .prop("role", "button")
    .prop("accessibilityState", { selected: active })
    .on("press", options.onPress)
    .children(
      options.icon !== undefined
        ? ukitIcon(h, {
            name: options.icon,
            size: 15,
            color: textColor,
            strokeWidth: 2,
          })
        : null,
      h.text
        .style({
          ...typo.bodyFileName,
          fontSize: compact ? 12.5 : 13.5,
          fontWeight: active ? "600" : "500",
          color: textColor,
        })
        .children(options.label),
    );
}
