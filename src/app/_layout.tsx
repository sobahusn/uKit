import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { SafeAreaProvider } from "react-native-safe-area-context";

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <StatusBar style="light" />
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: "#252627" },
          headerTintColor: "#f2efe9",
          headerTitleStyle: { fontWeight: "600" },
          contentStyle: { backgroundColor: "#252627" },
        }}
      >
        <Stack.Screen name="index" options={{ title: "uKit" }} />
        <Stack.Screen name="history" options={{ title: "History & Cache" }} />
      </Stack>
    </SafeAreaProvider>
  );
}
