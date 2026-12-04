import React from "react";
import { StyleSheet, Text, View } from "react-native";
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
import { type AppTheme, layout } from "../../theme/themes";
import { UkitLogo } from "./UkitLogo";

export interface AppLoadingScreenProps {
  readonly theme: AppTheme;
}

/**
 * Theme-aware animated startup loading screen displayed while settings and
 * storage atoms hydrate. Runs 100% on the Reanimated UI thread.
 */
export const AppLoadingScreen = React.memo(function AppLoadingScreen({
  theme,
}: AppLoadingScreenProps) {
  const logoScale = useSharedValue(0.88);
  const pulseScale = useSharedValue(0.95);
  const pulseOpacity = useSharedValue(0.45);
  const barTranslateX = useSharedValue(-0.6);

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
              withTiming(0.4, {
                duration: 900,
                easing: Easing.inOut(Easing.quad),
              }),
            ),
            -1,
            false,
          ),
        );
        barTranslateX.set(
          withRepeat(
            withTiming(1.4, {
              duration: 1050,
              easing: Easing.inOut(Easing.cubic),
            }),
            -1,
            false,
          ),
        );
      }
    },
  );

  const logoAnimStyle = useAnimatedStyle(() => ({
    transform: [{ scale: logoScale.get() }],
  }));

  const pulseAnimStyle = useAnimatedStyle(() => ({
    transform: [{ scale: pulseScale.get() }],
    opacity: pulseOpacity.get(),
  }));

  const barAnimStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: barTranslateX.get() * 140 }],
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

      <Text style={[styles.wordmark, { color: theme.colors.ink.primary }]}>
        uKit
      </Text>
      <Text style={[styles.subtitle, { color: theme.colors.ink.secondary }]}>
        100% Offline Utility Suite
      </Text>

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
            barAnimStyle,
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
    marginBottom: 18,
  },
  pulseRing: {
    position: "absolute",
    width: 112,
    height: 112,
    borderRadius: 34,
    borderWidth: 1.5,
  },
  wordmark: {
    fontSize: 30,
    fontWeight: "800",
    letterSpacing: -0.6,
    marginBottom: 4,
  },
  subtitle: {
    fontSize: 13.5,
    fontWeight: "500",
    letterSpacing: 0.2,
    marginBottom: 26,
  },
  progressTrack: {
    width: 140,
    height: 4,
    borderRadius: 999,
    overflow: "hidden",
  },
  progressIndicator: {
    width: 56,
    height: "100%",
    borderRadius: 999,
  },
});
