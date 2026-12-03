import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import Animated, { useAnimatedStyle } from "react-native-reanimated";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { EffectUiProvider, useActiveTheme } from "../core/EffectUiRuntime";
import { PdfJsWebViewHost } from "../core/pdf/PdfJsWebViewHost";
import {
  AnimatedThemeProvider,
  useAnimatedTheme,
} from "../theme/AnimatedThemeContext";
import { getThemeStatusBarStyle } from "../theme/themes";

function ThemedRootShell() {
  const theme = useActiveTheme();
  const animatedTheme = useAnimatedTheme();

  const canvasStyle = useAnimatedStyle(() => ({
    flex: 1,
    backgroundColor: animatedTheme
      ? animatedTheme.colors.bgCanvas.get()
      : theme.colors.bg.canvas,
  }));

  return (
    <Animated.View style={canvasStyle}>
      <StatusBar style={getThemeStatusBarStyle(theme)} animated />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: "transparent" },
        }}
      >
        <Stack.Screen name="(tabs)" />
      </Stack>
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
