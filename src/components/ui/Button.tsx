import React from "react";
import {
  Pressable,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import { colors, layout, typography } from "../../theme/tokens";

export type ButtonVariant = "primary" | "secondary" | "ghost" | "danger";

export interface UkitButtonProps {
  readonly label: string;
  readonly onPress: () => void;
  readonly variant?: ButtonVariant | undefined;
  readonly disabled?: boolean | undefined;
  readonly icon?: React.ReactNode | undefined;
  readonly fullWidth?: boolean | undefined;
  readonly style?: StyleProp<ViewStyle> | undefined;
  readonly accessibilityLabel?: string | undefined;
}

export function UkitButton({
  label,
  onPress,
  variant = "primary",
  disabled = false,
  icon,
  fullWidth = false,
  style,
  accessibilityLabel,
}: UkitButtonProps) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled }}
      style={({ pressed }) => [
        styles.base,
        variantStyles[variant],
        fullWidth && styles.fullWidth,
        pressed && !disabled && styles.pressed,
        disabled && styles.disabled,
        style,
      ]}
    >
      {icon !== undefined ? <View style={styles.iconSlot}>{icon}</View> : null}
      <Text style={[styles.labelBase, labelVariantStyles[variant]]}>
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    minHeight: layout.minTouchTarget,
    minWidth: layout.minTouchTarget,
    borderRadius: layout.pillRadius,
    paddingHorizontal: 16,
    paddingVertical: 10,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  fullWidth: {
    width: "100%",
  },
  pressed: {
    opacity: 0.82,
  },
  disabled: {
    opacity: 0.45,
  },
  iconSlot: {
    alignItems: "center",
    justifyContent: "center",
  },
  labelBase: {
    ...typography.sectionLabel,
    fontWeight: "600",
  },
});

const variantStyles = StyleSheet.create({
  primary: {
    backgroundColor: colors.accent.primary,
  },
  secondary: {
    backgroundColor: colors.bg.elevated,
    borderWidth: 1,
    borderColor: colors.border.subtle,
  },
  ghost: {
    backgroundColor: "transparent",
  },
  danger: {
    backgroundColor: "rgba(248, 113, 113, 0.12)",
    borderWidth: 1,
    borderColor: "rgba(248, 113, 113, 0.35)",
  },
});

const labelVariantStyles = StyleSheet.create({
  primary: {
    color: colors.bg.canvas,
    fontWeight: "700",
  },
  secondary: {
    color: colors.text.primary,
  },
  ghost: {
    color: colors.text.secondary,
  },
  danger: {
    color: colors.status.danger,
  },
});
