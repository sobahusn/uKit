import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { EffectUiProvider } from "../core/EffectUiRuntime";
import { colors } from "../theme/tokens";

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <EffectUiProvider>
        <StatusBar style="light" />
        <Stack
          screenOptions={{
            headerShown: false,
            contentStyle: { backgroundColor: colors.bg.canvas },
          }}
        >
          <Stack.Screen name="index" />
          <Stack.Screen name="history" />
        </Stack>
      </EffectUiProvider>
    </SafeAreaProvider>
  );
}
