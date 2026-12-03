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

const shimmerProgressElement = Native.defineView(
  () =>
    new Native.Element<never, never, object, "ukit-shimmer-progress">(
      "ukit-shimmer-progress",
    ),
  { viewName: "RCTView" },
);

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
      (
        shimmerProgressElement as Native.Element<
          Msg,
          never,
          object,
          "ukit-shimmer-progress"
        >
      )
        .prop("progress", clamped)
        .prop("color", fillColor)
        .prop("trackColor", theme.colors.bg.elevated)
        .prop("height", height)
        .style({
          width: "100%",
          height,
          borderRadius: layout.radiusPill,
          overflow: "hidden",
        }),
    );
}
