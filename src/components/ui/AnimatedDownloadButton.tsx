import { ArrowDown, Check, Play, RotateCcw } from "lucide-react-native";
import {
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  type TextInputProps,
  View,
} from "react-native";
import Animated, {
  Easing,
  cancelAnimation,
  useAnimatedProps,
  useAnimatedReaction,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";
import {
  triggerErrorHaptic,
  triggerLightHaptic,
  triggerSuccessHaptic,
} from "../../core/Haptics";
import { type AppTheme, layout } from "../../theme/themes";

export type DownloadButtonStatus =
  | "idle"
  | "downloading"
  | "completed"
  | "error";

export type AnimatedButtonIcon = "download" | "play";

const TACTILE_SPRING = {
  damping: 24,
  stiffness: 380,
  mass: 0.75,
} as const;

const FILL_SPRING = {
  damping: 26,
  stiffness: 260,
  mass: 0.85,
} as const;

const AnimatedTextInput = Animated.createAnimatedComponent(TextInput);

function fireLightHaptic() {
  void triggerLightHaptic();
}

function fireSuccessHaptic() {
  void triggerSuccessHaptic();
}

function fireErrorHaptic() {
  void triggerErrorHaptic();
}

export interface ShimmerProgressBarHostProps {
  readonly progress: number; // 0..100
  readonly color: string;
  readonly trackColor: string;
  readonly height?: number | undefined;
}

export function ShimmerProgressBarHost({
  progress,
  color,
  trackColor,
  height = 8,
}: ShimmerProgressBarHostProps) {
  const clamped = Math.max(0, Math.min(100, progress));
  const trackWidth = useSharedValue(0);
  const fillRatio = useSharedValue(0);
  const shimmerPos = useSharedValue(-0.35);

  useAnimatedReaction(
    () => clamped,
    (next, prev) => {
      if (next === 0 || (prev !== null && next < prev)) {
        cancelAnimation(fillRatio);
        fillRatio.set(next / 100);
      } else {
        const targetRatio = Math.max(next / 100, 0.08);
        if (next < 88) {
          fillRatio.set(
            withTiming(Math.max(targetRatio, 0.88), {
              duration: 1500,
              easing: Easing.out(Easing.cubic),
            }),
          );
        } else {
          fillRatio.set(withSpring(next / 100, FILL_SPRING));
        }
      }

      if (next >= 0 && next < 100) {
        if (prev === null || prev === 100 || prev === 0) {
          shimmerPos.set(-0.35);
          shimmerPos.set(
            withRepeat(
              withTiming(1.35, {
                duration: 950,
                easing: Easing.inOut(Easing.ease),
              }),
              -1,
              false,
            ),
          );
        }
      } else {
        cancelAnimation(shimmerPos);
        shimmerPos.set(-0.35);
      }
    },
    [clamped],
  );

  const fillStyle = useAnimatedStyle(() => ({
    width:
      trackWidth.value > 0
        ? trackWidth.value * fillRatio.value
        : `${Math.round(fillRatio.value * 100)}%`,
    backgroundColor: color,
    height: "100%",
    borderRadius: layout.radiusPill,
    overflow: "hidden",
  }));

  const shimmerStyle = useAnimatedStyle(() => ({
    position: "absolute",
    top: 0,
    bottom: 0,
    width: 48,
    backgroundColor: "rgba(255, 255, 255, 0.28)",
    transform: [
      {
        translateX:
          trackWidth.value > 0
            ? shimmerPos.value * trackWidth.value - 24
            : -48,
      },
      { skewX: "-18deg" },
    ],
  }));

  return (
    <View
      onLayout={(event) => {
        trackWidth.set(event.nativeEvent.layout.width);
      }}
      style={[
        styles.progressTrack,
        {
          height,
          backgroundColor: trackColor,
        },
      ]}
    >
      <Animated.View style={fillStyle}>
        <Animated.View style={shimmerStyle} />
      </Animated.View>
    </View>
  );
}

export interface AnimatedDownloadButtonHostProps {
  readonly status: DownloadButtonStatus;
  readonly progress: number; // 0..1
  readonly icon?: AnimatedButtonIcon | undefined;
  readonly idleLabel?: string | undefined;
  readonly downloadingLabel?: string | undefined;
  readonly completedLabel?: string | undefined;
  readonly errorLabel?: string | undefined;
  readonly compact?: boolean | undefined;
  readonly disabled?: boolean | undefined;
  readonly theme: AppTheme;
  readonly onPress: () => void;
}

export function AnimatedDownloadButtonHost({
  status,
  progress,
  icon = "download",
  idleLabel = "Save Output",
  downloadingLabel = "Saving",
  completedLabel = "Saved",
  errorLabel = "Retry Save",
  compact = false,
  disabled = false,
  theme,
  onPress,
}: AnimatedDownloadButtonHostProps) {
  const clampedProgress = Math.max(0, Math.min(1, progress));

  const containerWidth = useSharedValue(0);
  const pressScale = useSharedValue(1);
  const fillRatio = useSharedValue(status === "completed" ? 1 : 0);
  const shimmerPos = useSharedValue(-0.3);
  const arrowBounceY = useSharedValue(0);
  const checkScale = useSharedValue(status === "completed" ? 1 : 0.4);
  const checkRotateDeg = useSharedValue(status === "completed" ? 0 : -18);
  const shakeX = useSharedValue(0);

  useAnimatedReaction(
    () => ({ status, clampedProgress }),
    (next, prev) => {
      if (next.status === "downloading") {
        const enteringDownloading = prev?.status !== "downloading";
        if (enteringDownloading) {
          cancelAnimation(fillRatio);
          fillRatio.set(0);
          shimmerPos.set(-0.3);
          shimmerPos.set(
            withRepeat(
              withTiming(1.3, {
                duration: 950,
                easing: Easing.inOut(Easing.ease),
              }),
              -1,
              false,
            ),
          );
          arrowBounceY.set(
            withRepeat(
              withSequence(
                withTiming(-3, { duration: 240 }),
                withTiming(2.5, { duration: 240 }),
              ),
              -1,
              true,
            ),
          );
        }

        // Smooth asymptotic glide from 0% toward 88%, or spring to real milestones >88%
        if (next.clampedProgress >= 0.88) {
          fillRatio.set(withSpring(next.clampedProgress, FILL_SPRING));
        } else if (enteringDownloading || next.clampedProgress > fillRatio.value) {
          const target = Math.max(next.clampedProgress, 0.88);
          fillRatio.set(
            withTiming(target, {
              duration: 1500,
              easing: Easing.out(Easing.cubic),
            }),
          );
        }
      } else if (next.status === "completed") {
        cancelAnimation(shimmerPos);
        cancelAnimation(arrowBounceY);
        arrowBounceY.set(0);
        fillRatio.set(withSpring(1, FILL_SPRING));
        if (prev?.status !== "completed") {
          checkScale.set(0.45);
          checkRotateDeg.set(-22);
          checkScale.set(withSpring(1, { damping: 14, stiffness: 340 }));
          checkRotateDeg.set(withSpring(0, { damping: 16, stiffness: 320 }));
          scheduleOnRN(fireSuccessHaptic);
        }
      } else if (next.status === "error") {
        cancelAnimation(shimmerPos);
        cancelAnimation(arrowBounceY);
        arrowBounceY.set(0);
        fillRatio.set(withTiming(0, { duration: 150 }));
        if (prev?.status !== "error") {
          shakeX.set(
            withSequence(
              withTiming(-7, { duration: 55 }),
              withTiming(7, { duration: 55 }),
              withTiming(-5, { duration: 55 }),
              withTiming(5, { duration: 55 }),
              withTiming(0, { duration: 55 }),
            ),
          );
          scheduleOnRN(fireErrorHaptic);
        }
      } else {
        cancelAnimation(shimmerPos);
        cancelAnimation(arrowBounceY);
        arrowBounceY.set(0);
        fillRatio.set(withTiming(0, { duration: 140 }));
      }
    },
    [status, clampedProgress],
  );

  const containerAnimatedStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: shakeX.value }, { scale: pressScale.value }],
  }));

  const fillTrackStyle = useAnimatedStyle(() => {
    const targetBg =
      status === "completed"
        ? theme.colors.status.success
        : theme.colors.accent.primary;
    return {
      position: "absolute",
      left: 0,
      top: 0,
      bottom: 0,
      width:
        containerWidth.value > 0
          ? containerWidth.value * fillRatio.value
          : status === "completed"
            ? "100%"
            : "0%",
      backgroundColor: targetBg,
      opacity: status === "downloading" ? 0.92 : 1,
      overflow: "hidden",
    };
  });

  const shimmerStyle = useAnimatedStyle(() => ({
    position: "absolute",
    top: 0,
    bottom: 0,
    width: 56,
    backgroundColor: "rgba(255, 255, 255, 0.25)",
    opacity: status === "downloading" ? 1 : 0,
    transform: [
      {
        translateX:
          containerWidth.value > 0
            ? shimmerPos.value * containerWidth.value - 28
            : -56,
      },
      { skewX: "-18deg" },
    ],
  }));

  const arrowAnimatedStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: arrowBounceY.value }],
  }));

  const checkAnimatedStyle = useAnimatedStyle(() => ({
    transform: [
      { scale: checkScale.value },
      { rotate: `${checkRotateDeg.value}deg` },
    ],
  }));

  const downloadingTextAnimatedProps = useAnimatedProps(() => {
    const pct = Math.max(0, Math.min(100, Math.round(fillRatio.value * 100)));
    const text = compact ? `${pct}%` : `${downloadingLabel} ${pct}%...`;
    return { text } as Partial<TextInputProps>;
  });

  const isDisabled = disabled || status === "downloading";

  const backgroundColor =
    status === "error"
      ? theme.colors.status.dangerSoft
      : status === "downloading"
        ? theme.colors.bg.elevated
        : status === "completed"
          ? theme.colors.status.success
          : theme.colors.accent.primary;

  const borderColor =
    status === "error"
      ? theme.colors.status.danger
      : status === "downloading"
        ? theme.colors.accent.primary
        : status === "completed"
          ? theme.colors.status.success
          : theme.colors.accent.primary;

  const foregroundColor =
    status === "error"
      ? theme.colors.status.danger
      : status === "completed"
        ? "#FFFFFF"
        : status === "downloading"
          ? theme.colors.ink.primary
          : theme.colors.accent.ink;

  const staticLabel =
    status === "completed"
      ? completedLabel
      : status === "error"
        ? errorLabel
        : idleLabel;

  return (
    <Animated.View style={containerAnimatedStyle}>
      <Pressable
        disabled={isDisabled}
        accessibilityRole="button"
        accessibilityState={{
          disabled: isDisabled,
          busy: status === "downloading",
        }}
        accessibilityLabel={
          status === "downloading" ? `${downloadingLabel} in progress` : staticLabel
        }
        onLayout={(event) => {
          containerWidth.set(event.nativeEvent.layout.width);
        }}
        onPressIn={() => {
          if (!isDisabled) {
            pressScale.set(withSpring(0.96, TACTILE_SPRING));
          }
        }}
        onPressOut={() => {
          pressScale.set(withSpring(1, TACTILE_SPRING));
        }}
        onPress={() => {
          if (!isDisabled) {
            scheduleOnRN(fireLightHaptic);
            onPress();
          }
        }}
        style={[
          styles.button,
          compact ? styles.buttonCompact : styles.buttonRegular,
          {
            backgroundColor,
            borderColor,
            opacity: disabled && status === "idle" ? 0.55 : 1,
          },
        ]}
      >
        {/* Spring-animated progress fill + looping shimmer highlight */}
        <Animated.View pointerEvents="none" style={fillTrackStyle}>
          <Animated.View style={shimmerStyle} />
        </Animated.View>

        <View style={styles.contentRow}>
          {status === "completed" ? (
            <Animated.View style={checkAnimatedStyle}>
              <Check
                size={compact ? 14 : 16}
                color={foregroundColor}
                strokeWidth={2.5}
              />
            </Animated.View>
          ) : status === "error" ? (
            <RotateCcw
              size={compact ? 14 : 15}
              color={foregroundColor}
              strokeWidth={2.2}
            />
          ) : icon === "play" ? (
            <Animated.View style={arrowAnimatedStyle}>
              <Play
                size={compact ? 13 : 15}
                color={foregroundColor}
                strokeWidth={2.3}
              />
            </Animated.View>
          ) : (
            <Animated.View style={arrowAnimatedStyle}>
              <ArrowDown
                size={compact ? 14 : 16}
                color={foregroundColor}
                strokeWidth={2.3}
              />
            </Animated.View>
          )}

          {status === "downloading" ? (
            <AnimatedTextInput
              editable={false}
              defaultValue={compact ? "0%" : `${downloadingLabel} 0%...`}
              animatedProps={downloadingTextAnimatedProps}
              style={[
                styles.label,
                {
                  color: foregroundColor,
                  fontSize: compact ? 12 : 14,
                  padding: 0,
                  margin: 0,
                },
              ]}
            />
          ) : (
            <Text
              numberOfLines={1}
              style={[
                styles.label,
                {
                  color: foregroundColor,
                  fontSize: compact ? 12 : 14,
                },
              ]}
            >
              {staticLabel}
            </Text>
          )}
        </View>
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  button: {
    borderRadius: layout.radiusPill,
    borderWidth: 1,
    overflow: "hidden",
    alignItems: "center",
    justifyContent: "center",
  },
  buttonRegular: {
    minHeight: 48,
    paddingHorizontal: 16,
    width: "100%",
  },
  buttonCompact: {
    minHeight: 38,
    paddingHorizontal: 12,
  },
  contentRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 7,
  },
  label: {
    fontWeight: "700",
    letterSpacing: 0.2,
  },
  progressTrack: {
    width: "100%",
    borderRadius: layout.radiusPill,
    overflow: "hidden",
  },
});
