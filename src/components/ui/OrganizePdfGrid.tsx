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
import { triggerSelectionHaptic } from "../../core/Haptics";
import { requestVisiblePdfThumbnails } from "../../core/pdf/pdfThumbnails";
import type { OrganizePageItem } from "../../features/workspace/Workspace.schema";
import { type AppTheme, layout } from "../../theme/themes";

const GRID_GAP = 10;
const SCROLLBAR_TRACK_WIDTH = 26;
const SCROLLBAR_THUMB_HEIGHT = 44;

const GRID_SPRING = {
  damping: 26,
  stiffness: 380,
  mass: 0.8,
} as const;

const AnimatedTextInput = Animated.createAnimatedComponent(TextInput);

function fireGridHaptic() {
  void triggerSelectionHaptic();
}

interface OrganizePageCardProps {
  readonly item: OrganizePageItem;
  readonly index: number;
  readonly itemCount: number;
  readonly numColumns: number;
  readonly cardWidth: number;
  readonly cardHeight: number;
  readonly theme: AppTheme;
  readonly activeIndex: SharedValue<number>;
  readonly dragX: SharedValue<number>;
  readonly dragY: SharedValue<number>;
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
    cardWidth,
    cardHeight,
    theme,
    activeIndex,
    dragX,
    dragY,
    onReorder,
    onTogglePage,
    onInspectPage,
  }: OrganizePageCardProps) {
    const colStep = cardWidth + GRID_GAP;
    const rowStep = cardHeight + GRID_GAP;
    const maxRow = Math.max(0, Math.ceil(itemCount / numColumns) - 1);

    // Deliberate 220ms long-press activates drag-and-drop so normal swipes scroll smoothly
    const panGesture = Gesture.Pan()
      .activateAfterLongPress(220)
      .onStart(() => {
        activeIndex.set(index);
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
      })
      .onEnd((event) => {
        const from = activeIndex.value;
        activeIndex.set(-1);
        dragX.set(0);
        dragY.set(0);
        if (from !== index) {
          return;
        }
        const originCol = index % numColumns;
        const originRow = Math.floor(index / numColumns);
        const colDelta = Math.round(event.translationX / colStep);
        const rowDelta = Math.round(event.translationY / rowStep);
        const targetCol = Math.max(
          0,
          Math.min(numColumns - 1, originCol + colDelta),
        );
        const targetRow = Math.max(0, Math.min(maxRow, originRow + rowDelta));
        const toIndex = Math.max(
          0,
          Math.min(itemCount - 1, targetRow * numColumns + targetCol),
        );
        if (toIndex !== index) {
          scheduleOnRN(fireGridHaptic);
          scheduleOnRN(onReorder, index, toIndex);
        }
      })
      .onFinalize(() => {
        if (activeIndex.value === index) {
          activeIndex.set(-1);
          dragX.set(0);
          dragY.set(0);
        }
      });

    const animatedStyle = useAnimatedStyle(() => {
      const isDragging = activeIndex.value === index;
      return {
        width: cardWidth,
        height: cardHeight,
        zIndex: isDragging ? 100 : 1,
        elevation: isDragging ? 8 : 1,
        shadowColor: "#000000",
        shadowOpacity: isDragging ? 0.28 : 0,
        shadowRadius: isDragging ? 10 : 0,
        shadowOffset: { width: 0, height: isDragging ? 6 : 0 },
        transform: [
          { translateX: isDragging ? dragX.value : 0 },
          { translateY: isDragging ? dragY.value : 0 },
          { scale: withSpring(isDragging ? 1.05 : 1, GRID_SPRING) },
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

  const activeIndex = useSharedValue(-1);
  const dragX = useSharedValue(0);
  const dragY = useSharedValue(0);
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
      scheduleOnRN(fireGridHaptic);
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
            cardWidth={cardWidth}
            cardHeight={cardHeight}
            theme={theme}
            activeIndex={activeIndex}
            dragX={dragX}
            dragY={dragY}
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
