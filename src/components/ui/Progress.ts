import { Native } from "@effect/ui-native";
import {
  type AppTheme,
  layout,
  makeTypography,
  THEMES,
} from "../../theme/themes";

export interface M3ProgressOptions {
  readonly progress: number;
  readonly label?: string | undefined;
  readonly showPercentage?: boolean | undefined;
  readonly color?: string | undefined;
  readonly height?: number | undefined;
  readonly theme?: AppTheme | undefined;
}

export function m3ProgressBar<Msg>(
  h: Native.H<Msg>,
  options: M3ProgressOptions,
) {
  const theme = options.theme ?? THEMES.charcoal;
  const typo = makeTypography(theme);
  const clamped = Math.min(100, Math.max(0, Math.round(options.progress)));
  const showPercentage = options.showPercentage ?? true;
  const fillColor = options.color ?? theme.colors.accent.primary;
  const height = options.height ?? 8;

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
                      ...typo.bodyFileName,
                      color: theme.colors.ink.secondary,
                      flex: 1,
                    })
                    .prop("numberOfLines", 1)
                    .prop("ellipsizeMode", "middle")
                    .children(options.label)
                : h.view,
              showPercentage
                ? h.text
                    .style({
                      ...typo.monoMeta,
                      color: theme.colors.accent.primary,
                      fontWeight: "700",
                    })
                    .children(`${clamped}%`)
                : null,
            )
        : null,
      h.view
        .style({
          width: "100%",
          height,
          borderRadius: layout.radiusPill,
          backgroundColor: theme.colors.bg.elevated,
          overflow: "hidden",
        })
        .children(
          h.view.style({
            height: "100%",
            width: `${clamped}%`,
            borderRadius: layout.radiusPill,
            backgroundColor: fillColor,
          }),
        ),
    );
}
