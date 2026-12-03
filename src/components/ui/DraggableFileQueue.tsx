import { ArrowDown, ArrowUp, GripVertical, Plus, Trash2 } from "lucide-react-native";
import { useEffect, useMemo } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, {
  type SharedValue,
  cancelAnimation,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";
import { triggerLightHaptic, triggerSelectionHaptic } from "../../core/Haptics";
import { type AppTheme, layout } from "../../theme/themes";
import { formatBytes } from "../../utils/formatters";
import { extractExtension } from "../../utils/mimeDetector";
import type { SortableFileItem } from "./SortableList";

const ROW_GAP = 8;
const DEFAULT_ROW_HEIGHT = 62;

const ROW_SPRING = {
  damping: 26,
  stiffness: 380,
  mass: 0.8,
} as const;

interface DraggableFileRowProps {
  readonly item: SortableFileItem;
  readonly index: number;
  readonly itemCount: number;
  readonly showReorder: boolean;
  readonly theme: AppTheme;
  readonly activeIndex: SharedValue<number>;
  readonly dragTranslationY: SharedValue<number>;
  readonly rowHeight: SharedValue<number>;
  readonly hasDispatchedDrop: SharedValue<number>;
  readonly onReorder: (fromIndex: number, toIndex: number) => void;
  readonly onRemove: (id: string) => void;
}

function fireSnapHaptic() {
  void triggerSelectionHaptic();
}

function DraggableFileRow({
  item,
  index,
  itemCount,
  showReorder,
  theme,
  activeIndex,
  dragTranslationY,
  rowHeight,
  hasDispatchedDrop,
  onReorder,
  onRemove,
}: DraggableFileRowProps) {
  const ext = (extractExtension(item.name) || item.category).toUpperCase();
  const lastStep = useSharedValue(0);

  const triggerReorderWithHaptic = (from: number, to: number) => {
    fireSnapHaptic();
    onReorder(from, to);
  };

  const panGesture = useMemo(
    () =>
      Gesture.Pan()
        .enabled(showReorder)
        .minDistance(3)
        .activeOffsetY([-4, 4])
        .onBegin(() => {
          cancelAnimation(dragTranslationY);
          activeIndex.set(index);
          dragTranslationY.set(0);
          hasDispatchedDrop.set(0);
          lastStep.set(0);
          scheduleOnRN(fireSnapHaptic);
        })
        .onUpdate((event) => {
          const stride = Math.max(48, rowHeight.get() + ROW_GAP);
          const minOffset = -(index * stride + 10);
          const maxOffset = (itemCount - 1 - index) * stride + 10;
          const clampedY = Math.max(
            minOffset,
            Math.min(maxOffset, event.translationY),
          );
          dragTranslationY.set(clampedY);
          const stepDelta = Math.round(clampedY / stride);
          if (stepDelta !== lastStep.get()) {
            lastStep.set(stepDelta);
            scheduleOnRN(fireSnapHaptic);
          }
        })
        .onFinalize((_event, success) => {
          if (hasDispatchedDrop.get() === 1) return;
          const stride = Math.max(48, rowHeight.get() + ROW_GAP);
          const stepDelta = Math.round(dragTranslationY.get() / stride);
          const targetIndex = success
            ? Math.max(0, Math.min(itemCount - 1, index + stepDelta))
            : index;

          if (targetIndex !== index) {
            hasDispatchedDrop.set(1);
            const snapTargetY = (targetIndex - index) * stride;
            dragTranslationY.set(
              withSpring(snapTargetY, ROW_SPRING, (finished) => {
                if (finished) {
                  scheduleOnRN(onReorder, index, targetIndex);
                }
              }),
            );
          } else {
            dragTranslationY.set(
              withSpring(0, ROW_SPRING, (finished) => {
                if (finished) {
                  activeIndex.set(-1);
                }
              }),
            );
          }
        }),
    [
      activeIndex,
      dragTranslationY,
      hasDispatchedDrop,
      index,
      itemCount,
      lastStep,
      onReorder,
      rowHeight,
      showReorder,
    ],
  );

  const subtleBorderColor = theme.isLight
    ? "rgba(0, 0, 0, 0.08)"
    : "rgba(255, 255, 255, 0.08)";

  const animatedRowStyle = useAnimatedStyle(() => {
    const stride = Math.max(48, rowHeight.get() + ROW_GAP);
    const currentActive = activeIndex.get();

    if (currentActive === index) {
      return {
        zIndex: 100,
        elevation: 8,
        borderColor: theme.colors.accent.primary,
        shadowOpacity: 0.28,
        transform: [
          { translateY: dragTranslationY.get() },
          { scale: withSpring(1.03, ROW_SPRING) },
        ],
      };
    }

    if (currentActive >= 0) {
      const hoveredIndex = Math.max(
        0,
        Math.min(
          itemCount - 1,
          currentActive + Math.round(dragTranslationY.get() / stride),
        ),
      );
      let shiftY = 0;
      if (
        currentActive < hoveredIndex &&
        index > currentActive &&
        index <= hoveredIndex
      ) {
        shiftY = -stride;
      } else if (
        currentActive > hoveredIndex &&
        index >= hoveredIndex &&
        index < currentActive
      ) {
        shiftY = stride;
      }

      return {
        zIndex: 1,
        elevation: 0,
        borderColor: subtleBorderColor,
        shadowOpacity: 0,
        transform: [
          { translateY: withSpring(shiftY, ROW_SPRING) },
          { scale: withSpring(1, ROW_SPRING) },
        ],
      };
    }

    return {
      zIndex: 1,
      elevation: 0,
      borderColor: subtleBorderColor,
      shadowOpacity: 0,
      transform: [{ translateY: 0 }, { scale: 1 }],
    };
  });

  return (
    <Animated.View
      onLayout={
        index === 0
          ? (event) => {
              const measured = event.nativeEvent.layout.height;
              if (measured > 36) {
                rowHeight.set(measured);
              }
            }
          : undefined
      }
      style={[
        styles.row,
        {
          backgroundColor: theme.colors.bg.surface,
          borderWidth: layout.borderWidth,
          borderRadius: layout.radiusXl,
          overflow: "hidden",
        },
        animatedRowStyle,
      ]}
    >
      {showReorder ? (
        <GestureDetector gesture={panGesture}>
          <View
            accessibilityRole="adjustable"
            accessibilityLabel={`Drag to reorder ${item.name}`}
            hitSlop={6}
            style={styles.dragHandle}
          >
            <GripVertical
              size={17}
              color={theme.colors.ink.secondary}
              strokeWidth={2}
            />
          </View>
        </GestureDetector>
      ) : null}

      <View
        style={[
          styles.badge,
          { backgroundColor: theme.colors.bg.tonal },
        ]}
      >
        <Text
          style={{
            fontSize: 10,
            fontWeight: "700",
            fontVariant: ["tabular-nums"],
            color: theme.colors.accent.primary,
          }}
        >
          {ext}
        </Text>
      </View>

      <View style={styles.meta}>
        <Text
          numberOfLines={1}
          ellipsizeMode="middle"
          style={{
            fontSize: 13.5,
            fontWeight: "500",
            color: theme.colors.ink.primary,
          }}
        >
          {item.name}
        </Text>
        <Text
          style={{
            fontSize: 11.5,
            fontVariant: ["tabular-nums"],
            color: theme.colors.ink.secondary,
          }}
        >
          {formatBytes(item.size)}
        </Text>
      </View>

      {showReorder ? (
        <View style={styles.arrowGroup}>
          {index > 0 ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Move ${item.name} up`}
              onPress={() => triggerReorderWithHaptic(index, index - 1)}
              style={({ pressed }) => [
                styles.iconBtn,
                {
                  backgroundColor: theme.colors.bg.elevated,
                  opacity: pressed ? 0.72 : 1,
                },
              ]}
            >
              <ArrowUp
                size={14}
                color={theme.colors.ink.primary}
                strokeWidth={2}
              />
            </Pressable>
          ) : null}
          {index < itemCount - 1 ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Move ${item.name} down`}
              onPress={() => triggerReorderWithHaptic(index, index + 1)}
              style={({ pressed }) => [
                styles.iconBtn,
                {
                  backgroundColor: theme.colors.bg.elevated,
                  opacity: pressed ? 0.72 : 1,
                },
              ]}
            >
              <ArrowDown
                size={14}
                color={theme.colors.ink.primary}
                strokeWidth={2}
              />
            </Pressable>
          ) : null}
        </View>
      ) : null}

      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Remove ${item.name}`}
        onPress={() => onRemove(item.id)}
        style={({ pressed }) => [
          styles.iconBtn,
          {
            backgroundColor: theme.colors.status.dangerSoft,
            opacity: pressed ? 0.72 : 1,
          },
        ]}
      >
        <Trash2 size={14} color={theme.colors.status.danger} strokeWidth={2} />
      </Pressable>
    </Animated.View>
  );
}

export interface DraggableFileQueueHostProps {
  readonly items: readonly SortableFileItem[];
  readonly theme: AppTheme;
  readonly onReorder: (fromIndex: number, toIndex: number) => void;
  readonly onRemove: (id: string) => void;
}

export function DraggableFileQueueHost({
  items,
  theme,
  onReorder,
  onRemove,
}: DraggableFileQueueHostProps) {
  const activeIndex = useSharedValue(-1);
  const dragTranslationY = useSharedValue(0);
  const rowHeight = useSharedValue(DEFAULT_ROW_HEIGHT);
  const hasDispatchedDrop = useSharedValue(0);

  const itemsOrderSignature = useMemo(
    () => items.map((item) => item.id).join("|"),
    [items],
  );

  useEffect(() => {
    cancelAnimation(dragTranslationY);
    activeIndex.set(-1);
    dragTranslationY.set(0);
    hasDispatchedDrop.set(0);
  }, [activeIndex, dragTranslationY, hasDispatchedDrop, itemsOrderSignature]);

  const showReorder = items.length > 1;

  return (
    <View style={styles.list}>
      {items.map((item, index) => (
        <DraggableFileRow
          key={item.id}
          item={item}
          index={index}
          itemCount={items.length}
          showReorder={showReorder}
          theme={theme}
          activeIndex={activeIndex}
          dragTranslationY={dragTranslationY}
          rowHeight={rowHeight}
          hasDispatchedDrop={hasDispatchedDrop}
          onReorder={onReorder}
          onRemove={onRemove}
        />
      ))}
    </View>
  );
}

export interface SelectedFilesSectionHostProps {
  readonly items: readonly SortableFileItem[];
  readonly theme: AppTheme;
  readonly canAddMore: boolean;
  readonly onReorder: (fromIndex: number, toIndex: number) => void;
  readonly onRemove: (id: string) => void;
  readonly onAddMore?: (() => void) | undefined;
}

export function SelectedFilesSectionHost({
  items,
  theme,
  canAddMore,
  onReorder,
  onRemove,
  onAddMore,
}: SelectedFilesSectionHostProps) {
  return (
    <View style={styles.sectionWrapper}>
      <View style={styles.sectionHeader}>
        <Text
          style={[
            styles.sectionTitle,
            { color: theme.colors.ink.primary },
          ]}
        >
          {`Selected Files (${items.length})`}
        </Text>
        {canAddMore && onAddMore ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Add Files"
            onPress={() => {
              void triggerLightHaptic();
              onAddMore();
            }}
            style={({ pressed }) => [
              styles.addMorePill,
              {
                backgroundColor: theme.colors.accent.soft,
                opacity: pressed ? 0.8 : 1,
              },
            ]}
          >
            <Plus size={14} color={theme.colors.accent.primary} />
            <Text
              style={[
                styles.addMoreLabel,
                { color: theme.colors.accent.primary },
              ]}
            >
              Add Files
            </Text>
          </Pressable>
        ) : null}
      </View>

      <DraggableFileQueueHost
        items={items}
        theme={theme}
        onReorder={onReorder}
        onRemove={onRemove}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  sectionWrapper: {
    gap: 10,
    backgroundColor: "transparent",
    borderWidth: 0,
    paddingHorizontal: 0,
  },
  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: "transparent",
    borderWidth: 0,
    paddingHorizontal: 0,
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: "700",
  },
  addMorePill: {
    minHeight: 36,
    paddingHorizontal: 12,
    borderRadius: layout.radiusPill,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    overflow: "hidden",
  },
  addMoreLabel: {
    fontSize: 13,
    fontWeight: "600",
  },
  list: {
    gap: ROW_GAP,
  },
  row: {
    paddingHorizontal: 10,
    paddingVertical: 10,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    shadowColor: "#000000",
    shadowOffset: { width: 0, height: 4 },
    shadowRadius: 8,
  },
  dragHandle: {
    width: 28,
    height: 36,
    alignItems: "center",
    justifyContent: "center",
  },
  badge: {
    paddingHorizontal: 7,
    paddingVertical: 4,
    borderRadius: 8,
  },
  meta: {
    flex: 1,
    gap: 2,
  },
  arrowGroup: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  iconBtn: {
    minWidth: 32,
    minHeight: 32,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
});
