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

export interface BottomDrawerHostProps {
  readonly backgroundColor: string;
  readonly handleColor: string;
  readonly borderColor: string;
  readonly onDismiss?: (() => void) | undefined;
  readonly children: React.ReactNode;
}

const SPRING_CONFIG = {
  damping: 24,
  stiffness: 230,
  mass: 0.9,
} as const;

export function BottomDrawerHost({
  backgroundColor,
  handleColor,
  borderColor,
  onDismiss,
  children,
}: BottomDrawerHostProps) {
  const { height: windowHeight } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const compactHeight = Math.max(320, Math.round(windowHeight * 0.65));
  const expandedHeight = Math.max(
    compactHeight + 60,
    Math.round(windowHeight * 0.92),
  );

  const sheetHeight = useSharedValue(compactHeight);
  const translateY = useSharedValue(compactHeight);
  const backdropProgress = useSharedValue(0);
  const startHeight = useSharedValue(compactHeight);
  const startTranslateY = useSharedValue(0);
  const isClosing = useSharedValue(0);
  const hasAnimatedInRef = useRef(false);

  const notifyDismiss = useCallback(() => {
    onDismiss?.();
  }, [onDismiss]);

  const animateDismiss = useCallback(() => {
    if (isClosing.get() === 1) return;
    isClosing.set(1);
    cancelAnimation(translateY);
    cancelAnimation(sheetHeight);
    cancelAnimation(backdropProgress);
    const targetDistance = Math.max(compactHeight, sheetHeight.get());
    backdropProgress.set(withTiming(0, { duration: 190 }));
    translateY.set(
      withTiming(targetDistance, { duration: 210 }, (finished) => {
        if (finished) {
          scheduleOnRN(notifyDismiss);
        }
      }),
    );
  }, [backdropProgress, compactHeight, isClosing, notifyDismiss, sheetHeight, translateY]);

  useEffect(() => {
    if (!hasAnimatedInRef.current) {
      hasAnimatedInRef.current = true;
      isClosing.set(0);
      sheetHeight.set(compactHeight);
      translateY.set(compactHeight);
      backdropProgress.set(0);

      translateY.set(withSpring(0, SPRING_CONFIG));
      backdropProgress.set(withTiming(1, { duration: 220 }));
    } else if (isClosing.get() === 0) {
      if (sheetHeight.get() > expandedHeight) {
        sheetHeight.set(withSpring(expandedHeight, SPRING_CONFIG));
      } else if (sheetHeight.get() < compactHeight) {
        sheetHeight.set(withSpring(compactHeight, SPRING_CONFIG));
      }
    }

    return () => {
      cancelAnimation(translateY);
      cancelAnimation(sheetHeight);
      cancelAnimation(backdropProgress);
    };
  }, [
    backdropProgress,
    compactHeight,
    expandedHeight,
    isClosing,
    sheetHeight,
    translateY,
  ]);

  const toggleSnapPoint = useCallback(() => {
    if (isClosing.get() === 1) return;
    const midpoint = (compactHeight + expandedHeight) / 2;
    const nextHeight =
      sheetHeight.get() > midpoint ? compactHeight : expandedHeight;
    translateY.set(withSpring(0, SPRING_CONFIG));
    sheetHeight.set(withSpring(nextHeight, SPRING_CONFIG));
    backdropProgress.set(withTiming(1, { duration: 180 }));
  }, [
    backdropProgress,
    compactHeight,
    expandedHeight,
    isClosing,
    sheetHeight,
    translateY,
  ]);

  const handleGesture = useMemo(() => {
    const panGesture = Gesture.Pan()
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

        if (projectedHeight >= compactHeight) {
          translateY.set(0);
          const clampedHeight =
            projectedHeight > expandedHeight
              ? expandedHeight + (projectedHeight - expandedHeight) * 0.18
              : projectedHeight;
          sheetHeight.set(clampedHeight);
          backdropProgress.set(1);
        } else {
          sheetHeight.set(compactHeight);
          const nextTranslateY = Math.max(0, compactHeight - projectedHeight);
          translateY.set(nextTranslateY);
          backdropProgress.set(
            interpolate(
              nextTranslateY,
              [0, compactHeight],
              [1, 0],
              Extrapolation.CLAMP,
            ),
          );
        }
      })
      .onEnd((event) => {
        if (isClosing.get() === 1) return;
        const dismissThreshold = compactHeight * 0.26;
        const shouldDismiss =
          translateY.get() > dismissThreshold ||
          (event.velocityY > 700 && sheetHeight.get() <= compactHeight + 24) ||
          event.velocityY > 1300;

        if (shouldDismiss) {
          isClosing.set(1);
          const dropTarget = Math.max(compactHeight, sheetHeight.get());
          backdropProgress.set(withTiming(0, { duration: 170 }));
          translateY.set(
            withTiming(dropTarget, { duration: 190 }, (finished) => {
              if (finished) {
                scheduleOnRN(notifyDismiss);
              }
            }),
          );
          return;
        }

        const midpoint = (compactHeight + expandedHeight) / 2;
        const shouldExpand =
          sheetHeight.get() > midpoint || event.velocityY < -500;
        const snapHeight = shouldExpand ? expandedHeight : compactHeight;

        translateY.set(withSpring(0, SPRING_CONFIG));
        sheetHeight.set(withSpring(snapHeight, SPRING_CONFIG));
        backdropProgress.set(withTiming(1, { duration: 180 }));
      });

    const tapHandleGesture = Gesture.Tap().onEnd((_event, success) => {
      if (success) {
        scheduleOnRN(toggleSnapPoint);
      }
    });

    return Gesture.Exclusive(panGesture, tapHandleGesture);
  }, [
    backdropProgress,
    compactHeight,
    expandedHeight,
    isClosing,
    notifyDismiss,
    sheetHeight,
    startHeight,
    startTranslateY,
    toggleSnapPoint,
    translateY,
  ]);

  const backdropStyle = useAnimatedStyle(() => ({
    opacity: interpolate(
      backdropProgress.get(),
      [0, 1],
      [0, 0.56],
      Extrapolation.CLAMP,
    ),
  }));

  const sheetStyle = useAnimatedStyle(() => ({
    height: sheetHeight.get(),
    transform: [{ translateY: translateY.get() }],
  }));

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
          <GestureDetector gesture={handleGesture}>
            <View
              accessibilityRole="adjustable"
              accessibilityLabel="Workspace drawer drag handle"
              accessibilityHint="Swipe up or down to resize or dismiss workspace"
              style={styles.handleZone}
            >
              <View style={[styles.handlePill, { backgroundColor: handleColor }]} />
            </View>
          </GestureDetector>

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
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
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
  handleZone: {
    width: "100%",
    alignItems: "center",
    justifyContent: "center",
    paddingTop: 10,
    paddingBottom: 6,
  },
  handlePill: {
    width: 42,
    height: 4,
    borderRadius: 999,
  },
  content: {
    flex: 1,
  },
});
