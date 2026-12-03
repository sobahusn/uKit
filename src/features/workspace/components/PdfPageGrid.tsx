import { Atom, AtomRegistry } from "effect/reactivity";
import { Check, FileText, ZoomIn } from "lucide-react-native";
import React, { useCallback, useSyncExternalStore } from "react";
import {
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
import {
  FlatList,
  Gesture,
  GestureDetector,
} from "react-native-gesture-handler";
import Animated, {
  type SharedValue,
  useAnimatedProps,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";
import {
  triggerMediumHaptic,
  triggerSelectionHaptic,
} from "../../../core/Haptics";
import { requestVisiblePdfThumbnails } from "../../../core/pdf/pdfThumbnails";
import { type AppTheme, layout } from "../../../theme/themes";
import type {
  OrganizePageItem,
  WorkspaceModelType,
} from "../Workspace.schema";

type WatermarkPosition = WorkspaceModelType["params"]["watermarkPosition"];

export type PdfPageGridMode =
  | "organize"
  | "split"
  | "rotate"
  | "watermark"
  | "merge"
  | "view";

const GRID_GAP = 10;
const SCROLLBAR_RAIL_WIDTH = 24;
const SCROLLBAR_THUMB_MIN_HEIGHT = 36;

const GRID_SPRING = {
  damping: 26,
  stiffness: 380,
  mass: 0.8,
} as const;

const AnimatedTextInput = Animated.createAnimatedComponent(TextInput);

const PDF_GRID_VIEWABILITY_CONFIG = {
  itemVisiblePercentThreshold: 15,
} as const;

const COLUMN_WRAPPER_STYLE = {
  gap: GRID_GAP,
  marginBottom: GRID_GAP,
} as const;

const CONTENT_CONTAINER_STYLE_COMPACT = {
  paddingBottom: 4,
} as const;

const CONTENT_CONTAINER_STYLE_FULLSCREEN = {
  paddingBottom: 12,
} as const;

function pdfGridKeyExtractor(item: OrganizePageItem): string {
  return `pdf-page-${item.pageIndex}`;
}

function fireMediumHaptic() {
  void triggerMediumHaptic();
}

function fireSelectionHaptic() {
  void triggerSelectionHaptic();
}

const gridRefs = {
  flatList: null as FlatList<OrganizePageItem> | null,
};

const pdfGridWidthAtom = Atom.make<number>(0);
const pdfGridWidthRegistry = AtomRegistry.make();
const gridWidthListeners = new Set<() => void>();

function setMeasuredGridWidth(width: number): void {
  const rounded = Math.floor(width);
  if (rounded > 0 && pdfGridWidthRegistry.get(pdfGridWidthAtom) !== rounded) {
    pdfGridWidthRegistry.set(pdfGridWidthAtom, rounded);
    for (const listener of gridWidthListeners) {
      listener();
    }
  }
}

function subscribeGridWidth(listener: () => void): () => void {
  gridWidthListeners.add(listener);
  return () => {
    gridWidthListeners.delete(listener);
  };
}

function getMeasuredGridWidth(): number {
  return pdfGridWidthRegistry.get(pdfGridWidthAtom);
}

function setListScrollEnabled(enabled: boolean) {
  gridRefs.flatList?.setNativeProps({ scrollEnabled: enabled });
}

interface PdfPageCardProps {
  readonly item: OrganizePageItem;
  readonly index: number;
  readonly itemCount: number;
  readonly numColumns: number;
  readonly cardWidth: number;
  readonly cardHeight: number;
  readonly mode: PdfPageGridMode;
  readonly fullscreen: boolean;
  readonly rotateAngle: number;
  readonly watermarkText: string;
  readonly watermarkOpacity: number;
  readonly watermarkPosition: WatermarkPosition;
  readonly theme: AppTheme;
  readonly activeIndex: SharedValue<number>;
  readonly dragX: SharedValue<number>;
  readonly dragY: SharedValue<number>;
  readonly onReorder: (fromIndex: number, toIndex: number) => void;
  readonly onTogglePage: (pageIndex: number, pageNumber: number) => void;
  readonly onInspectPage: (pageNumber: number) => void;
}

interface OrganizeDraggableCardProps {
  readonly index: number;
  readonly itemCount: number;
  readonly numColumns: number;
  readonly cardWidth: number;
  readonly cardHeight: number;
  readonly activeIndex: SharedValue<number>;
  readonly dragX: SharedValue<number>;
  readonly dragY: SharedValue<number>;
  readonly onReorder: (fromIndex: number, toIndex: number) => void;
  readonly children: React.ReactNode;
}

function OrganizeDraggableCard({
  index,
  itemCount,
  numColumns,
  cardWidth,
  cardHeight,
  activeIndex,
  dragX,
  dragY,
  onReorder,
  children,
}: OrganizeDraggableCardProps) {
  const colStep = cardWidth + GRID_GAP;
  const rowStep = cardHeight + GRID_GAP;
  const maxRow = Math.max(0, Math.ceil(itemCount / numColumns) - 1);

  const lastDragX = useSharedValue(0);
  const lastDragY = useSharedValue(0);
  const committedDrop = useSharedValue(0);

  // Deliberate 280ms long-press activates drag-and-drop in Organize mode;
  // any swipe (> 8px) before 280ms fails immediately so FlatList scrolls smoothly.
  const panGesture = Gesture.Pan()
    .activateAfterLongPress(280)
    .failOffsetY([-8, 8])
    .failOffsetX([-8, 8])
    .onStart(() => {
      activeIndex.set(index);
      dragX.set(0);
      dragY.set(0);
      lastDragX.set(0);
      lastDragY.set(0);
      committedDrop.set(0);
      scheduleOnRN(setListScrollEnabled, false);
      scheduleOnRN(fireMediumHaptic);
    })
    .onUpdate((event) => {
      if (activeIndex.value !== index) {
        return;
      }
      dragX.set(event.translationX);
      dragY.set(event.translationY);
      lastDragX.set(event.translationX);
      lastDragY.set(event.translationY);
    })
    .onFinalize(() => {
      if (activeIndex.value !== index) {
        return;
      }
      const tx = lastDragX.value;
      const ty = lastDragY.value;
      activeIndex.set(-1);
      dragX.set(0);
      dragY.set(0);
      scheduleOnRN(setListScrollEnabled, true);

      if (committedDrop.value === 1) {
        return;
      }
      committedDrop.set(1);

      const originCol = index % numColumns;
      const originRow = Math.floor(index / numColumns);
      const colDelta = Math.round(tx / colStep);
      const rowDelta = Math.round(ty / rowStep);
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
        scheduleOnRN(fireSelectionHaptic);
        scheduleOnRN(onReorder, index, toIndex);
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
      <GestureDetector gesture={panGesture}>{children}</GestureDetector>
    </Animated.View>
  );
}

const PdfPageCard = React.memo(
  function PdfPageCard({
    item,
    index,
    itemCount,
    numColumns,
    cardWidth,
    cardHeight,
    mode,
    fullscreen,
    rotateAngle,
    watermarkText,
    watermarkOpacity,
    watermarkPosition,
    theme,
    activeIndex,
    dragX,
    dragY,
    onReorder,
    onTogglePage,
    onInspectPage,
  }: PdfPageCardProps) {
    const isOrganize = mode === "organize";
    const isSelectable = mode === "organize" || mode === "split";
    const trimmedWatermark = watermarkText.trim();
    const showWatermark = mode === "watermark" && trimmedWatermark.length > 0;
    const effectiveRotate = mode === "rotate" ? rotateAngle : 0;

    const cardBody = (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={
          mode === "split"
            ? `Toggle page ${item.pageNumber}`
            : `Inspect page ${item.pageNumber}`
        }
        onPress={() => {
          if (mode === "split") {
            onTogglePage(item.pageIndex, item.pageNumber);
          } else if (mode !== "organize") {
            onInspectPage(item.pageNumber);
          }
        }}
        style={[
          styles.card,
          {
            backgroundColor: theme.colors.bg.elevated,
            borderColor:
              isSelectable && item.kept
                ? theme.colors.accent.primary
                : theme.colors.border.subtle,
            opacity: isSelectable && !item.kept ? 0.42 : 1,
          },
        ]}
      >
            <View
              style={[
                styles.mediaFrame,
                effectiveRotate !== 0
                  ? { transform: [{ rotate: `${effectiveRotate}deg` }] }
                  : undefined,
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
            </View>

            {/* Live Watermark Preview Overlay */}
            {showWatermark ? (
              <View
                pointerEvents="none"
                style={[
                  styles.watermarkOverlay,
                  watermarkPosition === "bottom-right"
                    ? styles.watermarkBottomRight
                    : styles.watermarkCenter,
                ]}
              >
                <Text
                  numberOfLines={1}
                  style={[
                    styles.watermarkText,
                    {
                      opacity: Math.max(0.15, Math.min(0.85, watermarkOpacity / 100)),
                      color: theme.colors.accent.primary,
                      transform:
                        watermarkPosition === "center-diagonal"
                          ? [{ rotate: "-32deg" }]
                          : [],
                    },
                  ]}
                >
                  {trimmedWatermark}
                </Text>
              </View>
            ) : null}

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

            {/* Top-right selection check toggle (Organize & Split) */}
            {isSelectable ? (
              <Pressable
                hitSlop={8}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: item.kept }}
                accessibilityLabel={`Toggle page ${item.pageNumber} (${item.kept ? "selected" : "excluded"})`}
                onPress={() => onTogglePage(item.pageIndex, item.pageNumber)}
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
            ) : null}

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
          </Pressable>
    );

    if (isOrganize) {
      return (
        <OrganizeDraggableCard
          index={index}
          itemCount={itemCount}
          numColumns={numColumns}
          cardWidth={cardWidth}
          cardHeight={cardHeight}
          activeIndex={activeIndex}
          dragX={dragX}
          dragY={dragY}
          onReorder={onReorder}
        >
          {cardBody}
        </OrganizeDraggableCard>
      );
    }

    return <View style={{ width: cardWidth, height: cardHeight }}>{cardBody}</View>;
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
    prev.mode === next.mode &&
    prev.fullscreen === next.fullscreen &&
    prev.rotateAngle === next.rotateAngle &&
    prev.watermarkText === next.watermarkText &&
    prev.watermarkOpacity === next.watermarkOpacity &&
    prev.watermarkPosition === next.watermarkPosition &&
    prev.theme.id === next.theme.id,
);

export interface PdfPageGridHostProps {
  readonly pages: readonly OrganizePageItem[];
  readonly mode: PdfPageGridMode;
  readonly fullscreen: boolean;
  readonly rotateAngle?: number | undefined;
  readonly watermarkText?: string | undefined;
  readonly watermarkOpacity?: number | undefined;
  readonly watermarkPosition?: WatermarkPosition | undefined;
  readonly paused?: boolean | undefined;
  readonly theme: AppTheme;
  readonly onReorder: (fromIndex: number, toIndex: number) => void;
  readonly onTogglePage: (pageIndex: number, pageNumber: number) => void;
  readonly onInspectPage: (pageNumber: number) => void;
}

export const PdfPageGridHost = React.memo(
  function PdfPageGridHost({
    pages,
    mode,
    fullscreen,
    rotateAngle = 0,
    watermarkText = "",
    watermarkOpacity = 35,
    watermarkPosition = "center-diagonal",
    paused = false,
    theme,
    onReorder,
    onTogglePage,
    onInspectPage,
  }: PdfPageGridHostProps) {
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();
  const measuredWidth = useSyncExternalStore(
    subscribeGridWidth,
    getMeasuredGridWidth,
    getMeasuredGridWidth,
  );
  const numColumns = fullscreen ? 2 : 3;
  const targetThumbWidth = fullscreen ? 420 : 280;
  const showScrollbar = pages.length > numColumns;
  const scrollbarRailWidth = showScrollbar ? SCROLLBAR_RAIL_WIDTH : 0;
  const horizontalPadding = showScrollbar ? 8 : 0;

  const fallbackContainerWidth = Math.floor(
    windowWidth - (fullscreen ? layout.screenPaddingH * 2 : layout.screenPaddingH * 2 + 34),
  );
  const containerWidth = Math.max(
    220,
    measuredWidth > 0 ? measuredWidth : fallbackContainerWidth,
  );
  const totalColumnGaps = GRID_GAP * (numColumns - 1);
  const cardWidth = Math.max(
    64,
    Math.floor(
      (containerWidth - scrollbarRailWidth - horizontalPadding - totalColumnGaps) /
        numColumns,
    ),
  );
  // 2-col Full-Screen uses A4 ~1.414 ratio; 3-col Compact uses 1.32 ratio
  const cardHeight = Math.round(cardWidth * (fullscreen ? 1.414 : 1.32));
  const rowHeight = cardHeight + GRID_GAP;
  const totalRows = Math.max(1, Math.ceil(pages.length / numColumns));
  const contentHeight = totalRows * rowHeight;

  const maxMinimizedHeight = Math.min(360, Math.round(windowHeight * 0.52));
  const viewportHeight = fullscreen
    ? Math.max(320, windowHeight - 250)
    : Math.min(maxMinimizedHeight, contentHeight);
  const maxScrollOffset = Math.max(1, contentHeight - viewportHeight);

  const activeIndex = useSharedValue(-1);
  const dragX = useSharedValue(0);
  const dragY = useSharedValue(0);
  const scrollRatio = useSharedValue(0);
  const isScrubbing = useSharedValue(0);
  const lastScrubPage = useSharedValue(0);

  const trackHeight = Math.max(120, viewportHeight - 8);
  const thumbHeight = Math.max(
    SCROLLBAR_THUMB_MIN_HEIGHT,
    Math.min(72, Math.round(trackHeight * (viewportHeight / Math.max(1, contentHeight)))),
  );
  const usableTrack = Math.max(1, trackHeight - thumbHeight);

  const jumpToRatio = (ratio: number) => {
    const clamped = Math.max(0, Math.min(1, ratio));
    gridRefs.flatList?.scrollToOffset({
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
      const total = Math.max(1, pages.length);
      const pageNum = Math.max(
        1,
        Math.min(total, Math.round(nextRatio * (total - 1)) + 1),
      );
      if (pageNum !== lastScrubPage.value) {
        lastScrubPage.set(pageNum);
        scheduleOnRN(fireSelectionHaptic);
      }
      scheduleOnRN(jumpToRatio, nextRatio);
    })
    .onUpdate((event) => {
      const nextRatio = Math.max(0, Math.min(1, event.y / usableTrack));
      scrollRatio.set(nextRatio);
      const total = Math.max(1, pages.length);
      const pageNum = Math.max(
        1,
        Math.min(total, Math.round(nextRatio * (total - 1)) + 1),
      );
      if (pageNum !== lastScrubPage.value) {
        lastScrubPage.set(pageNum);
        scheduleOnRN(fireSelectionHaptic);
      }
      scheduleOnRN(jumpToRatio, nextRatio);
    })
    .onEnd(() => {
      isScrubbing.set(0);
    })
    .onFinalize(() => {
      isScrubbing.set(0);
    });

  const thumbAnimatedStyle = useAnimatedStyle(() => ({
    height: thumbHeight,
    transform: [{ translateY: scrollRatio.value * usableTrack }],
    opacity: isScrubbing.value > 0 ? 1 : 0.82,
  }));

  const pillAnimatedStyle = useAnimatedStyle(() => ({
    opacity: isScrubbing.value,
    transform: [
      {
        translateY: Math.max(
          0,
          Math.min(
            usableTrack,
            scrollRatio.value * usableTrack + thumbHeight / 2 - 14,
          ),
        ),
      },
    ],
  }));

  const pillTextAnimatedProps = useAnimatedProps(() => {
    const total = Math.max(1, pages.length);
    const currentPage = Math.max(
      1,
      Math.min(total, Math.round(scrollRatio.value * (total - 1)) + 1),
    );
    return {
      text: `Page ${currentPage} / ${total}`,
    } as Partial<TextInputProps>;
  });

  const handleScroll = useCallback(
    (event: NativeSyntheticEvent<NativeScrollEvent>) => {
      if (isScrubbing.value > 0) return;
      const offsetY = event.nativeEvent.contentOffset.y;
      scrollRatio.set(Math.max(0, Math.min(1, offsetY / maxScrollOffset)));
    },
    [isScrubbing, maxScrollOffset, scrollRatio],
  );

  const handleViewableItemsChanged = useCallback(
    ({
      viewableItems,
    }: {
      readonly viewableItems: readonly {
        readonly item: OrganizePageItem | null;
        readonly isViewable: boolean;
      }[];
    }) => {
      if (paused) return;
      const visiblePageNumbers: number[] = [];
      for (const token of viewableItems) {
        if (token.isViewable && token.item) {
          visiblePageNumbers.push(token.item.pageNumber);
        }
      }
      if (visiblePageNumbers.length > 0) {
        requestVisiblePdfThumbnails(visiblePageNumbers, targetThumbWidth);
      }
    },
    [paused, targetThumbWidth],
  );

  const getItemLayout = useCallback(
    (_data: ArrayLike<OrganizePageItem> | null | undefined, index: number) => ({
      length: rowHeight,
      offset: rowHeight * index,
      index,
    }),
    [rowHeight],
  );

  const assignFlatListRef = useCallback(
    (node: FlatList<OrganizePageItem> | null) => {
      gridRefs.flatList = node;
    },
    [],
  );

  const renderPageItem = useCallback(
    ({ item, index }: { readonly item: OrganizePageItem; readonly index: number }) => (
      <PdfPageCard
        item={item}
        index={index}
        itemCount={pages.length}
        numColumns={numColumns}
        cardWidth={cardWidth}
        cardHeight={cardHeight}
        mode={mode}
        fullscreen={fullscreen}
        rotateAngle={rotateAngle}
        watermarkText={watermarkText}
        watermarkOpacity={watermarkOpacity}
        watermarkPosition={watermarkPosition}
        theme={theme}
        activeIndex={activeIndex}
        dragX={dragX}
        dragY={dragY}
        onReorder={onReorder}
        onTogglePage={onTogglePage}
        onInspectPage={onInspectPage}
      />
    ),
    [
      pages.length,
      numColumns,
      cardWidth,
      cardHeight,
      mode,
      fullscreen,
      rotateAngle,
      watermarkText,
      watermarkOpacity,
      watermarkPosition,
      theme,
      activeIndex,
      dragX,
      dragY,
      onReorder,
      onTogglePage,
      onInspectPage,
    ],
  );

  return (
    <View
      onLayout={(event) => {
        setMeasuredGridWidth(event.nativeEvent.layout.width);
      }}
      style={[
        styles.container,
        {
          paddingRight: scrollbarRailWidth + horizontalPadding,
          overflow: "hidden",
        },
        fullscreen ? { flex: 1 } : { height: viewportHeight },
      ]}
    >
      <FlatList
        key={`pdf-grid-${mode}-cols-${numColumns}`}
        ref={assignFlatListRef}
        data={pages}
        numColumns={numColumns}
        scrollEnabled={true}
        nestedScrollEnabled={true}
        keyExtractor={pdfGridKeyExtractor}
        windowSize={3}
        maxToRenderPerBatch={4}
        initialNumToRender={6}
        updateCellsBatchingPeriod={50}
        removeClippedSubviews
        showsVerticalScrollIndicator={false}
        scrollEventThrottle={32}
        onScroll={handleScroll}
        viewabilityConfig={PDF_GRID_VIEWABILITY_CONFIG}
        onViewableItemsChanged={handleViewableItemsChanged}
        getItemLayout={getItemLayout}
        columnWrapperStyle={COLUMN_WRAPPER_STYLE}
        contentContainerStyle={
          fullscreen
            ? CONTENT_CONTAINER_STYLE_FULLSCREEN
            : CONTENT_CONTAINER_STYLE_COMPACT
        }
        renderItem={renderPageItem}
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
              accessibilityRole="adjustable"
              accessibilityLabel="Fast page scrollbar"
              style={[
                styles.scrollbarTrack,
                {
                  height: trackHeight,
                  backgroundColor: theme.colors.bg.elevated,
                  borderColor: theme.colors.border.subtle,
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
},
(prev, next) =>
  prev.pages === next.pages &&
  prev.mode === next.mode &&
  prev.fullscreen === next.fullscreen &&
  prev.rotateAngle === next.rotateAngle &&
  prev.watermarkText === next.watermarkText &&
  prev.watermarkOpacity === next.watermarkOpacity &&
  prev.watermarkPosition === next.watermarkPosition &&
  prev.paused === next.paused &&
  prev.theme.id === next.theme.id,
);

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
  mediaFrame: {
    width: "100%",
    height: "100%",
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
  watermarkOverlay: {
    position: "absolute",
    left: 6,
    right: 6,
    top: 6,
    bottom: 6,
  },
  watermarkCenter: {
    alignItems: "center",
    justifyContent: "center",
  },
  watermarkBottomRight: {
    alignItems: "flex-end",
    justifyContent: "flex-end",
    paddingBottom: 22,
    paddingRight: 4,
  },
  watermarkText: {
    fontSize: 11,
    fontWeight: "800",
    letterSpacing: 0.4,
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
    width: SCROLLBAR_RAIL_WIDTH,
    borderRadius: 999,
    borderWidth: 1,
    alignItems: "center",
    zIndex: 50,
  },
  scrollbarThumb: {
    width: 8,
    borderRadius: 999,
  },
  floatingPagePill: {
    position: "absolute",
    right: SCROLLBAR_RAIL_WIDTH + 8,
    top: 4,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: 1,
    elevation: 6,
    zIndex: 60,
  },
});
