import { Native } from "@effect/ui-native";
import { colors, layout, typography } from "../../theme/tokens";

export interface BrutalistProgressOptions {
  readonly progress: number;
  readonly label?: string | undefined;
  readonly showPercentage?: boolean | undefined;
  readonly color?: string | undefined;
  readonly height?: number | undefined;
}

export function brutalistProgressBar<Msg>(
  h: Native.H<Msg>,
  options: BrutalistProgressOptions,
) {
  const clamped = Math.min(100, Math.max(0, Math.round(options.progress)));
  const showPercentage = options.showPercentage ?? true;
  const fillColor = options.color ?? colors.accent.primary;
  const height = options.height ?? 10;

  return h.view
    .style({ width: "100%", gap: 8 })
    .children(
      options.label !== undefined || showPercentage
        ? h.view
            .style({
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 12,
            })
            .children(
              options.label !== undefined
                ? h.text
                    .style({
                      ...typography.bodyFileName,
                      color: colors.ink.secondary,
                      flex: 1,
                    })
                    .prop("numberOfLines", 1)
                    .prop("ellipsizeMode", "middle")
                    .children(options.label)
                : h.view,
              showPercentage
                ? h.text
                    .style({
                      ...typography.monoMeta,
                      color: colors.accent.primary,
                      fontWeight: "700",
                    })
                    .children(`[ ${clamped}% ]`)
                : null,
            )
        : null,
      h.view
        .style({
          width: "100%",
          height,
          borderRadius: layout.radiusSm,
          borderWidth: 1.5,
          borderColor: colors.border.hard,
          backgroundColor: colors.bg.elevated,
          overflow: "hidden",
        })
        .children(
          h.view.style({
            height: "100%",
            width: `${clamped}%`,
            backgroundColor: fillColor,
          }),
        ),
    );
}
