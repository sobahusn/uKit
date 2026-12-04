import { Effect } from "effect";
import { Stack } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import { useSyncExternalStore } from "react";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import Animated, { useAnimatedStyle } from "react-native-reanimated";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { AppLoadingScreen } from "../components/ui/AppLoadingScreen";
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
import { WelcomeScreen } from "../features/onboarding/WelcomeScreen";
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

  ensureAppBootHydrated(
    () =>
      runtime.runPromise(
        Effect.gen(function* () {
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
        <AppLoadingScreen theme={theme} />
      ) : onboarding.bootPhase === "welcome" ? (
        <WelcomeScreen
          theme={theme}
          activeSlide={onboarding.activeSlide}
          onSlideChange={setOnboardingSlide}
          onComplete={completeOnboarding}
        />
      ) : (
        <Stack
          screenOptions={{
            headerShown: false,
            contentStyle: { backgroundColor: "transparent" },
          }}
        >
          <Stack.Screen name="(tabs)" />
        </Stack>
      )}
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
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <EffectUiProvider>
          <RootNavigator />
          <PdfJsWebViewHost />
        </EffectUiProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
