import { Tabs } from "expo-router";
import { History, LayoutGrid, ScanLine, Settings } from "lucide-react-native";
import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import Animated, { useAnimatedStyle } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useActiveTheme } from "../../core/EffectUiRuntime";
import { triggerLightHaptic } from "../../core/Haptics";
import { useAnimatedTheme } from "../../theme/AnimatedThemeContext";
import { layout } from "../../theme/themes";

type AnimatedTabBarProps = Parameters<
  NonNullable<React.ComponentProps<typeof Tabs>["tabBar"]>
>[0];

function renderTabIcon(
  routeName: string,
  color: string,
  focused: boolean,
) {
  const strokeWidth = focused ? 2.2 : 1.8;
  switch (routeName) {
    case "ucam":
      return <ScanLine size={20} color={color} strokeWidth={strokeWidth} />;
    case "history":
      return <History size={20} color={color} strokeWidth={strokeWidth} />;
    case "settings":
      return <Settings size={20} color={color} strokeWidth={strokeWidth} />;
    case "index":
    default:
      return <LayoutGrid size={20} color={color} strokeWidth={strokeWidth} />;
  }
}

function AnimatedTabBar({
  state,
  descriptors,
  emitter,
  navigateToTab,
  insets,
}: AnimatedTabBarProps) {
  const theme = useActiveTheme();
  const animatedTheme = useAnimatedTheme();
  const safeAreaInsets = useSafeAreaInsets();
  const bottomInset = Math.max(0, insets.bottom, safeAreaInsets.bottom);

  const barAnimatedStyle = useAnimatedStyle(() => ({
    backgroundColor: animatedTheme
      ? animatedTheme.colors.bgSurface.get()
      : theme.colors.bg.surface,
    borderTopColor: animatedTheme
      ? animatedTheme.colors.borderSubtle.get()
      : theme.colors.border.subtle,
  }));

  const pillAnimatedStyle = useAnimatedStyle(() => ({
    backgroundColor: animatedTheme
      ? animatedTheme.colors.accentSoft.get()
      : theme.colors.accent.soft,
  }));

  return (
    <Animated.View
      style={[
        {
          width: "100%",
          marginHorizontal: 0,
          borderRadius: 0,
          minHeight: layout.tabBarHeight + bottomInset,
          paddingBottom: Math.max(8, bottomInset),
          paddingTop: 8,
          borderTopWidth: StyleSheet.hairlineWidth,
          flexDirection: "row",
          alignItems: "center",
        },
        barAnimatedStyle,
      ]}
    >
      {state.routes.map((route, idx) => {
        const descriptor = descriptors[route.key];
        const focused = state.index === idx;
        const label =
          typeof descriptor?.options.title === "string"
            ? descriptor.options.title
            : route.name;
        const color = focused
          ? theme.colors.accent.primary
          : theme.colors.ink.secondary;

        const handlePress = () => {
          void triggerLightHaptic();
          const event = emitter.emit({
            type: "tabPress",
            target: route.key,
            canPreventDefault: true,
          });
          if (!focused && !event.defaultPrevented) {
            navigateToTab(route.key);
          }
        };

        const handleLongPress = () => {
          emitter.emit({
            type: "tabLongPress",
            target: route.key,
          });
        };

        return (
          <Pressable
            key={route.key}
            accessibilityRole="tab"
            accessibilityState={focused ? { selected: true } : {}}
            accessibilityLabel={descriptor?.options.tabBarAccessibilityLabel ?? label}
            onPress={handlePress}
            onLongPress={handleLongPress}
            style={({ pressed }) => ({
              flex: 1,
              alignItems: "center",
              justifyContent: "center",
              opacity: pressed ? 0.78 : 1,
            })}
          >
            {focused ? (
              <Animated.View
                style={[
                  {
                    width: 56,
                    height: 30,
                    borderRadius: layout.radiusPill,
                    alignItems: "center",
                    justifyContent: "center",
                  },
                  pillAnimatedStyle,
                ]}
              >
                {renderTabIcon(route.name, color, true)}
              </Animated.View>
            ) : (
              <View
                style={{
                  width: 56,
                  height: 30,
                  borderRadius: layout.radiusPill,
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                {renderTabIcon(route.name, color, false)}
              </View>
            )}
            <Text
              numberOfLines={1}
              style={{
                fontSize: 12,
                fontWeight: focused ? "600" : "500",
                letterSpacing: 0.2,
                marginTop: 2,
                color,
              }}
            >
              {label}
            </Text>
          </Pressable>
        );
      })}
    </Animated.View>
  );
}

function renderAnimatedTabBar(props: AnimatedTabBarProps) {
  return <AnimatedTabBar {...props} />;
}

export default function TabsLayout() {
  return (
    <Tabs
      tabBar={renderAnimatedTabBar}
      screenOptions={{
        headerShown: false,
        sceneStyle: { backgroundColor: "transparent" },
      }}
    >
      <Tabs.Screen name="index" options={{ title: "Home" }} />
      <Tabs.Screen name="ucam" options={{ title: "UCam" }} />
      <Tabs.Screen name="history" options={{ title: "History" }} />
      <Tabs.Screen name="settings" options={{ title: "Settings" }} />
    </Tabs>
  );
}
