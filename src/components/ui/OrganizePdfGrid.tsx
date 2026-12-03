import { Check, FileText, ZoomIn } from "lucide-react-native";
import React from "react";
import {
  FlatList,
  Image,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  type TextInputProps,
  View,
  useWindowDimensions,
} from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, {
  type SharedValue,
  useAnimatedProps,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";
import {
  triggerLightHaptic,
  triggerSelectionHaptic,
} from "../../core/Haptics";
import { requestVisiblePdfThumbnails } from "../../core/pdf/pdfThumbnails";
import type { OrganizePageItem } from "../../features/workspace/Workspace.schema";
import { type AppTheme, layout } from "../../theme/themes";

const GRID_GAP = 10;
const SCROLLBAR_TRACK_WIDTH = 26;
const SCROLLBAR_THUMB_HEIGHT = 44;

const LIFT_SPRING = {
  damping: 20,
  stiffness: 320,
} as const;

const NEIGHBOR_SPRING = {
  damping: 24,
  stiffness: 340,
  mass: 0.8,
} as const;

const AnimatedTextInput = Animated.createAnimatedComponent(TextInput);

function fireLightHaptic() {
  void triggerLightHaptic();
}

function fireSnapHaptic() {
  void triggerSelectionHaptic();
}

function setListScrollEnabled(enabled: boolean) {
  listRegistry.flatList?.setNativeProps({ scrollEnabled: enabled });
}

interface OrganizePageCardProps {
  readonly item: OrganizePageItem;
  readonly index: number;
  readonly itemCount: number;
  readonly numColumns: number;
  readonly fullscreen: boolean;
  readonly cardWidth: number;
  readonly cardHeight: number;
  readonly theme: AppTheme;
  readonly activeDragIndex: SharedValue<number>;
  readonly hoveredTargetIndex: SharedValue<number>;
  readonly dragTranslateX: SharedValue<number>;
  readonly dragTranslateY: SharedValue<number>;
  readonly onReorder: (fromIndex: number, toIndex: number) => void;
  readonly onTogglePage: (pageIndex: number) => void;
  readonly onInspectPage: (pageNumber: number) => void;
}

const OrganizePageCard = React.memo(
  function OrganizePageCard({
    item,
    index,
    itemCount,
    numColumns,
    fullscreen,
    cardWidth,
    cardHeight,
    theme,
    activeDragIndex,
    hoveredTargetIndex,
    dragTranslateX,
    dragTranslateY,
    onReorder,
    onTogglePage,
    onInspectPage,
  }: OrganizePageCardProps) {
    const colStep = cardWidth + GRID_GAP;
    const rowStep = cardHeight + GRID_GAP;
    const maxRow = Math.max(0, Math.ceil(itemCount / numColumns) - 1);

    // 110ms fast long-press lifts immediately without conflicting with quick vertical flick scrolls
    const panGesture = Gesture.Pan()
      .activateAfterLongPress(110)
      .onStart(() => {
        activeDragIndex.set(index);
        hoveredTargetIndex.set(index);
        dragTranslateX.set(0);
        dragTranslateY.set(0);
        scheduleOnRN(setListScrollEnabled, false);
        scheduleOnRN(fireLightHaptic);
      })
      .onUpdate((event) => {
        if (activeDragIndex.value !== index) {
          return;
        }
        // 1:1 UI-thread translation with zero spring lag
        dragTranslateX.set(event.translationX);
        dragTranslateY.set(event.translationY);

        const originCol = index % numColumns;
        const originRow = Math.floor(index / numColumns);
        const colDelta = Math.round(event.translationX / colStep);
        const rowDelta = Math.round(event.translationY / rowStep);
        const targetCol = Math.max(
          0,
          Math.min(numColumns - 1, originCol + colDelta),
        );
        const targetRow = Math.max(0, Math.min(maxRow, originRow + rowDelta));
        const nextHover = Math.max(
          0,
          Math.min(itemCount - 1, targetRow * numColumns + targetCol),
        );

        if (nextHover !== hoveredTargetIndex.value) {
          hoveredTargetIndex.set(nextHover);
          scheduleOnRN(fireSnapHaptic);
        }
      })
      .onFinalize(() => {
        const from = activeDragIndex.value;
        const to = hoveredTargetIndex.value;
        if (from === index) {
          activeDragIndex.set(-1);
          hoveredTargetIndex.set(-1);
          dragTranslateX.set(0);
          dragTranslateY.set(0);
          scheduleOnRN(setListScrollEnabled, fullscreen);
          if (to >= 0 && to !== from) {
            scheduleOnRN(fireLightHaptic);
            scheduleOnRN(onReorder, from, to);
          }
        }
      });

    const animatedStyle = useAnimatedStyle(() => {
      const from = activeDragIndex.value;
      const to = hoveredTargetIndex.value;
      const isDragging = from === index;

      if (isDragging) {
        return {
          width: cardWidth,
          height: cardHeight,
          zIndex: 999,
          elevation: 12,
          shadowColor: "#000000",
          shadowOpacity: 0.3,
          shadowRadius: 12,
          shadowOffset: { width: 0, height: 8 },
          transform: [
            { translateX: dragTranslateX.value },
            { translateY: dragTranslateY.value },
            { scale: withSpring(1.06, LIFT_SPRING) },
          ],
        };
      }

      let visualIndex = index;
      if (from >= 0 && to >= 0 && from !== to) {
        if (from < to && index > from && index <= to) {
          visualIndex = index - 1;
        } else if (from > to && index >= to && index < from) {
          visualIndex = index + 1;
        }
      }

      const originCol = index % numColumns;
      const originRow = Math.floor(index / numColumns);
      const visualCol = visualIndex % numColumns;
      const visualRow = Math.floor(visualIndex / numColumns);
      const deltaX = (visualCol - originCol) * colStep;
      const deltaY = (visualRow - originRow) * rowStep;

      return {
        width: cardWidth,
        height: cardHeight,
        zIndex: 1,
        elevation: 1,
        shadowColor: "#000000",
        shadowOpacity: 0,
        shadowRadius: 0,
        shadowOffset: { width: 0, height: 0 },
        transform: [
          { translateX: withSpring(deltaX, NEIGHBOR_SPRING) },
          { translateY: withSpring(deltaY, NEIGHBOR_SPRING) },
          { scale: withSpring(1, LIFT_SPRING) },
        ],
      };
    });

    return (
      <Animated.View style={animatedStyle}>
        <GestureDetector gesture={panGesture}>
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
              <View
                style={[
                  styles.skeletonBox,
                  { backgroundColor: theme.colors.bg.tonal },
                ]}
              >
                <Text
                  style={{
                    fontSize: 10,
                    fontWeight: "600",
                    color: theme.colors.ink.secondary,
                  }}
                >
                  {`Page ${item.pageNumber}`}
                </Text>
              </View>
            ) : (
              <View style={styles.fallbackBody}>
                <FileText
                  size={22}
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
  },
  (prev, next) =>
    prev.item.pageIndex === next.item.pageIndex &&
    prev.item.pageNumber === next.item.pageNumber &&
    prev.item.uri === next.item.uri &&
    prev.item.kept === next.item.kept &&
    prev.item.loading === next.item.loading &&
    prev.index === next.index &&
    prev.itemCount === next.itemCount &&
    prev.numColumns === next.numColumns &&
    prev.fullscreen === next.fullscreen &&
    prev.cardWidth === next.cardWidth &&
    prev.cardHeight === next.cardHeight &&
    prev.theme.id === next.theme.id,
);

export interface OrganizePdfGridHostProps {
  readonly pages: readonly OrganizePageItem[];
  readonly fullscreen: boolean;
  readonly theme: AppTheme;
  readonly onReorder: (fromIndex: number, toIndex: number) => void;
  readonly onTogglePage: (pageIndex: number) => void;
  readonly onInspectPage: (pageNumber: number) => void;
}

const listRegistry = {
  flatList: null as FlatList<OrganizePageItem> | null,
};

export function OrganizePdfGridHost({
  pages,
  fullscreen,
  theme,
  onReorder,
  onTogglePage,
  onInspectPage,
}: OrganizePdfGridHostProps) {
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();
  const numColumns = fullscreen ? 2 : 3;
  const targetThumbWidth = fullscreen ? 420 : 280;
  const displayPages = !fullscreen && pages.length > 9 ? pages.slice(0, 9) : pages;
  const horizontalContainerPadding = fullscreen
    ? layout.screenPaddingH * 2
    : layout.screenPaddingH * 2 + 32;
  const showScrollbar = fullscreen && displayPages.length > numColumns * 2;
  const scrollbarAllowance = showScrollbar ? SCROLLBAR_TRACK_WIDTH + 6 : 0;

  const availableWidth = Math.max(
    220,
    windowWidth - horizontalContainerPadding - scrollbarAllowance,
  );
  const cardWidth = Math.floor(
    (availableWidth - GRID_GAP * (numColumns - 1)) / numColumns,
  );
  // 2-col Full-Screen uses crisp A4 ~1.414 ratio; 3-col Compact uses 1.32 ratio
  const cardHeight = Math.round(cardWidth * (fullscreen ? 1.414 : 1.32));
  const rowHeight = cardHeight + GRID_GAP;
  const totalRows = Math.max(1, Math.ceil(displayPages.length / numColumns));
  const contentHeight = totalRows * rowHeight;

  const viewportHeight = fullscreen
    ? Math.max(320, windowHeight - 250)
    : contentHeight;
  const maxScrollOffset = Math.max(1, contentHeight - viewportHeight);

  const activeDragIndex = useSharedValue(-1);
  const hoveredTargetIndex = useSharedValue(-1);
  const dragTranslateX = useSharedValue(0);
  const dragTranslateY = useSharedValue(0);
  const scrollRatio = useSharedValue(0);
  const isScrubbing = useSharedValue(0);

  const trackHeight = Math.max(120, viewportHeight - 12);
  const usableTrack = Math.max(1, trackHeight - SCROLLBAR_THUMB_HEIGHT);

  const scrollToRatio = (ratio: number) => {
    const clamped = Math.max(0, Math.min(1, ratio));
    listRegistry.flatList?.scrollToOffset({
      offset: clamped * maxScrollOffset,
      animated: false,
    });
  };

  const scrollbarGesture = Gesture.Pan()
    .minDistance(0)
    .onBegin((event) => {
      isScrubbing.set(1);
      const nextRatio = Math.max(0, Math.min(1, event.y / usableTrack));
      scrollRatio.set(nextRatio);
      scheduleOnRN(fireSnapHaptic);
      scheduleOnRN(scrollToRatio, nextRatio);
    })
    .onUpdate((event) => {
      const nextRatio = Math.max(0, Math.min(1, event.y / usableTrack));
      scrollRatio.set(nextRatio);
      scheduleOnRN(scrollToRatio, nextRatio);
    })
    .onEnd(() => {
      isScrubbing.set(0);
    })
    .onFinalize(() => {
      isScrubbing.set(0);
    });

  const thumbAnimatedStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: scrollRatio.value * usableTrack }],
    opacity: isScrubbing.value > 0 ? 1 : 0.72,
  }));

  const pillAnimatedStyle = useAnimatedStyle(() => ({
    opacity: isScrubbing.value,
    transform: [
      {
        translateY: Math.max(
          0,
          Math.min(
            usableTrack,
            scrollRatio.value * usableTrack + SCROLLBAR_THUMB_HEIGHT / 2 - 14,
          ),
        ),
      },
    ],
  }));

  const pillTextAnimatedProps = useAnimatedProps(() => {
    const total = Math.max(1, displayPages.length);
    const currentPage = Math.max(
      1,
      Math.min(total, Math.round(scrollRatio.value * (total - 1)) + 1),
    );
    return {
      text: `Page ${currentPage} / ${total}`,
    } as Partial<TextInputProps>;
  });

  const handleScroll = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    if (isScrubbing.value > 0) return;
    const offsetY = event.nativeEvent.contentOffset.y;
    scrollRatio.set(Math.max(0, Math.min(1, offsetY / maxScrollOffset)));
  };

  const handleViewableItemsChanged = ({
    viewableItems,
  }: {
    readonly viewableItems: readonly {
      readonly item: OrganizePageItem | null;
      readonly isViewable: boolean;
    }[];
  }) => {
    const visiblePageNumbers: number[] = [];
    for (const token of viewableItems) {
      if (token.isViewable && token.item) {
        visiblePageNumbers.push(token.item.pageNumber);
      }
    }
    if (visiblePageNumbers.length > 0) {
      requestVisiblePdfThumbnails(visiblePageNumbers, targetThumbWidth);
    }
  };

  return (
    <View
      style={[
        styles.container,
        fullscreen ? { flex: 1 } : { height: viewportHeight },
      ]}
    >
      <FlatList
        key={`organize-grid-cols-${numColumns}`}
        ref={(node) => {
          listRegistry.flatList = node;
        }}
        data={displayPages}
        numColumns={numColumns}
        scrollEnabled={fullscreen}
        keyExtractor={(item) => `org-page-${item.pageIndex}`}
        windowSize={5}
        maxToRenderPerBatch={6}
        initialNumToRender={8}
        removeClippedSubviews
        showsVerticalScrollIndicator={!showScrollbar && fullscreen}
        scrollEventThrottle={16}
        onScroll={handleScroll}
        viewabilityConfig={{ itemVisiblePercentThreshold: 15 }}
        onViewableItemsChanged={handleViewableItemsChanged}
        getItemLayout={(_data, index) => ({
          length: rowHeight,
          offset: rowHeight * Math.floor(index / numColumns),
          index,
        })}
        columnWrapperStyle={{
          gap: GRID_GAP,
          marginBottom: GRID_GAP,
        }}
        contentContainerStyle={{
          paddingRight: scrollbarAllowance,
          paddingBottom: fullscreen ? 12 : 0,
        }}
        renderItem={({ item, index }) => (
          <OrganizePageCard
            item={item}
            index={index}
            itemCount={displayPages.length}
            numColumns={numColumns}
            fullscreen={fullscreen}
            cardWidth={cardWidth}
            cardHeight={cardHeight}
            theme={theme}
            activeDragIndex={activeDragIndex}
            hoveredTargetIndex={hoveredTargetIndex}
            dragTranslateX={dragTranslateX}
            dragTranslateY={dragTranslateY}
            onReorder={onReorder}
            onTogglePage={onTogglePage}
            onInspectPage={onInspectPage}
          />
        )}
      />

      {showScrollbar ? (
        <>
          <Animated.View
            pointerEvents="none"
            style={[
              styles.floatingPagePill,
              {
                backgroundColor: theme.colors.bg.surface,
                borderColor: theme.colors.accent.primary,
              },
              pillAnimatedStyle,
            ]}
          >
            <AnimatedTextInput
              editable={false}
              defaultValue={`Page 1 / ${pages.length}`}
              animatedProps={pillTextAnimatedProps}
              style={{
                fontSize: 11,
                fontWeight: "700",
                color: theme.colors.accent.primary,
                padding: 0,
                margin: 0,
              }}
            />
          </Animated.View>

          <GestureDetector gesture={scrollbarGesture}>
            <View
              style={[
                styles.scrollbarTrack,
                {
                  height: trackHeight,
                  backgroundColor: theme.colors.bg.elevated,
                },
              ]}
            >
              <Animated.View
                style={[
                  styles.scrollbarThumb,
                  { backgroundColor: theme.colors.accent.primary },
                  thumbAnimatedStyle,
                ]}
              />
            </View>
          </GestureDetector>
        </>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    position: "relative",
    width: "100%",
  },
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
  scrollbarTrack: {
    position: "absolute",
    right: 0,
    top: 4,
    width: SCROLLBAR_TRACK_WIDTH,
    borderRadius: SCROLLBAR_TRACK_WIDTH / 2,
    alignItems: "center",
    opacity: 0.9,
  },
  scrollbarThumb: {
    width: 6,
    height: SCROLLBAR_THUMB_HEIGHT,
    borderRadius: 3,
  },
  floatingPagePill: {
    position: "absolute",
    right: SCROLLBAR_TRACK_WIDTH + 8,
    top: 4,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: layout.radiusPill,
    borderWidth: 1,
    elevation: 4,
  },
});
