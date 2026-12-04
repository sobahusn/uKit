import React from "react";
import { StyleSheet, View } from "react-native";
import Animated, {
  Easing,
  useAnimatedReaction,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import { resolveLoadingPhrase } from "../../core/OnboardingStore";
import { type AppTheme, layout } from "../../theme/themes";
import { TextMorph } from "./TextMorph";
import { UkitLogo } from "./UkitLogo";

export interface AppLoadingScreenProps {
  readonly theme: AppTheme;
  readonly progress: number;
}

const PROGRESS_TRACK_WIDTH = 180;

/**
 * Theme-aware animated startup loading screen featuring UkitLogo,
 * beUI-style character TextMorph phrases, and a synchronized M3 progress bar.
 */
export const AppLoadingScreen = React.memo(function AppLoadingScreen({
  theme,
  progress,
}: AppLoadingScreenProps) {
  const clampedProgress = Math.max(0, Math.min(1, progress));
  const phrase = resolveLoadingPhrase(clampedProgress);

  const logoScale = useSharedValue(0.88);
  const pulseScale = useSharedValue(0.95);
  const pulseOpacity = useSharedValue(0.42);
  const animatedProgress = useSharedValue(clampedProgress);

  useAnimatedReaction(
    () => true,
    (active, prev) => {
      if (prev === null && active) {
        logoScale.set(
          withSpring(1, {
            damping: 16,
            stiffness: 190,
            mass: 0.9,
          }),
        );
        pulseScale.set(
          withRepeat(
            withSequence(
              withTiming(1.18, {
                duration: 1100,
                easing: Easing.out(Easing.quad),
              }),
              withTiming(0.95, {
                duration: 900,
                easing: Easing.inOut(Easing.quad),
              }),
            ),
            -1,
            false,
          ),
        );
        pulseOpacity.set(
          withRepeat(
            withSequence(
              withTiming(0.08, {
                duration: 1100,
                easing: Easing.out(Easing.quad),
              }),
              withTiming(0.38, {
                duration: 900,
                easing: Easing.inOut(Easing.quad),
              }),
            ),
            -1,
            false,
          ),
        );
      }
    },
  );

  useAnimatedReaction(
    () => clampedProgress,
    (next) => {
      animatedProgress.set(
        withTiming(next, {
          duration: 240,
          easing: Easing.out(Easing.cubic),
        }),
      );
    },
  );

  const logoAnimStyle = useAnimatedStyle(() => ({
    transform: [{ scale: logoScale.get() }],
  }));

  const pulseAnimStyle = useAnimatedStyle(() => ({
    transform: [{ scale: pulseScale.get() }],
    opacity: pulseOpacity.get(),
  }));

  const progressFillStyle = useAnimatedStyle(() => ({
    width: Math.max(8, animatedProgress.get() * PROGRESS_TRACK_WIDTH),
  }));

  return (
    <View
      style={[
        styles.container,
        { backgroundColor: theme.colors.bg.canvas },
      ]}
    >
      <View style={styles.logoStage}>
        <Animated.View
          style={[
            styles.pulseRing,
            {
              borderColor: theme.colors.accent.primary,
              backgroundColor: theme.colors.accent.soft,
            },
            pulseAnimStyle,
          ]}
        />
        <Animated.View style={logoAnimStyle}>
          <UkitLogo size={88} theme={theme} />
        </Animated.View>
      </View>

      <View style={styles.morphStage}>
        <TextMorph
          text={phrase}
          style={{
            fontSize: 21,
            fontWeight: "700",
            letterSpacing: -0.3,
            color: theme.colors.ink.primary,
          }}
        />
      </View>

      <View
        style={[
          styles.progressTrack,
          { backgroundColor: theme.colors.bg.elevated },
        ]}
      >
        <Animated.View
          style={[
            styles.progressIndicator,
            { backgroundColor: theme.colors.accent.primary },
            progressFillStyle,
          ]}
        />
      </View>
    </View>
  );
});

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: layout.screenPaddingH,
  },
  logoStage: {
    width: 120,
    height: 120,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 22,
  },
  pulseRing: {
    position: "absolute",
    width: 112,
    height: 112,
    borderRadius: 34,
    borderWidth: 1.5,
  },
  morphStage: {
    minHeight: 36,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 22,
    paddingHorizontal: 16,
  },
  progressTrack: {
    width: PROGRESS_TRACK_WIDTH,
    height: 5,
    borderRadius: 999,
    overflow: "hidden",
  },
  progressIndicator: {
    height: "100%",
    borderRadius: 999,
  },
});
