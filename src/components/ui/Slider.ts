import { Native } from "@effect/ui-native";
import { colors, layout, typography } from "../../theme/tokens";
import { brutalistPill } from "./ActionPill";

export interface QualityPreset {
  readonly label: string;
  readonly value: number;
}

export const DEFAULT_QUALITY_PRESETS: readonly QualityPreset[] = [
  { label: "[40% COMPACT]", value: 40 },
  { label: "[70% BALANCED]", value: 70 },
  { label: "[85% SHARP]", value: 85 },
];

export interface BrutalistQualityControlOptions<Msg> {
  readonly value: number;
  readonly min?: number | undefined;
  readonly max?: number | undefined;
  readonly step?: number | undefined;
  readonly label?: string | undefined;
  readonly presets?: readonly QualityPreset[] | undefined;
  readonly onChange: (nextValue: number) => Msg;
}

export function brutalistQualityControl<Msg>(
  h: Native.H<Msg>,
  options: BrutalistQualityControlOptions<Msg>,
) {
  const min = options.min ?? 10;
  const max = options.max ?? 95;
  const step = options.step ?? 5;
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
            .style({ ...typography.tileLabel })
            .children(options.label ?? "Compression Quality"),
          h.text
            .style({
              ...typography.monoMeta,
              fontSize: 13,
              fontWeight: "700",
              color: colors.accent.primary,
            })
            .children(`[ ${clamped}% ]`),
        ),
      // Segmented presets
      h.view
        .style({
          flexDirection: "row",
          flexWrap: "wrap",
          gap: 8,
        })
        .children(
          ...presets.map((preset) =>
            brutalistPill(h, {
              label: preset.label,
              active: clamped === preset.value,
              compact: true,
              onPress: options.onChange(preset.value),
            }),
          ),
        ),
      // Brutalist numeric stepper + meter bar
      h.view
        .style({
          flexDirection: "row",
          alignItems: "center",
          gap: 10,
        })
        .children(
          brutalistPill(h, {
            label: `-${step}%`,
            compact: true,
            onPress: options.onChange(Math.max(min, clamped - step)),
          }),
          h.view
            .style({
              flex: 1,
              height: 12,
              borderRadius: layout.radiusSm,
              borderWidth: 1.5,
              borderColor: colors.border.hard,
              backgroundColor: colors.bg.elevated,
              overflow: "hidden",
            })
            .children(
              h.view.style({
                height: "100%",
                width: `${ratio}%`,
                backgroundColor: colors.accent.primary,
              }),
            ),
          brutalistPill(h, {
            label: `+${step}%`,
            compact: true,
            onPress: options.onChange(Math.min(max, clamped + step)),
          }),
        ),
    );
}
