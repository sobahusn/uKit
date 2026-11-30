import React, { useEffect } from "react";
import { StyleSheet, View } from "react-native";
import Animated, {
  cancelAnimation,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";

export interface CollapsibleSectionHostProps {
  readonly expanded: boolean;
  readonly fallbackHeight?: number | undefined;
  readonly children: React.ReactNode;
}

const COLLAPSE_DURATION_MS = 130;

export function CollapsibleSectionHost({
  expanded,
  fallbackHeight = 56,
  children,
}: CollapsibleSectionHostProps) {
  const measuredHeight = useSharedValue(fallbackHeight);
  const progress = useSharedValue(expanded ? 1 : 0);

  useEffect(() => {
    cancelAnimation(progress);
    progress.set(
      withTiming(expanded ? 1 : 0, { duration: COLLAPSE_DURATION_MS }),
    );
  }, [expanded, progress]);

  const outerStyle = useAnimatedStyle(() => {
    const t = progress.get();
    return {
      height: Math.max(0, measuredHeight.get() * t),
      opacity: t,
    };
  });

  return (
    <Animated.View
      pointerEvents={expanded ? "auto" : "none"}
      style={[styles.outer, outerStyle]}
    >
      <View
        onLayout={(event) => {
          const nextH = Math.ceil(event.nativeEvent.layout.height);
          if (nextH > 0 && Math.abs(measuredHeight.get() - nextH) > 1) {
            measuredHeight.set(nextH);
          }
        }}
        style={styles.inner}
      >
        {children}
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  outer: {
    width: "100%",
    overflow: "hidden",
  },
  inner: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
  },
});
