import { Native } from "@effect/ui-native";
import {
  type AppTheme,
  layout,
  makeTypography,
  THEMES,
} from "../../theme/themes";
import { m3Chip } from "./ActionPill";

export interface QualityPreset {
  readonly label: string;
  readonly value: number;
}

export const DEFAULT_QUALITY_PRESETS: readonly QualityPreset[] = [
  { label: "Compact 40%", value: 40 },
  { label: "Balanced 70%", value: 70 },
  { label: "High 85%", value: 85 },
];

export interface M3QualityControlOptions<Msg> {
  readonly value: number;
  readonly min?: number | undefined;
  readonly max?: number | undefined;
  readonly step?: number | undefined;
  readonly label?: string | undefined;
  readonly unit?: string | undefined;
  readonly presets?: readonly QualityPreset[] | undefined;
  readonly theme?: AppTheme | undefined;
  readonly onChange: (nextValue: number) => Msg;
}

export function m3QualityControl<Msg>(
  h: Native.H<Msg>,
  options: M3QualityControlOptions<Msg>,
) {
  const theme = options.theme ?? THEMES.charcoal;
  const typo = makeTypography(theme);
  const min = options.min ?? 10;
  const max = options.max ?? 95;
  const step = options.step ?? 5;
  const unit = options.unit ?? "%";
  const presets = options.presets ?? DEFAULT_QUALITY_PRESETS;
  const clamped = Math.min(max, Math.max(min, options.value));
  const ratio = max > min ? ((clamped - min) / (max - min)) * 100 : 0;

  return h.view
    .style({ gap: 12 })
    .children(
      h.view
        .style({
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
        })
        .children(
          h.text
            .style({ ...typo.tileLabel, fontSize: 14 })
            .children(options.label ?? "Compression Quality"),
          h.text
            .style({
              ...typo.monoMeta,
              fontSize: 13,
              fontWeight: "700",
              color: theme.colors.accent.primary,
            })
            .children(`${clamped}${unit}`),
        ),
      h.view
        .style({
          flexDirection: "row",
          flexWrap: "wrap",
          gap: 8,
        })
        .children(
          ...presets.map((preset) =>
            m3Chip(h, {
              label: preset.label,
              active: clamped === preset.value,
              compact: true,
              theme,
              onPress: options.onChange(preset.value),
            }),
          ),
        ),
      h.view
        .style({
          flexDirection: "row",
          alignItems: "center",
          gap: 10,
        })
        .children(
          m3Chip(h, {
            label: `-${step}${unit}`,
            compact: true,
            theme,
            onPress: options.onChange(Math.max(min, clamped - step)),
          }),
          h.view
            .style({
              flex: 1,
              height: 8,
              borderRadius: layout.radiusPill,
              backgroundColor: theme.colors.bg.elevated,
              overflow: "hidden",
            })
            .children(
              h.view.style({
                height: "100%",
                width: `${Math.max(0, Math.min(100, ratio))}%`,
                borderRadius: layout.radiusPill,
                backgroundColor: theme.colors.accent.primary,
              }),
            ),
          m3Chip(h, {
            label: `+${step}${unit}`,
            compact: true,
            theme,
            onPress: options.onChange(Math.min(max, clamped + step)),
          }),
        ),
    );
}
