import * as Linking from "expo-linking";
import { Stack, useRouter } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import Animated, { useAnimatedStyle } from "react-native-reanimated";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { EffectUiProvider, useActiveTheme } from "../core/EffectUiRuntime";
import { handleExternalShareUrlOnce } from "../core/UShareHandoff";
import {
  AnimatedThemeProvider,
  useAnimatedTheme,
} from "../theme/AnimatedThemeContext";
import { getThemeStatusBarStyle } from "../theme/themes";

function ThemedRootShell() {
  const theme = useActiveTheme();
  const animatedTheme = useAnimatedTheme();
  const router = useRouter();
  const linkingUrl = Linking.useLinkingURL();

  if (handleExternalShareUrlOnce(linkingUrl)) {
    queueMicrotask(() => {
      router.navigate("/(tabs)/ushare");
    });
  }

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
        <Stack.Screen name="share" />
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
        </EffectUiProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
