import { Trash2, X } from "lucide-react-native";
import React from "react";
import { Pressable, StyleSheet, Text } from "react-native";
import Animated, {
  FadeIn,
  FadeOut,
  LinearTransition,
} from "react-native-reanimated";
import { triggerLightHaptic, triggerWarningHaptic } from "../../core/Haptics";

export interface MorphingDeleteButtonHostProps {
  readonly confirming: boolean;
  readonly idleLabel: string;
  readonly confirmLabel: string;
  readonly compact?: boolean | undefined;
  readonly iconOnlyIdle?: boolean | undefined;
  readonly disabled?: boolean | undefined;
  readonly dangerColor: string;
  readonly dangerSoftColor: string;
  readonly onDangerColor: string;
  readonly surfaceColor: string;
  readonly inkSecondaryColor: string;
  readonly borderColor: string;
  readonly accessibilityLabel?: string | undefined;
  readonly onRequestConfirm: () => void;
  readonly onConfirmDelete: () => void;
  readonly onCancelConfirm: () => void;
}

const SPRING_LAYOUT = LinearTransition.springify().damping(18).stiffness(230);

/**
 * Reusable beUI-style two-step morphing confirm delete button powered by Reanimated v4.
 * First tap morphs horizontally into a destructive Confirm pill + Cancel (X) pill with warning haptics.
 */
export function MorphingDeleteButtonHost({
  confirming,
  idleLabel,
  confirmLabel,
  compact = false,
  iconOnlyIdle = false,
  disabled = false,
  dangerColor,
  dangerSoftColor,
  onDangerColor,
  surfaceColor,
  inkSecondaryColor,
  borderColor,
  accessibilityLabel,
  onRequestConfirm,
  onConfirmDelete,
  onCancelConfirm,
}: MorphingDeleteButtonHostProps) {
  const height = compact ? 36 : 42;
  const horizontalPad = compact ? 10 : 14;
  const iconSize = compact ? 15 : 16;

  if (!confirming) {
    const iconOnly = iconOnlyIdle && compact;
    return (
      <Animated.View layout={SPRING_LAYOUT} style={styles.row}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={accessibilityLabel ?? idleLabel}
          disabled={disabled}
          onPress={() => {
            if (disabled) return;
            void triggerWarningHaptic();
            onRequestConfirm();
          }}
          style={({ pressed }) => [
            styles.pill,
            {
              height,
              width: iconOnly ? 38 : undefined,
              paddingHorizontal: iconOnly ? 0 : horizontalPad,
              borderRadius: iconOnly ? 10 : 999,
              backgroundColor: dangerSoftColor,
              opacity: disabled ? 0.45 : pressed ? 0.82 : 1,
            },
          ]}
        >
          <Trash2 size={iconSize} color={dangerColor} strokeWidth={2} />
          {!iconOnly && (
            <Text
              numberOfLines={1}
              style={[
                styles.label,
                {
                  color: dangerColor,
                  fontSize: compact ? 12.5 : 13.5,
                },
              ]}
            >
              {idleLabel}
            </Text>
          )}
        </Pressable>
      </Animated.View>
    );
  }

  return (
    <Animated.View layout={SPRING_LAYOUT} style={styles.row}>
      <Animated.View entering={FadeIn.duration(120)} exiting={FadeOut.duration(90)}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Cancel ${idleLabel}`}
          disabled={disabled}
          onPress={() => {
            if (disabled) return;
            void triggerLightHaptic();
            onCancelConfirm();
          }}
          style={({ pressed }) => [
            styles.cancelPill,
            {
              height,
              width: height,
              borderRadius: 999,
              backgroundColor: surfaceColor,
              borderColor,
              opacity: disabled ? 0.45 : pressed ? 0.82 : 1,
            },
          ]}
        >
          <X size={iconSize} color={inkSecondaryColor} strokeWidth={2.2} />
        </Pressable>
      </Animated.View>

      <Pressable
        accessibilityRole="button"
        accessibilityLabel={confirmLabel}
        disabled={disabled}
        onPress={() => {
          if (disabled) return;
          void triggerLightHaptic();
          onConfirmDelete();
        }}
        style={({ pressed }) => [
          styles.pill,
          {
            height,
            paddingHorizontal: horizontalPad + 2,
            borderRadius: 999,
            backgroundColor: dangerColor,
            opacity: disabled ? 0.45 : pressed ? 0.85 : 1,
          },
        ]}
      >
        <Trash2 size={iconSize} color={onDangerColor} strokeWidth={2.1} />
        <Text
          numberOfLines={1}
          style={[
            styles.label,
            {
              color: onDangerColor,
              fontSize: compact ? 12.5 : 13.5,
            },
          ]}
        >
          {confirmLabel}
        </Text>
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  pill: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  cancelPill: {
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
  },
  label: {
    fontWeight: "600",
    letterSpacing: 0.1,
  },
});
