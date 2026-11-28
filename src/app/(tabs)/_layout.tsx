import { Tabs } from "expo-router";
import { History, LayoutGrid, SlidersHorizontal } from "lucide-react-native";
import { colors, layout } from "../../theme/tokens";

export default function TabsLayout() {
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.accent.primary,
        tabBarInactiveTintColor: colors.ink.secondary,
        tabBarStyle: {
          height: 64,
          backgroundColor: colors.bg.canvas,
          borderTopWidth: layout.thickBorderWidth,
          borderTopColor: colors.border.hard,
          elevation: 0,
          paddingTop: 6,
          paddingBottom: 8,
        },
        tabBarLabelStyle: {
          fontSize: 11,
          fontWeight: "700",
          letterSpacing: 0.4,
        },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: "Home",
          tabBarIcon: ({ color, size }) => (
            <LayoutGrid size={size} color={color} strokeWidth={2} />
          ),
        }}
      />
      <Tabs.Screen
        name="history"
        options={{
          title: "History",
          tabBarIcon: ({ color, size }) => (
            <History size={size} color={color} strokeWidth={2} />
          ),
        }}
      />
      <Tabs.Screen
        name="settings"
        options={{
          title: "Settings",
          tabBarIcon: ({ color, size }) => (
            <SlidersHorizontal size={size} color={color} strokeWidth={2} />
          ),
        }}
      />
    </Tabs>
  );
}
