import { Tabs } from "expo-router";
import { History, LayoutGrid, ScanLine, Settings } from "lucide-react-native";
import { View } from "react-native";
import { useActiveTheme } from "../../core/EffectUiRuntime";
import { layout } from "../../theme/themes";

function TabBarIconContainer({
  focused,
  accentSoft,
  children,
}: {
  readonly focused: boolean;
  readonly accentSoft: string;
  readonly children: React.ReactNode;
}) {
  return (
    <View
      style={{
        width: 56,
        height: 30,
        borderRadius: layout.radiusPill,
        backgroundColor: focused ? accentSoft : "transparent",
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      {children}
    </View>
  );
}

export default function TabsLayout() {
  const theme = useActiveTheme();

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: theme.colors.accent.primary,
        tabBarInactiveTintColor: theme.colors.ink.secondary,
        tabBarStyle: {
          height: layout.tabBarHeight,
          backgroundColor: theme.colors.bg.surface,
          borderTopWidth: layout.borderWidth,
          borderTopColor: theme.colors.border.subtle,
          elevation: 2,
          paddingTop: 6,
          paddingBottom: 8,
        },
        tabBarLabelStyle: {
          fontSize: 12,
          fontWeight: "500",
          letterSpacing: 0.2,
          marginTop: 2,
        },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: "Home",
          tabBarIcon: ({ color, size, focused }) => (
            <TabBarIconContainer
              focused={focused}
              accentSoft={theme.colors.accent.soft}
            >
              <LayoutGrid
                size={Math.max(20, size - 2)}
                color={color}
                strokeWidth={focused ? 2.2 : 1.8}
              />
            </TabBarIconContainer>
          ),
        }}
      />
      <Tabs.Screen
        name="ucam"
        options={{
          title: "UCam",
          tabBarIcon: ({ color, size, focused }) => (
            <TabBarIconContainer
              focused={focused}
              accentSoft={theme.colors.accent.soft}
            >
              <ScanLine
                size={Math.max(20, size - 2)}
                color={color}
                strokeWidth={focused ? 2.2 : 1.8}
              />
            </TabBarIconContainer>
          ),
        }}
      />
      <Tabs.Screen
        name="history"
        options={{
          title: "History",
          tabBarIcon: ({ color, size, focused }) => (
            <TabBarIconContainer
              focused={focused}
              accentSoft={theme.colors.accent.soft}
            >
              <History
                size={Math.max(20, size - 2)}
                color={color}
                strokeWidth={focused ? 2.2 : 1.8}
              />
            </TabBarIconContainer>
          ),
        }}
      />
      <Tabs.Screen
        name="settings"
        options={{
          title: "Settings",
          tabBarIcon: ({ color, size, focused }) => (
            <TabBarIconContainer
              focused={focused}
              accentSoft={theme.colors.accent.soft}
            >
              <Settings
                size={Math.max(20, size - 2)}
                color={color}
                strokeWidth={focused ? 2.2 : 1.8}
              />
            </TabBarIconContainer>
          ),
        }}
      />
    </Tabs>
  );
}
