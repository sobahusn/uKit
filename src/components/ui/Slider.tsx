import React, { useCallback, useRef, useState } from "react";
import {
  type GestureResponderEvent,
  type LayoutChangeEvent,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { colors, layout, typography } from "../../theme/tokens";
import { ActionPill } from "./ActionPill";

export interface SliderPreset {
  readonly label: string;
  readonly value: number;
}

export interface QualitySliderProps {
  readonly value: number;
  readonly min?: number | undefined;
  readonly max?: number | undefined;
  readonly step?: number | undefined;
  readonly label?: string | undefined;
  readonly presets?: readonly SliderPreset[] | undefined;
  readonly onChange: (value: number) => void;
}

export function QualitySlider({
  value,
  min = 10,
  max = 95,
  step = 1,
  label = "Kualitas Kompresi",
  presets,
  onChange,
}: QualitySliderProps) {
  const [trackWidth, setTrackWidth] = useState(0);
  const trackOriginXRef = useRef(0);

  const clampAndSnap = useCallback(
    (raw: number) => {
      const clamped = Math.min(max, Math.max(min, raw));
      const snapped = Math.round((clamped - min) / step) * step + min;
      return Math.min(max, Math.max(min, snapped));
    },
    [max, min, step],
  );

  const updateFromLocalX = useCallback(
    (localX: number) => {
      if (trackWidth <= 0) return;
      const ratio = localX / trackWidth;
      onChange(clampAndSnap(min + ratio * (max - min)));
    },
    [clampAndSnap, max, min, onChange, trackWidth],
  );

  const handleGrant = (event: GestureResponderEvent) => {
    const { locationX, pageX } = event.nativeEvent;
    trackOriginXRef.current = pageX - locationX;
    updateFromLocalX(locationX);
  };

  const handleMove = (event: GestureResponderEvent) => {
    const localX = event.nativeEvent.pageX - trackOriginXRef.current;
    updateFromLocalX(localX);
  };

  const handleLayout = (event: LayoutChangeEvent) => {
    setTrackWidth(event.nativeEvent.layout.width);
  };

  const ratio = max > min ? (value - min) / (max - min) : 0;
  const clampedRatio = Math.min(1, Math.max(0, ratio));

  return (
    <View style={styles.container}>
      <View style={styles.headerRow}>
        <Text style={styles.label}>{label}</Text>
        <Text style={styles.valueText}>{value}%</Text>
      </View>

      <View
        onLayout={handleLayout}
        onStartShouldSetResponder={() => true}
        onMoveShouldSetResponder={() => true}
        onResponderGrant={handleGrant}
        onResponderMove={handleMove}
        style={styles.touchArea}
      >
        <View style={styles.track}>
          <View
            style={[styles.fill, { width: `${clampedRatio * 100}%` }]}
          />
        </View>
        <View
          style={[
            styles.thumb,
            {
              left: trackWidth > 0 ? clampedRatio * trackWidth - 11 : 0,
            },
          ]}
        />
      </View>

      {presets && presets.length > 0 ? (
        <View style={styles.presetsRow}>
          {presets.map((preset) => (
            <ActionPill
              key={preset.value}
              label={preset.label}
              active={value === preset.value}
              compact
              onPress={() => onChange(preset.value)}
            />
          ))}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: 10,
  },
  headerRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  label: {
    ...typography.sectionLabel,
    color: colors.text.primary,
  },
  valueText: {
    ...typography.monoMeta,
    fontSize: 14,
    fontWeight: "600",
    color: colors.accent.primary,
  },
  touchArea: {
    height: layout.minTouchTarget,
    justifyContent: "center",
    position: "relative",
  },
  track: {
    height: 6,
    borderRadius: 3,
    backgroundColor: colors.bg.elevated,
    overflow: "hidden",
  },
  fill: {
    height: "100%",
    backgroundColor: colors.accent.primary,
  },
  thumb: {
    position: "absolute",
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: colors.accent.primary,
    borderWidth: 2,
    borderColor: colors.bg.canvas,
  },
  presetsRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
});
