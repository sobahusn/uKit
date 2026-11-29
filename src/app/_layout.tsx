import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { EffectUiProvider, useActiveTheme } from "../core/EffectUiRuntime";

function RootNavigator() {
  const theme = useActiveTheme();

  return (
    <>
      <StatusBar style={theme.isLight ? "dark" : "light"} />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: theme.colors.bg.canvas },
        }}
      >
        <Stack.Screen name="(tabs)" />
      </Stack>
    </>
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
