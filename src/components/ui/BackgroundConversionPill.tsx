import { AlertCircle, Check, ChevronUp, X } from "lucide-react-native";
import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import Animated, {
  Easing,
  useAnimatedProps,
  useAnimatedReaction,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import Svg, { Circle } from "react-native-svg";
import { scheduleOnRN } from "react-native-worklets";
import { triggerLightHaptic } from "../../core/Haptics";
import { type AppTheme, layout } from "../../theme/themes";

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

const RING_SIZE = 36;
const RING_STROKE = 3;
const RING_RADIUS = (RING_SIZE - RING_STROKE) / 2;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

function fireLightHaptic(): void {
  void triggerLightHaptic();
}

export interface BackgroundConversionPillHostProps {
  readonly visible: boolean;
  readonly status: "processing" | "completed" | "error";
  readonly progress: number;
  readonly title: string;
  readonly subtitle: string;
  readonly theme: AppTheme;
  readonly onPress: () => void;
  readonly onDismiss?: (() => void) | undefined;
}

export const BackgroundConversionPillHost = React.memo(
  function BackgroundConversionPillHost({
    visible,
    status,
    progress,
    title,
    subtitle,
    theme,
    onPress,
    onDismiss,
  }: BackgroundConversionPillHostProps) {
  const clamped = Math.max(0, Math.min(1, progress));
  const pct =
    status === "completed"
      ? 100
      : Math.max(0, Math.min(100, Math.round(clamped * 100)));

  const animatedProgress = useSharedValue(status === "completed" ? 1 : clamped);
  const pressScale = useSharedValue(1);

  useAnimatedReaction(
    () => ({ status, clamped }),
    (next) => {
      const target = next.status === "completed" ? 1 : next.clamped;
      animatedProgress.set(
        withTiming(target, {
          duration: 160,
          easing: Easing.out(Easing.quad),
        }),
      );
    },
  );

  const ringAnimatedProps = useAnimatedProps(() => ({
    strokeDashoffset: RING_CIRCUMFERENCE * (1 - animatedProgress.value),
  }));

  const containerAnimatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: pressScale.value }],
  }));

  if (!visible) {
    return null;
  }

  const ringColor =
    status === "completed"
      ? theme.colors.status.success
      : status === "error"
        ? theme.colors.status.danger
        : theme.colors.accent.primary;

  const borderColor =
    status === "completed"
      ? theme.colors.status.success
      : status === "error"
        ? theme.colors.status.danger
        : theme.isLight
          ? "rgba(0, 0, 0, 0.1)"
          : "rgba(255, 255, 255, 0.12)";

  return (
    <Animated.View
      pointerEvents="box-none"
      style={[styles.anchor, containerAnimatedStyle]}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${title}. Tap to restore workspace.`}
        onPressIn={() => {
          pressScale.set(withSpring(0.97, { damping: 20, stiffness: 360 }));
        }}
        onPressOut={() => {
          pressScale.set(withSpring(1, { damping: 20, stiffness: 360 }));
        }}
        onPress={() => {
          scheduleOnRN(fireLightHaptic);
          onPress();
        }}
        style={[
          styles.pill,
          {
            backgroundColor: theme.colors.bg.elevated,
            borderColor,
            shadowColor: "#000000",
            shadowOpacity: theme.isLight ? 0.14 : 0.36,
            shadowRadius: 12,
            shadowOffset: { width: 0, height: 6 },
            elevation: 8,
          },
        ]}
      >
        {/* 36x36 Circular Progress Ring */}
        <View style={styles.ringWrap}>
          <Svg width={RING_SIZE} height={RING_SIZE}>
            <Circle
              cx={RING_SIZE / 2}
              cy={RING_SIZE / 2}
              r={RING_RADIUS}
              stroke={theme.colors.border.subtle}
              strokeWidth={RING_STROKE}
              strokeOpacity={0.35}
              fill="none"
            />
            <AnimatedCircle
              cx={RING_SIZE / 2}
              cy={RING_SIZE / 2}
              r={RING_RADIUS}
              stroke={ringColor}
              strokeWidth={RING_STROKE}
              strokeDasharray={RING_CIRCUMFERENCE}
              animatedProps={ringAnimatedProps}
              strokeLinecap="round"
              fill="none"
              transform={`rotate(-90 ${RING_SIZE / 2} ${RING_SIZE / 2})`}
            />
          </Svg>
          <View style={styles.ringCenter} pointerEvents="none">
            {status === "completed" ? (
              <Check
                size={15}
                color={theme.colors.status.success}
                strokeWidth={2.6}
              />
            ) : status === "error" ? (
              <AlertCircle
                size={15}
                color={theme.colors.status.danger}
                strokeWidth={2.3}
              />
            ) : (
              <Text
                style={[styles.ringPct, { color: theme.colors.ink.primary }]}
              >
                {`${pct}%`}
              </Text>
            )}
          </View>
        </View>

        {/* Status Copy */}
        <View style={styles.copyCol}>
          <Text
            numberOfLines={1}
            style={[styles.title, { color: theme.colors.ink.primary }]}
          >
            {title}
          </Text>
          <Text
            numberOfLines={1}
            style={[styles.subtitle, { color: theme.colors.ink.secondary }]}
          >
            {subtitle}
          </Text>
        </View>

        {/* Open / Dismiss Actions */}
        <View style={styles.rightActions}>
          <View
            style={[
              styles.openBadge,
              { backgroundColor: theme.colors.bg.surface },
            ]}
          >
            <ChevronUp size={15} color={theme.colors.ink.primary} />
          </View>

          {status !== "processing" && onDismiss ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Dismiss conversion popup"
              hitSlop={8}
              onPress={() => {
                scheduleOnRN(fireLightHaptic);
                onDismiss();
              }}
              style={[
                styles.dismissBtn,
                { backgroundColor: theme.colors.bg.surface },
              ]}
            >
              <X size={14} color={theme.colors.ink.secondary} />
            </Pressable>
          ) : null}
        </View>
      </Pressable>
    </Animated.View>
  );
},
(prev, next) =>
  prev.visible === next.visible &&
  prev.status === next.status &&
  prev.progress === next.progress &&
  prev.title === next.title &&
  prev.subtitle === next.subtitle &&
  prev.theme.id === next.theme.id,
);

const styles = StyleSheet.create({
  anchor: {
    position: "absolute",
    left: layout.screenPaddingH,
    right: layout.screenPaddingH,
    bottom: 12,
    zIndex: 999,
  },
  pill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 11,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: layout.radiusXl,
    borderWidth: layout.borderWidth,
  },
  ringWrap: {
    width: RING_SIZE,
    height: RING_SIZE,
    alignItems: "center",
    justifyContent: "center",
  },
  ringCenter: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: "center",
    justifyContent: "center",
  },
  ringPct: {
    fontSize: 9.5,
    fontWeight: "800",
  },
  copyCol: {
    flex: 1,
    gap: 2,
  },
  title: {
    fontSize: 13.5,
    fontWeight: "700",
  },
  subtitle: {
    fontSize: 11.5,
  },
  rightActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  openBadge: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  dismissBtn: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
});
