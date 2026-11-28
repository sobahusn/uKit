import { Native } from "@effect/ui-native";
import type * as View from "@effect/ui/View";
import { colors, layout, typography } from "../../theme/tokens";
import { type UkitIconName, ukitIcon } from "./Icon";

export interface BrutalistPillOptions<Msg> {
  readonly label: string;
  readonly active?: boolean | undefined;
  readonly onPress: View.Handler<Msg, Native.PressPayload>;
  readonly icon?: UkitIconName | undefined;
  readonly compact?: boolean | undefined;
}

export function brutalistPill<Msg>(
  h: Native.H<Msg>,
  options: BrutalistPillOptions<Msg>,
) {
  const active = options.active ?? false;
  const compact = options.compact ?? false;

  const textColor = active ? colors.accent.ink : colors.ink.primary;

  return h.view
    .style({
      minHeight: layout.minTouchTarget,
      minWidth: layout.minTouchTarget,
      borderRadius: layout.radiusSm,
      borderWidth: layout.borderWidth,
      borderColor: active ? colors.border.hard : colors.border.muted,
      backgroundColor: active ? colors.accent.primary : colors.bg.surface,
      paddingHorizontal: compact ? 10 : 14,
      paddingVertical: compact ? 8 : 10,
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
          ...typography.monoMeta,
          fontSize: compact ? 11 : 12,
          fontWeight: "700",
          color: textColor,
        })
        .children(options.label),
    );
}
