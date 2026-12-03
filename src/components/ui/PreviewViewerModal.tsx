import { CheckCircle2, ChevronLeft, ChevronRight, X } from "lucide-react-native";
import { useCallback, useEffect, useMemo } from "react";
import {
  Modal as RNModal,
  Pressable,
  Image as RNImage,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from "react-native";
import {
  Gesture,
  GestureDetector,
  GestureHandlerRootView,
} from "react-native-gesture-handler";
import Animated, {
  cancelAnimation,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { type AppTheme, layout } from "../../theme/themes";

export interface PreviewViewerModalHostProps {
  readonly uri: string | null;
  readonly title: string;
  readonly subtitle?: string | undefined;
  readonly emptyMessage?: string | undefined;
  readonly canPrev: boolean;
  readonly canNext: boolean;
  readonly selectLabel?: string | undefined;
  readonly isSelected?: boolean | undefined;
  readonly theme: AppTheme;
  readonly onClose: () => void;
  readonly onPrev?: (() => void) | undefined;
  readonly onNext?: (() => void) | undefined;
  readonly onToggleSelect?: (() => void) | undefined;
}

const ZOOM_SPRING = {
  damping: 26,
  stiffness: 380,
  mass: 0.8,
} as const;

function clampWorklet(val: number, min: number, max: number): number {
  "worklet";
  return Math.max(min, Math.min(max, val));
}

export function PreviewViewerModalHost({
  uri,
  title,
  subtitle,
  emptyMessage,
  canPrev,
  canNext,
  selectLabel,
  isSelected,
  theme,
  onClose,
  onPrev,
  onNext,
  onToggleSelect,
}: PreviewViewerModalHostProps) {
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();
  const insets = useSafeAreaInsets();

  const canvasW = Math.max(240, windowWidth - 16);
  const canvasH = Math.max(280, windowHeight - insets.top - insets.bottom - 148);

  const scale = useSharedValue(1);
  const savedScale = useSharedValue(1);
  const translateX = useSharedValue(0);
  const translateY = useSharedValue(0);
  const savedTranslateX = useSharedValue(0);
  const savedTranslateY = useSharedValue(0);

  const resetZoom = useCallback(() => {
    scale.set(withSpring(1, ZOOM_SPRING));
    savedScale.set(1);
    translateX.set(withSpring(0, ZOOM_SPRING));
    translateY.set(withSpring(0, ZOOM_SPRING));
    savedTranslateX.set(0);
    savedTranslateY.set(0);
  }, [savedScale, savedTranslateX, savedTranslateY, scale, translateX, translateY]);

  useEffect(() => {
    cancelAnimation(scale);
    cancelAnimation(translateX);
    cancelAnimation(translateY);
    scale.set(1);
    savedScale.set(1);
    translateX.set(0);
    translateY.set(0);
    savedTranslateX.set(0);
    savedTranslateY.set(0);
  }, [savedScale, savedTranslateX, savedTranslateY, scale, translateX, translateY, uri, title]);

  const viewerGesture = useMemo(() => {
    const pinchGesture = Gesture.Pinch()
      .onUpdate((event) => {
        const nextScale = clampWorklet(savedScale.get() * event.scale, 1, 4);
        scale.set(nextScale);
      })
      .onEnd(() => {
        const current = scale.get();
        if (current < 1.06) {
          scale.set(withSpring(1, ZOOM_SPRING));
          savedScale.set(1);
          translateX.set(withSpring(0, ZOOM_SPRING));
          translateY.set(withSpring(0, ZOOM_SPRING));
          savedTranslateX.set(0);
          savedTranslateY.set(0);
        } else {
          savedScale.set(current);
        }
      });

    const panGesture = Gesture.Pan()
      .onBegin(() => {
        savedTranslateX.set(translateX.get());
        savedTranslateY.set(translateY.get());
      })
      .onUpdate((event) => {
        const currentScale = scale.get();
        if (currentScale <= 1.02) {
          translateX.set(event.translationX * 0.25);
          translateY.set(event.translationY * 0.25);
          return;
        }
        const maxPanX = ((currentScale - 1) * canvasW) / 2 + 24;
        const maxPanY = ((currentScale - 1) * canvasH) / 2 + 24;
        translateX.set(
          clampWorklet(
            savedTranslateX.get() + event.translationX,
            -maxPanX,
            maxPanX,
          ),
        );
        translateY.set(
          clampWorklet(
            savedTranslateY.get() + event.translationY,
            -maxPanY,
            maxPanY,
          ),
        );
      })
      .onEnd(() => {
        const currentScale = scale.get();
        if (currentScale <= 1.02) {
          translateX.set(withSpring(0, ZOOM_SPRING));
          translateY.set(withSpring(0, ZOOM_SPRING));
          savedTranslateX.set(0);
          savedTranslateY.set(0);
        } else {
          savedTranslateX.set(translateX.get());
          savedTranslateY.set(translateY.get());
        }
      });

    const doubleTapGesture = Gesture.Tap()
      .numberOfTaps(2)
      .onEnd((_event, success) => {
        if (!success) return;
        const current = scale.get();
        if (current > 1.25) {
          scale.set(withSpring(1, ZOOM_SPRING));
          savedScale.set(1);
          translateX.set(withSpring(0, ZOOM_SPRING));
          translateY.set(withSpring(0, ZOOM_SPRING));
          savedTranslateX.set(0);
          savedTranslateY.set(0);
        } else {
          scale.set(withSpring(2.5, ZOOM_SPRING));
          savedScale.set(2.5);
        }
      });

    return Gesture.Race(
      doubleTapGesture,
      Gesture.Simultaneous(pinchGesture, panGesture),
    );
  }, [
    canvasH,
    canvasW,
    savedScale,
    savedTranslateX,
    savedTranslateY,
    scale,
    translateX,
    translateY,
  ]);

  const animatedMediaStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: translateX.get() },
      { translateY: translateY.get() },
      { scale: scale.get() },
    ],
  }));

  return (
    <RNModal
      visible
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={onClose}
    >
      <GestureHandlerRootView style={styles.root}>
        {/* Header Bar */}
        <View
          style={[
            styles.headerBar,
            {
              paddingTop: Math.max(12, insets.top + 8),
              borderBottomColor: theme.colors.border.subtle,
            },
          ]}
        >
          <View style={styles.titleBlock}>
            <Text
              numberOfLines={1}
              ellipsizeMode="middle"
              style={styles.headerTitle}
            >
              {title}
            </Text>
            {subtitle ? (
              <Text
                numberOfLines={1}
                ellipsizeMode="middle"
                style={styles.headerSubtitle}
              >
                {subtitle}
              </Text>
            ) : null}
          </View>

          <View style={styles.headerActions}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Reset zoom"
              onPress={resetZoom}
              style={({ pressed }) => [
                styles.pillButton,
                {
                  backgroundColor: "rgba(255, 255, 255, 0.12)",
                  opacity: pressed ? 0.72 : 1,
                },
              ]}
            >
              <Text style={styles.pillText}>1x</Text>
            </Pressable>

            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Close preview viewer"
              onPress={onClose}
              hitSlop={6}
              style={({ pressed }) => [
                styles.closeButton,
                {
                  backgroundColor: "rgba(255, 255, 255, 0.14)",
                  opacity: pressed ? 0.72 : 1,
                },
              ]}
            >
              <X size={18} color="#FFFFFF" strokeWidth={2.2} />
            </Pressable>
          </View>
        </View>

        {/* Pinch & Pan Interactive Viewport */}
        <View style={styles.canvasWrap}>
          {uri !== null ? (
            <GestureDetector gesture={viewerGesture}>
              <Animated.View style={[styles.mediaContainer, animatedMediaStyle]}>
                <RNImage
                  source={{ uri }}
                  resizeMode="contain"
                  style={{ width: canvasW, height: canvasH }}
                />
              </Animated.View>
            </GestureDetector>
          ) : (
            <View style={styles.emptyStage}>
              <Text style={styles.emptyText}>
                {emptyMessage ?? "Preview rendering unavailable for this page."}
              </Text>
            </View>
          )}
        </View>

        {/* Footer Controls */}
        <View
          style={[
            styles.footerBar,
            {
              paddingBottom: Math.max(16, insets.bottom + 10),
              borderTopColor: theme.colors.border.subtle,
            },
          ]}
        >
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Previous item"
            disabled={!canPrev}
            onPress={onPrev}
            style={({ pressed }) => [
              styles.navButton,
              {
                backgroundColor: "rgba(255, 255, 255, 0.12)",
                opacity: !canPrev ? 0.36 : pressed ? 0.72 : 1,
              },
            ]}
          >
            <ChevronLeft size={16} color="#FFFFFF" strokeWidth={2.2} />
            <Text style={styles.navText}>Prev</Text>
          </Pressable>

          {selectLabel !== undefined && onToggleSelect !== undefined ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={selectLabel}
              onPress={onToggleSelect}
              style={({ pressed }) => [
                styles.selectPill,
                {
                  backgroundColor: isSelected
                    ? theme.colors.accent.primary
                    : "rgba(255, 255, 255, 0.12)",
                  opacity: pressed ? 0.78 : 1,
                },
              ]}
            >
              <CheckCircle2
                size={15}
                color={isSelected ? theme.colors.accent.ink : "#FFFFFF"}
                strokeWidth={2.2}
              />
              <Text
                style={[
                  styles.selectText,
                  {
                    color: isSelected ? theme.colors.accent.ink : "#FFFFFF",
                  },
                ]}
              >
                {selectLabel}
              </Text>
            </Pressable>
          ) : (
            <Text style={styles.hintText}>Pinch or double-tap to zoom</Text>
          )}

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Next item"
            disabled={!canNext}
            onPress={onNext}
            style={({ pressed }) => [
              styles.navButton,
              {
                backgroundColor: "rgba(255, 255, 255, 0.12)",
                opacity: !canNext ? 0.36 : pressed ? 0.72 : 1,
              },
            ]}
          >
            <Text style={styles.navText}>Next</Text>
            <ChevronRight size={16} color="#FFFFFF" strokeWidth={2.2} />
          </Pressable>
        </View>
      </GestureHandlerRootView>
    </RNModal>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: "rgba(10, 11, 14, 0.96)",
  },
  headerBar: {
    paddingHorizontal: 16,
    paddingBottom: 12,
    borderBottomWidth: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },
  titleBlock: {
    flex: 1,
    gap: 2,
  },
  headerTitle: {
    fontSize: 16,
    fontWeight: "700",
    color: "#FFFFFF",
  },
  headerSubtitle: {
    fontSize: 12,
    color: "rgba(255, 255, 255, 0.72)",
  },
  headerActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  pillButton: {
    minWidth: 38,
    height: 36,
    paddingHorizontal: 10,
    borderRadius: layout.radiusPill,
    alignItems: "center",
    justifyContent: "center",
  },
  pillText: {
    fontSize: 12.5,
    fontWeight: "700",
    color: "#FFFFFF",
  },
  closeButton: {
    width: 36,
    height: 36,
    borderRadius: layout.radiusPill,
    alignItems: "center",
    justifyContent: "center",
  },
  canvasWrap: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  mediaContainer: {
    alignItems: "center",
    justifyContent: "center",
  },
  emptyStage: {
    padding: 24,
    alignItems: "center",
    justifyContent: "center",
  },
  emptyText: {
    fontSize: 13.5,
    color: "rgba(255, 255, 255, 0.72)",
  },
  footerBar: {
    paddingHorizontal: 16,
    paddingTop: 12,
    borderTopWidth: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },
  navButton: {
    height: 40,
    paddingHorizontal: 14,
    borderRadius: layout.radiusPill,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
  },
  navText: {
    fontSize: 13,
    fontWeight: "600",
    color: "#FFFFFF",
  },
  selectPill: {
    height: 40,
    paddingHorizontal: 14,
    borderRadius: layout.radiusPill,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  selectText: {
    fontSize: 13,
    fontWeight: "700",
  },
  hintText: {
    fontSize: 12,
    color: "rgba(255, 255, 255, 0.68)",
  },
});
