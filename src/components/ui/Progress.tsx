import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { colors, typography } from "../../theme/tokens";

export interface ProgressBarProps {
  readonly progress: number;
  readonly label?: string | undefined;
  readonly showPercentage?: boolean | undefined;
  readonly color?: string | undefined;
  readonly height?: number | undefined;
}

export function ProgressBar({
  progress,
  label,
  showPercentage = true,
  color = colors.accent.primary,
  height = 6,
}: ProgressBarProps) {
  const clamped = Math.min(100, Math.max(0, Math.round(progress)));

  return (
    <View style={styles.container}>
      {label !== undefined || showPercentage ? (
        <View style={styles.headerRow}>
          {label !== undefined ? (
            <Text style={styles.label} numberOfLines={1} ellipsizeMode="middle">
              {label}
            </Text>
          ) : (
            <View />
          )}
          {showPercentage ? (
            <Text style={styles.percent}>{clamped}%</Text>
          ) : null}
        </View>
      ) : null}
      <View
        style={[
          styles.track,
          { height, borderRadius: Math.ceil(height / 2) },
        ]}
      >
        <View
          style={[
            styles.fill,
            {
              width: `${clamped}%`,
              backgroundColor: color,
              borderRadius: Math.ceil(height / 2),
            },
          ]}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    width: "100%",
    gap: 8,
  },
  headerRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },
  label: {
    ...typography.bodyFileName,
    color: colors.text.secondary,
    flex: 1,
  },
  percent: {
    ...typography.monoMeta,
    color: colors.accent.primary,
    fontWeight: "600",
  },
  track: {
    width: "100%",
    backgroundColor: colors.bg.elevated,
    overflow: "hidden",
  },
  fill: {
    height: "100%",
  },
});
