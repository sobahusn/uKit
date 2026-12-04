import { Effect } from "effect";
import { Stack } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import { useSyncExternalStore } from "react";
import { StyleSheet } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import Animated, {
  FadeIn,
  FadeOut,
  useAnimatedStyle,
} from "react-native-reanimated";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { AppLoadingScreen } from "../components/ui/AppLoadingScreen";
import { SupportMilestoneModal } from "../components/ui/SupportMilestoneModal";
import {
  EffectUiProvider,
  useActiveTheme,
  useAppRuntime,
} from "../core/EffectUiRuntime";
import {
  completeOnboarding,
  ensureAppBootHydrated,
  getOnboardingState,
  setOnboardingSlide,
  subscribeOnboardingState,
} from "../core/OnboardingStore";
import { SettingsService } from "../core/SettingsLayer";
import { PdfJsWebViewHost } from "../core/pdf/PdfJsWebViewHost";
import { hydrateGuestProfile } from "../core/storage/guestProfile";
import {
  dismissSupportMilestoneModal,
  getSupportMilestoneState,
  hydrateSupportMilestones,
  subscribeSupportMilestoneState,
} from "../core/storage/supportMilestone";
import { WelcomeScreen } from "../features/onboarding/WelcomeScreen";
import { AvatarPickerModal } from "../features/profile/GuestAvatarView";
import {
  AnimatedThemeProvider,
  useAnimatedTheme,
} from "../theme/AnimatedThemeContext";
import { getThemeStatusBarStyle } from "../theme/themes";

void SplashScreen.preventAutoHideAsync().catch(() => {});

function ThemedRootShell() {
  const theme = useActiveTheme();
  const animatedTheme = useAnimatedTheme();
  const runtime = useAppRuntime();
  const onboarding = useSyncExternalStore(
    subscribeOnboardingState,
    getOnboardingState,
    getOnboardingState,
  );
  const milestone = useSyncExternalStore(
    subscribeSupportMilestoneState,
    getSupportMilestoneState,
    getSupportMilestoneState,
  );

  ensureAppBootHydrated(
    () =>
      runtime.runPromise(
        Effect.gen(function* () {
          hydrateSupportMilestones();
          hydrateGuestProfile();
          const settings = yield* SettingsService;
          yield* settings.loadSettings;
        }).pipe(Effect.ignore),
      ),
    () => SplashScreen.hideAsync(),
  );

  const canvasStyle = useAnimatedStyle(() => ({
    flex: 1,
    backgroundColor: animatedTheme
      ? animatedTheme.colors.bgCanvas.get()
      : theme.colors.bg.canvas,
  }));

  return (
    <Animated.View style={canvasStyle}>
      <StatusBar style={getThemeStatusBarStyle(theme)} animated />
      {onboarding.bootPhase === "loading" ? (
        <Animated.View
          key="boot-loading"
          exiting={FadeOut.duration(180)}
          style={styles.stage}
        >
          <AppLoadingScreen theme={theme} progress={onboarding.bootProgress} />
        </Animated.View>
      ) : onboarding.bootPhase === "welcome" ? (
        <Animated.View
          key="boot-welcome"
          entering={FadeIn.duration(220)}
          exiting={FadeOut.duration(180)}
          style={styles.stage}
        >
          <WelcomeScreen
            theme={theme}
            activeSlide={onboarding.activeSlide}
            onSlideChange={setOnboardingSlide}
            onComplete={completeOnboarding}
          />
        </Animated.View>
      ) : (
        <Animated.View
          key="boot-ready"
          entering={FadeIn.duration(200)}
          style={styles.stage}
        >
          <Stack
            screenOptions={{
              headerShown: false,
              contentStyle: { backgroundColor: "transparent" },
            }}
          >
            <Stack.Screen name="(tabs)" />
          </Stack>
        </Animated.View>
      )}
      <SupportMilestoneModal
        visible={milestone.modalVisible}
        count={milestone.modalCount}
        theme={theme}
        onDismiss={dismissSupportMilestoneModal}
      />
      <AvatarPickerModal theme={theme} />
    </Animated.View>
  );
}

function RootNavigator() {
  const theme = useActiveTheme();

  return (
    <AnimatedThemeProvider theme={theme}>
      <ThemedRootShell />
    </AnimatedThemeProvider>
  );
}

export default function RootLayout() {
  return (
    <GestureHandlerRootView style={styles.stage}>
      <SafeAreaProvider>
        <EffectUiProvider>
          <RootNavigator />
          <PdfJsWebViewHost />
        </EffectUiProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  stage: {
    flex: 1,
  },
});
