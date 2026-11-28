import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { colors, layout, typography } from "../../theme/tokens";

export interface ActionPillProps {
  readonly label: string;
  readonly active?: boolean | undefined;
  readonly onPress: () => void;
  readonly icon?: React.ReactNode | undefined;
  readonly compact?: boolean | undefined;
}

export function ActionPill({
  label,
  active = false,
  onPress,
  icon,
  compact = false,
}: ActionPillProps) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      style={({ pressed }) => [
        styles.pill,
        compact && styles.compact,
        active ? styles.active : styles.inactive,
        pressed && styles.pressed,
      ]}
    >
      {icon !== undefined ? <View style={styles.icon}>{icon}</View> : null}
      <Text
        style={[
          styles.label,
          active ? styles.activeLabel : styles.inactiveLabel,
        ]}
      >
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  pill: {
    minHeight: layout.minTouchTarget,
    minWidth: layout.minTouchTarget,
    borderRadius: layout.pillRadius,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderWidth: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  compact: {
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  active: {
    backgroundColor: colors.bg.elevated,
    borderColor: colors.accent.primary,
  },
  inactive: {
    backgroundColor: colors.bg.surface,
    borderColor: colors.border.subtle,
  },
  pressed: {
    opacity: 0.8,
  },
  icon: {
    alignItems: "center",
    justifyContent: "center",
  },
  label: {
    ...typography.sectionLabel,
    fontSize: 14,
  },
  activeLabel: {
    color: colors.accent.primary,
    fontWeight: "600",
  },
  inactiveLabel: {
    color: colors.text.primary,
  },
});
