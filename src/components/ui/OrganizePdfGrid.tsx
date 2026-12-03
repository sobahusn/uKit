import { Check, FileText, ZoomIn } from "lucide-react-native";
import { useEffect } from "react";
import {
  Image,
  Pressable,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, {
  type SharedValue,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";
import { triggerSelectionHaptic } from "../../core/Haptics";
import type { OrganizePageItem } from "../../features/workspace/Workspace.schema";
import { type AppTheme, layout } from "../../theme/themes";

const COLUMNS = 3;
const GRID_GAP = 10;

const GRID_SPRING = {
  damping: 26,
  stiffness: 380,
  mass: 0.8,
} as const;

function fireGridHaptic() {
  void triggerSelectionHaptic();
}

function ThumbnailSkeleton({
  theme,
  pageNumber,
}: {
  readonly theme: AppTheme;
  readonly pageNumber: number;
}) {
  const pulse = useSharedValue(0.35);

  useEffect(() => {
    pulse.set(withRepeat(withTiming(0.75, { duration: 650 }), -1, true));
  }, [pulse]);

  const shimmerStyle = useAnimatedStyle(() => ({
    opacity: pulse.value,
  }));

  return (
    <Animated.View
      style={[
        styles.skeletonBox,
        { backgroundColor: theme.colors.bg.tonal },
        shimmerStyle,
      ]}
    >
      <Text
        style={{
          fontSize: 10,
          fontWeight: "600",
          color: theme.colors.ink.secondary,
        }}
      >
        {`Page ${pageNumber}`}
      </Text>
    </Animated.View>
  );
}

interface OrganizePageCardProps {
  readonly item: OrganizePageItem;
  readonly index: number;
  readonly itemCount: number;
  readonly cardWidth: number;
  readonly cardHeight: number;
  readonly theme: AppTheme;
  readonly activeIndex: SharedValue<number>;
  readonly hoverIndex: SharedValue<number>;
  readonly dragX: SharedValue<number>;
  readonly dragY: SharedValue<number>;
  readonly onReorder: (fromIndex: number, toIndex: number) => void;
  readonly onTogglePage: (pageIndex: number) => void;
  readonly onInspectPage: (pageNumber: number) => void;
}

function OrganizePageCard({
  item,
  index,
  itemCount,
  cardWidth,
  cardHeight,
  theme,
  activeIndex,
  hoverIndex,
  dragX,
  dragY,
  onReorder,
  onTogglePage,
  onInspectPage,
}: OrganizePageCardProps) {
  const colStep = cardWidth + GRID_GAP;
  const rowStep = cardHeight + GRID_GAP;
  const maxRow = Math.max(0, Math.ceil(itemCount / COLUMNS) - 1);

  const longPressGesture = Gesture.LongPress()
    .minDuration(340)
    .maxDistance(10)
    .onStart(() => {
      scheduleOnRN(fireGridHaptic);
      scheduleOnRN(onInspectPage, item.pageNumber);
    });

  const panGesture = Gesture.Pan()
    .minDistance(8)
    .onBegin(() => {
      activeIndex.set(index);
      hoverIndex.set(index);
      dragX.set(0);
      dragY.set(0);
      scheduleOnRN(fireGridHaptic);
    })
    .onUpdate((event) => {
      if (activeIndex.value !== index) {
        return;
      }
      dragX.set(event.translationX);
      dragY.set(event.translationY);

      const originCol = index % COLUMNS;
      const originRow = Math.floor(index / COLUMNS);
      const targetCol = Math.max(
        0,
        Math.min(
          COLUMNS - 1,
          Math.round((originCol * colStep + event.translationX) / colStep),
        ),
      );
      const targetRow = Math.max(
        0,
        Math.min(
          maxRow,
          Math.round((originRow * rowStep + event.translationY) / rowStep),
        ),
      );
      const nextHover = Math.max(
        0,
        Math.min(itemCount - 1, targetRow * COLUMNS + targetCol),
      );

      if (nextHover !== hoverIndex.value) {
        hoverIndex.set(nextHover);
        scheduleOnRN(fireGridHaptic);
      }
    })
    .onEnd(() => {
      const from = activeIndex.value;
      const to = hoverIndex.value;
      activeIndex.set(-1);
      hoverIndex.set(-1);
      dragX.set(0);
      dragY.set(0);
      if (from >= 0 && to >= 0 && from !== to) {
        scheduleOnRN(onReorder, from, to);
      }
    })
    .onFinalize(() => {
      if (activeIndex.value === index) {
        activeIndex.set(-1);
        hoverIndex.set(-1);
        dragX.set(0);
        dragY.set(0);
      }
    });

  const composedGesture = Gesture.Race(longPressGesture, panGesture);

  const animatedStyle = useAnimatedStyle(() => {
    const isDragging = activeIndex.value === index;
    const originCol = index % COLUMNS;
    const originRow = Math.floor(index / COLUMNS);
    const baseLeft = originCol * colStep;
    const baseTop = originRow * rowStep;

    if (isDragging) {
      return {
        position: "absolute",
        left: baseLeft,
        top: baseTop,
        width: cardWidth,
        height: cardHeight,
        zIndex: 100,
        elevation: 8,
        shadowColor: "#000000",
        shadowOpacity: 0.25,
        shadowRadius: 10,
        shadowOffset: { width: 0, height: 6 },
        transform: [
          { translateX: dragX.value },
          { translateY: dragY.value },
          { scale: withSpring(1.05, GRID_SPRING) },
        ],
      };
    }

    let visualIndex = index;
    const from = activeIndex.value;
    const to = hoverIndex.value;
    if (from >= 0 && to >= 0 && from !== to) {
      if (from < to && index > from && index <= to) {
        visualIndex = index - 1;
      } else if (from > to && index >= to && index < from) {
        visualIndex = index + 1;
      }
    }

    const visualCol = visualIndex % COLUMNS;
    const visualRow = Math.floor(visualIndex / COLUMNS);
    const deltaX = (visualCol - originCol) * colStep;
    const deltaY = (visualRow - originRow) * rowStep;

    return {
      position: "absolute",
      left: baseLeft,
      top: baseTop,
      width: cardWidth,
      height: cardHeight,
      zIndex: 1,
      elevation: 1,
      transform: [
        { translateX: withSpring(deltaX, GRID_SPRING) },
        { translateY: withSpring(deltaY, GRID_SPRING) },
        { scale: withSpring(1, GRID_SPRING) },
      ],
    };
  });

  return (
    <Animated.View style={animatedStyle}>
      <GestureDetector gesture={composedGesture}>
        <View
          style={[
            styles.card,
            {
              backgroundColor: theme.colors.bg.elevated,
              borderColor: item.kept
                ? theme.colors.accent.primary
                : theme.colors.border.subtle,
              opacity: item.kept ? 1 : 0.42,
            },
          ]}
        >
          {item.uri !== null ? (
            <Image
              source={{ uri: item.uri }}
              resizeMode="cover"
              style={styles.thumbnail}
            />
          ) : item.loading ? (
            <ThumbnailSkeleton theme={theme} pageNumber={item.pageNumber} />
          ) : (
            <View style={styles.fallbackBody}>
              <FileText
                size={24}
                color={
                  item.kept
                    ? theme.colors.accent.primary
                    : theme.colors.ink.secondary
                }
                strokeWidth={1.7}
              />
              <Text
                style={{
                  fontSize: 11,
                  fontWeight: "600",
                  color: theme.colors.ink.secondary,
                  marginTop: 4,
                }}
              >
                {`Page ${item.pageNumber}`}
              </Text>
            </View>
          )}

          {/* Top-left Zoom / Inspect button */}
          <Pressable
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel={`Zoom page ${item.pageNumber}`}
            onPress={() => onInspectPage(item.pageNumber)}
            style={[
              styles.zoomToggle,
              {
                backgroundColor: theme.colors.bg.surface,
                borderColor: theme.colors.border.subtle,
              },
            ]}
          >
            <ZoomIn
              size={12}
              color={theme.colors.ink.primary}
              strokeWidth={2.2}
            />
          </Pressable>

          {/* Top-right selection check toggle */}
          <Pressable
            hitSlop={8}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: item.kept }}
            accessibilityLabel={`Toggle page ${item.pageNumber} (${item.kept ? "kept" : "excluded"})`}
            onPress={() => onTogglePage(item.pageIndex)}
            style={[
              styles.checkToggle,
              {
                backgroundColor: item.kept
                  ? theme.colors.accent.primary
                  : theme.colors.bg.surface,
                borderColor: item.kept
                  ? theme.colors.accent.primary
                  : theme.colors.border.subtle,
              },
            ]}
          >
            {item.kept ? (
              <Check
                size={12}
                color={theme.colors.accent.ink}
                strokeWidth={2.8}
              />
            ) : null}
          </Pressable>

          {/* Bottom centered page number badge */}
          <View
            style={[
              styles.pageBadge,
              {
                backgroundColor: theme.colors.bg.surface,
                borderColor: theme.colors.border.subtle,
              },
            ]}
          >
            <Text
              style={{
                fontSize: 11,
                fontWeight: "700",
                color: theme.colors.ink.primary,
              }}
            >
              {String(item.pageNumber)}
            </Text>
          </View>
        </View>
      </GestureDetector>
    </Animated.View>
  );
}

export interface OrganizePdfGridHostProps {
  readonly pages: readonly OrganizePageItem[];
  readonly theme: AppTheme;
  readonly onReorder: (fromIndex: number, toIndex: number) => void;
  readonly onTogglePage: (pageIndex: number) => void;
  readonly onInspectPage: (pageNumber: number) => void;
}

export function OrganizePdfGridHost({
  pages,
  theme,
  onReorder,
  onTogglePage,
  onInspectPage,
}: OrganizePdfGridHostProps) {
  const { width: windowWidth } = useWindowDimensions();
  const availableWidth = Math.max(
    240,
    windowWidth - layout.screenPaddingH * 2 - 32,
  );
  const cardWidth = Math.floor(
    (availableWidth - GRID_GAP * (COLUMNS - 1)) / COLUMNS,
  );
  const cardHeight = Math.round(cardWidth * 1.32);

  const activeIndex = useSharedValue(-1);
  const hoverIndex = useSharedValue(-1);
  const dragX = useSharedValue(0);
  const dragY = useSharedValue(0);

  const rows = Math.max(1, Math.ceil(pages.length / COLUMNS));
  const totalHeight =
    rows * cardHeight + Math.max(0, rows - 1) * GRID_GAP;

  return (
    <View style={{ width: availableWidth, height: totalHeight }}>
      {pages.map((item, idx) => (
        <OrganizePageCard
          key={`org-page-${item.pageIndex}`}
          item={item}
          index={idx}
          itemCount={pages.length}
          cardWidth={cardWidth}
          cardHeight={cardHeight}
          theme={theme}
          activeIndex={activeIndex}
          hoverIndex={hoverIndex}
          dragX={dragX}
          dragY={dragY}
          onReorder={onReorder}
          onTogglePage={onTogglePage}
          onInspectPage={onInspectPage}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    flex: 1,
    borderRadius: layout.radiusMd,
    borderWidth: 1.5,
    overflow: "hidden",
    justifyContent: "center",
    alignItems: "center",
  },
  thumbnail: {
    width: "100%",
    height: "100%",
  },
  skeletonBox: {
    flex: 1,
    width: "100%",
    alignItems: "center",
    justifyContent: "center",
  },
  fallbackBody: {
    flex: 1,
    width: "100%",
    alignItems: "center",
    justifyContent: "center",
  },
  zoomToggle: {
    position: "absolute",
    top: 6,
    left: 6,
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  checkToggle: {
    position: "absolute",
    top: 6,
    right: 6,
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 1.5,
    alignItems: "center",
    justifyContent: "center",
  },
  pageBadge: {
    position: "absolute",
    bottom: 6,
    alignSelf: "center",
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: layout.radiusPill,
    borderWidth: 1,
  },
});
