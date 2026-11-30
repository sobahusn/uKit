import { Maximize2, Minimize2 } from "lucide-react-native";
import React, { useCallback, useEffect, useMemo, useRef } from "react";
import {
  Modal as RNModal,
  Pressable,
  StyleSheet,
  View,
  useWindowDimensions,
} from "react-native";
import {
  Gesture,
  GestureDetector,
  GestureHandlerRootView,
} from "react-native-gesture-handler";
import Animated, {
  Extrapolation,
  cancelAnimation,
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { scheduleOnRN } from "react-native-worklets";
import { useAnimatedTheme } from "../../theme/AnimatedThemeContext";

export interface BottomDrawerHostProps {
  readonly fullscreen: boolean;
  readonly backgroundColor: string;
  readonly handleColor: string;
  readonly iconColor: string;
  readonly buttonBgColor: string;
  readonly borderColor: string;
  readonly onDismiss?: (() => void) | undefined;
  readonly onToggleFullscreen?: ((fullscreen: boolean) => void) | undefined;
  readonly children: React.ReactNode;
}

const DRAWER_SPRING = {
  damping: 26,
  stiffness: 380,
  mass: 0.8,
} as const;

const DRAWER_TRANSITION_MS = 150;
const HEADER_HANDLE_HEIGHT = 44;

export function BottomDrawerHost({
  fullscreen,
  backgroundColor,
  handleColor,
  iconColor,
  buttonBgColor,
  borderColor,
  onDismiss,
  onToggleFullscreen,
  children,
}: BottomDrawerHostProps) {
  const { height: windowHeight } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const animatedTheme = useAnimatedTheme();
  const halfHeight = Math.max(360, Math.round(windowHeight * 0.72));
  const fullHeight = Math.max(halfHeight + 40, Math.round(windowHeight));

  const sheetHeight = useSharedValue(fullscreen ? fullHeight : halfHeight);
  const translateY = useSharedValue(halfHeight);
  const backdropProgress = useSharedValue(0);
  const startHeight = useSharedValue(halfHeight);
  const startTranslateY = useSharedValue(0);
  const isClosing = useSharedValue(0);
  const hasAnimatedInRef = useRef(false);

  const notifyDismiss = useCallback(() => {
    onDismiss?.();
  }, [onDismiss]);

  const syncFullscreen = useCallback(
    (nextFullscreen: boolean) => {
      onToggleFullscreen?.(nextFullscreen);
    },
    [onToggleFullscreen],
  );

  const animateDismiss = useCallback(() => {
    if (isClosing.get() === 1) return;
    isClosing.set(1);
    cancelAnimation(translateY);
    cancelAnimation(sheetHeight);
    cancelAnimation(backdropProgress);
    const targetDistance = Math.max(halfHeight, sheetHeight.get());
    backdropProgress.set(withTiming(0, { duration: DRAWER_TRANSITION_MS }));
    translateY.set(
      withTiming(
        targetDistance,
        { duration: DRAWER_TRANSITION_MS },
        (finished) => {
          if (finished) {
            scheduleOnRN(notifyDismiss);
          }
        },
      ),
    );
  }, [
    backdropProgress,
    halfHeight,
    isClosing,
    notifyDismiss,
    sheetHeight,
    translateY,
  ]);

  useEffect(() => {
    const targetHeight = fullscreen ? fullHeight : halfHeight;
    if (!hasAnimatedInRef.current) {
      hasAnimatedInRef.current = true;
      isClosing.set(0);
      sheetHeight.set(targetHeight);
      translateY.set(targetHeight);
      backdropProgress.set(0);

      translateY.set(withSpring(0, DRAWER_SPRING));
      backdropProgress.set(withTiming(1, { duration: DRAWER_TRANSITION_MS }));
    } else if (isClosing.get() === 0) {
      translateY.set(withSpring(0, DRAWER_SPRING));
      sheetHeight.set(withSpring(targetHeight, DRAWER_SPRING));
      backdropProgress.set(withTiming(1, { duration: DRAWER_TRANSITION_MS }));
    }
  }, [
    backdropProgress,
    fullHeight,
    fullscreen,
    halfHeight,
    isClosing,
    sheetHeight,
    translateY,
  ]);

  useEffect(() => {
    return () => {
      cancelAnimation(translateY);
      cancelAnimation(sheetHeight);
      cancelAnimation(backdropProgress);
    };
  }, [backdropProgress, sheetHeight, translateY]);

  const handleToggleFullscreen = useCallback(() => {
    if (isClosing.get() === 1) return;
    const nextFullscreen = !fullscreen;
    const nextHeight = nextFullscreen ? fullHeight : halfHeight;
    translateY.set(withSpring(0, DRAWER_SPRING));
    sheetHeight.set(withSpring(nextHeight, DRAWER_SPRING));
    backdropProgress.set(withTiming(1, { duration: DRAWER_TRANSITION_MS }));
    syncFullscreen(nextFullscreen);
  }, [
    backdropProgress,
    fullHeight,
    fullscreen,
    halfHeight,
    isClosing,
    sheetHeight,
    syncFullscreen,
    translateY,
  ]);

  const handlePanGesture = useMemo(
    () =>
      Gesture.Pan()
        .minDistance(4)
        .activeOffsetY([-4, 4])
        .onBegin(() => {
          if (isClosing.get() === 1) return;
          cancelAnimation(translateY);
          cancelAnimation(sheetHeight);
          startHeight.set(sheetHeight.get());
          startTranslateY.set(translateY.get());
        })
        .onUpdate((event) => {
          if (isClosing.get() === 1) return;
          const projectedHeight =
            startHeight.get() - startTranslateY.get() - event.translationY;

          if (projectedHeight >= halfHeight) {
            translateY.set(0);
            sheetHeight.set(
              Math.max(halfHeight, Math.min(fullHeight, projectedHeight)),
            );
            backdropProgress.set(1);
          } else {
            sheetHeight.set(halfHeight);
            const nextTranslateY = Math.max(0, halfHeight - projectedHeight);
            translateY.set(nextTranslateY);
            backdropProgress.set(
              interpolate(
                nextTranslateY,
                [0, halfHeight],
                [1, 0],
                Extrapolation.CLAMP,
              ),
            );
          }
        })
        .onEnd((event) => {
          if (isClosing.get() === 1) return;
          const currentTranslateY = translateY.get();
          const currentHeight = sheetHeight.get();
          const midpoint = (halfHeight + fullHeight) / 2;

          // If pulled down below 72% snap or fast downward flick from 72%, dismiss smoothly
          const shouldDismiss =
            currentTranslateY > halfHeight * 0.22 ||
            (event.velocityY > 550 &&
              (currentTranslateY > 0 || startHeight.get() <= halfHeight + 36)) ||
            event.velocityY > 1250;

          if (shouldDismiss) {
            isClosing.set(1);
            const dropTarget = Math.max(halfHeight, currentHeight);
            backdropProgress.set(
              withTiming(0, { duration: DRAWER_TRANSITION_MS }),
            );
            translateY.set(
              withTiming(
                dropTarget,
                { duration: DRAWER_TRANSITION_MS },
                (finished) => {
                  if (finished) {
                    scheduleOnRN(notifyDismiss);
                  }
                },
              ),
            );
            return;
          }

          // Responsive snap between 72% (half) and 100% (full-screen); never stops mid-screen
          const shouldExpand =
            event.velocityY < -450 ||
            (event.velocityY <= 550 && currentHeight >= midpoint);
          const snapHeight = shouldExpand ? fullHeight : halfHeight;

          translateY.set(withSpring(0, DRAWER_SPRING));
          sheetHeight.set(withSpring(snapHeight, DRAWER_SPRING));
          backdropProgress.set(
            withTiming(1, { duration: DRAWER_TRANSITION_MS }),
          );
          scheduleOnRN(syncFullscreen, shouldExpand);
        })
        .onFinalize((_event, success) => {
          if (!success && isClosing.get() === 0) {
            const midpoint = (halfHeight + fullHeight) / 2;
            const snapFull = sheetHeight.get() >= midpoint;
            translateY.set(withSpring(0, DRAWER_SPRING));
            sheetHeight.set(
              withSpring(snapFull ? fullHeight : halfHeight, DRAWER_SPRING),
            );
            backdropProgress.set(
              withTiming(1, { duration: DRAWER_TRANSITION_MS }),
            );
          }
        }),
    [
      backdropProgress,
      fullHeight,
      halfHeight,
      isClosing,
      notifyDismiss,
      sheetHeight,
      startHeight,
      startTranslateY,
      syncFullscreen,
      translateY,
    ],
  );

  const backdropStyle = useAnimatedStyle(() => ({
    opacity: interpolate(
      backdropProgress.get(),
      [0, 1],
      [0, 0.56],
      Extrapolation.CLAMP,
    ),
  }));

  const sheetStyle = useAnimatedStyle(() => {
    const currentH = sheetHeight.get();
    const topRadius = interpolate(
      currentH,
      [halfHeight, fullHeight],
      [28, 0],
      Extrapolation.CLAMP,
    );
    const safeTopPadding = interpolate(
      currentH,
      [halfHeight, fullHeight],
      [0, insets.top],
      Extrapolation.CLAMP,
    );
    return {
      height: currentH,
      borderTopLeftRadius: topRadius,
      borderTopRightRadius: topRadius,
      paddingTop: safeTopPadding,
      backgroundColor: animatedTheme
        ? animatedTheme.colors.bgCanvas.get()
        : backgroundColor,
      borderColor: animatedTheme
        ? animatedTheme.colors.borderSubtle.get()
        : borderColor,
      transform: [{ translateY: translateY.get() }],
    };
  });

  return (
    <RNModal
      visible
      transparent
      animationType="none"
      statusBarTranslucent
      onRequestClose={animateDismiss}
    >
      <GestureHandlerRootView style={styles.root}>
        <Animated.View
          pointerEvents="none"
          style={[styles.backdrop, backdropStyle]}
        />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Close workspace backdrop"
          onPress={animateDismiss}
          style={styles.backdropPressTarget}
        />

        <Animated.View
          style={[
            styles.sheet,
            {
              backgroundColor,
              borderColor,
              paddingBottom: Math.max(0, insets.bottom),
            },
            sheetStyle,
          ]}
        >
          <View style={styles.headerHandleBar}>
            <View style={styles.handleSpacer} />

            <GestureDetector gesture={handlePanGesture}>
              <View
                accessibilityRole="adjustable"
                accessibilityLabel="Workspace drawer drag handle"
                accessibilityHint="Drag up for full screen or down to dismiss workspace"
                style={styles.handleZone}
              >
                <View
                  style={[styles.handlePill, { backgroundColor: handleColor }]}
                />
              </View>
            </GestureDetector>

            <Pressable
              accessibilityRole="button"
              accessibilityLabel={
                fullscreen
                  ? "Restore drawer height"
                  : "Expand drawer to full screen"
              }
              onPress={handleToggleFullscreen}
              hitSlop={6}
              style={({ pressed }) => [
                styles.fullscreenButton,
                {
                  backgroundColor: buttonBgColor,
                  opacity: pressed ? 0.72 : 1,
                },
              ]}
            >
              {fullscreen ? (
                <Minimize2 size={16} color={iconColor} strokeWidth={2} />
              ) : (
                <Maximize2 size={16} color={iconColor} strokeWidth={2} />
              )}
            </Pressable>
          </View>

          <View style={styles.content}>{children}</View>
        </Animated.View>
      </GestureHandlerRootView>
    </RNModal>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    justifyContent: "flex-end",
  },
  backdrop: {
    position: "absolute",
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: "#000000",
  },
  backdropPressTarget: {
    flex: 1,
  },
  sheet: {
    width: "100%",
    borderTopWidth: 1,
    borderLeftWidth: 1,
    borderRightWidth: 1,
    overflow: "hidden",
    shadowColor: "#000000",
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.24,
    shadowRadius: 16,
    elevation: 16,
  },
  headerHandleBar: {
    height: HEADER_HANDLE_HEIGHT,
    width: "100%",
    paddingHorizontal: 16,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  handleSpacer: {
    width: 34,
    height: 34,
  },
  handleZone: {
    flex: 1,
    height: HEADER_HANDLE_HEIGHT,
    alignItems: "center",
    justifyContent: "center",
  },
  handlePill: {
    width: 44,
    height: 4,
    borderRadius: 999,
  },
  fullscreenButton: {
    width: 34,
    height: 34,
    borderRadius: 999,
    alignItems: "center",
    justifyContent: "center",
  },
  content: {
    flex: 1,
  },
});
