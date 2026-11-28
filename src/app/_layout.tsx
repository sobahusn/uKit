import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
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
    <SafeAreaProvider>
      <EffectUiProvider>
        <RootNavigator />
      </EffectUiProvider>
    </SafeAreaProvider>
  );
}
