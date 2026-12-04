import {
  ArrowRight,
  Camera,
  FileArchive,
  FileText,
  FolderOpen,
  FolderUp,
  ImagePlus,
  Sparkles,
} from "lucide-react-native";
import React, { useCallback } from "react";
import {
  type FlatList,
  Pressable,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from "react-native";
import Animated, {
  Extrapolation,
  type SharedValue,
  interpolate,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useSharedValue,
} from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";
import {
  triggerLightHaptic,
  triggerSelectionHaptic,
} from "../../../core/Haptics";
import {
  type AppTheme,
  layout,
} from "../../../theme/themes";
import type { UkitActionId } from "../../../utils/mimeDetector";

type FeatureCardId =
  | "dropzone"
  | "pdf-suite"
  | "image-optimizer"
  | "ucam-scanner"
  | "archive-markdown";

interface FeatureCardSpec {
  readonly id: FeatureCardId;
  readonly badge: string;
  readonly title: string;
  readonly subtitle: string;
  readonly pills: readonly string[];
  readonly ctaLabel?: string;
}

const FEATURE_CARDS: readonly FeatureCardSpec[] = [
  {
    id: "dropzone",
    badge: "ALL-IN-ONE FILE DROP",
    title: "Drop or Select Files",
    subtitle: "Auto-detects PDF, Images, ZIP, or Markdown 100% locally.",
    pills: ["PDF", "Images", "ZIP", "Markdown"],
  },
  {
    id: "pdf-suite",
    badge: "VISUAL PDF SUITE",
    title: "Organize, Merge & Split PDF",
    subtitle:
      "Drag-and-drop page reordering, range splitting, rotation, and custom watermarks 100% offline.",
    pills: ["Organize", "Merge", "Split", "Watermark"],
    ctaLabel: "Open PDF Suite",
  },
  {
    id: "image-optimizer",
    badge: "SMART IMAGE OPTIMIZER",
    title: "Compress, Convert & Crop",
    subtitle:
      "Batch optimize JPG, PNG, WEBP or precision-crop with rule-of-thirds guides.",
    pills: ["JPG / PNG / WEBP", "Batch", "Crop"],
    ctaLabel: "Optimize Images",
  },
  {
    id: "ucam-scanner",
    badge: "UCAM DOCUMENT SCANNER",
    title: "Scan Documents to PDF",
    subtitle:
      "Multi-page live camera capture with Magic Color, B&W, and Grayscale filters.",
    pills: ["Magic Color", "B&W", "Multi-Page"],
    ctaLabel: "Launch Scanner",
  },
  {
    id: "archive-markdown",
    badge: "ARCHIVE & MARKDOWN TOOLS",
    title: "ZIP Extractor & MD Converter",
    subtitle:
      "Inspect or create archives and render clean Markdown documents locally.",
    pills: ["ZIP", "Unzip", "Markdown"],
    ctaLabel: "Open Archive & MD",
  },
];

const CARD_GAP = 12;

const carouselRefs = {
  flatList: null as FlatList<FeatureCardSpec> | null,
};

function fireSelectionHaptic(): void {
  void triggerSelectionHaptic();
}

function fireLightHaptic(): void {
  void triggerLightHaptic();
}

function featureCardKeyExtractor(item: FeatureCardSpec): string {
  return item.id;
}

function renderCardIcon(id: FeatureCardId, color: string) {
  switch (id) {
    case "dropzone":
      return <FolderUp size={22} color={color} strokeWidth={2} />;
    case "pdf-suite":
      return <FileText size={22} color={color} strokeWidth={2} />;
    case "image-optimizer":
      return <Sparkles size={22} color={color} strokeWidth={2} />;
    case "ucam-scanner":
      return <Camera size={22} color={color} strokeWidth={2} />;
    case "archive-markdown":
      return <FileArchive size={22} color={color} strokeWidth={2} />;
  }
}

interface FeatureCardItemProps {
  readonly item: FeatureCardSpec;
  readonly index: number;
  readonly cardWidth: number;
  readonly snapInterval: number;
  readonly scrollX: SharedValue<number>;
  readonly theme: AppTheme;
  readonly isPicking: boolean;
  readonly onBrowseFiles: () => void;
  readonly onPickGallery: () => void;
  readonly onSelectAction: (action: UkitActionId) => void;
  readonly onOpenScanner: () => void;
}

const FeatureCardItem = React.memo(function FeatureCardItem({
  item,
  index,
  cardWidth,
  snapInterval,
  scrollX,
  theme,
  isPicking,
  onBrowseFiles,
  onPickGallery,
  onSelectAction,
  onOpenScanner,
}: FeatureCardItemProps) {
  const isLast = index === FEATURE_CARDS.length - 1;

  const animatedCardStyle = useAnimatedStyle(() => {
    const inputRange = [
      (index - 1) * snapInterval,
      index * snapInterval,
      (index + 1) * snapInterval,
    ];
    const scale = interpolate(
      scrollX.value,
      inputRange,
      [0.95, 1, 0.95],
      Extrapolation.CLAMP,
    );
    const opacity = interpolate(
      scrollX.value,
      inputRange,
      [0.78, 1, 0.78],
      Extrapolation.CLAMP,
    );
    return {
      transform: [{ scale }],
      opacity,
    };
  });

  const handlePrimaryCta = () => {
    fireLightHaptic();
    if (item.id === "pdf-suite") {
      onSelectAction("organize-pdf");
    } else if (item.id === "image-optimizer") {
      onSelectAction("image-compress");
    } else if (item.id === "ucam-scanner") {
      onOpenScanner();
    } else if (item.id === "archive-markdown") {
      onSelectAction("zip-extract");
    }
  };

  return (
    <Animated.View
      style={[
        styles.card,
        {
          width: cardWidth,
          marginRight: isLast ? 0 : CARD_GAP,
          backgroundColor: theme.colors.bg.surface,
          borderColor: theme.colors.border.subtle,
          shadowColor: "#000000",
          shadowOpacity: theme.isLight ? 0.06 : 0.22,
          shadowRadius: 8,
          shadowOffset: { width: 0, height: 2 },
          elevation: 2,
        },
        animatedCardStyle,
      ]}
    >
      {/* Card Header: Icon Badge + Capability Category */}
      <View style={styles.cardHeader}>
        <View
          style={[
            styles.iconBadge,
            { backgroundColor: theme.colors.accent.soft },
          ]}
        >
          {renderCardIcon(item.id, theme.colors.accent.primary)}
        </View>
        <View
          style={[
            styles.badgePill,
            {
              backgroundColor: theme.colors.bg.elevated,
              borderColor: theme.colors.border.subtle,
            },
          ]}
        >
          <Text
            numberOfLines={1}
            style={[
              styles.badgeText,
              { color: theme.colors.accent.primary },
            ]}
          >
            {item.badge}
          </Text>
        </View>
      </View>

      {/* Title & Subtitle */}
      <View style={styles.copyBlock}>
        <Text
          numberOfLines={1}
          style={[styles.cardTitle, { color: theme.colors.ink.primary }]}
        >
          {item.title}
        </Text>
        <Text
          numberOfLines={2}
          style={[styles.cardSubtitle, { color: theme.colors.ink.secondary }]}
        >
          {item.subtitle}
        </Text>
      </View>

      {/* Capability Pills */}
      <View style={styles.pillsRow}>
        {item.pills.map((pill) => (
          <View
            key={pill}
            style={[
              styles.capabilityPill,
              {
                backgroundColor: theme.colors.bg.elevated,
                borderColor: theme.colors.border.subtle,
              },
            ]}
          >
            <Text
              style={[
                styles.capabilityPillText,
                { color: theme.colors.ink.secondary },
              ]}
            >
              {pill}
            </Text>
          </View>
        ))}
      </View>

      {/* Action Footer */}
      {item.id === "dropzone" ? (
        <View style={styles.dualButtonRow}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Browse Files"
            disabled={isPicking}
            onPress={() => {
              fireLightHaptic();
              onBrowseFiles();
            }}
            style={({ pressed }) => [
              styles.actionButton,
              styles.actionButtonFlex,
              {
                backgroundColor: theme.colors.accent.primary,
                opacity: isPicking ? 0.55 : pressed ? 0.86 : 1,
              },
            ]}
          >
            <FolderOpen
              size={16}
              color={theme.colors.accent.ink}
              strokeWidth={2}
            />
            <Text
              numberOfLines={1}
              style={[
                styles.actionButtonText,
                { color: theme.colors.accent.ink },
              ]}
            >
              {isPicking ? "Loading..." : "Browse Files"}
            </Text>
          </Pressable>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Photo Gallery"
            disabled={isPicking}
            onPress={() => {
              fireLightHaptic();
              onPickGallery();
            }}
            style={({ pressed }) => [
              styles.actionButton,
              styles.actionButtonFlex,
              {
                backgroundColor: theme.colors.bg.elevated,
                borderWidth: layout.borderWidth,
                borderColor: theme.colors.border.focus,
                opacity: isPicking ? 0.55 : pressed ? 0.82 : 1,
              },
            ]}
          >
            <ImagePlus
              size={16}
              color={theme.colors.ink.primary}
              strokeWidth={2}
            />
            <Text
              numberOfLines={1}
              style={[
                styles.actionButtonText,
                { color: theme.colors.ink.primary },
              ]}
            >
              {isPicking ? "Loading..." : "Photo Gallery"}
            </Text>
          </Pressable>
        </View>
      ) : (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={item.ctaLabel ?? item.title}
          disabled={isPicking}
          onPress={handlePrimaryCta}
          style={({ pressed }) => [
            styles.actionButton,
            {
              backgroundColor: theme.colors.accent.soft,
              borderWidth: layout.borderWidth,
              borderColor: theme.colors.accent.primary,
              opacity: isPicking ? 0.55 : pressed ? 0.82 : 1,
            },
          ]}
        >
          <Text
            numberOfLines={1}
            style={[
              styles.actionButtonText,
              { color: theme.colors.accent.primary },
            ]}
          >
            {isPicking ? "Loading..." : (item.ctaLabel ?? "Open Tool")}
          </Text>
          <ArrowRight
            size={16}
            color={theme.colors.accent.primary}
            strokeWidth={2.2}
          />
        </Pressable>
      )}
    </Animated.View>
  );
});

interface CarouselDotProps {
  readonly index: number;
  readonly snapInterval: number;
  readonly scrollX: SharedValue<number>;
  readonly activeColor: string;
  readonly onPress: (index: number) => void;
}

const CarouselDot = React.memo(function CarouselDot({
  index,
  snapInterval,
  scrollX,
  activeColor,
  onPress,
}: CarouselDotProps) {
  const animatedDotStyle = useAnimatedStyle(() => {
    const inputRange = [
      (index - 1) * snapInterval,
      index * snapInterval,
      (index + 1) * snapInterval,
    ];
    const width = interpolate(
      scrollX.value,
      inputRange,
      [7, 22, 7],
      Extrapolation.CLAMP,
    );
    const opacity = interpolate(
      scrollX.value,
      inputRange,
      [0.32, 1, 0.32],
      Extrapolation.CLAMP,
    );
    return {
      width,
      opacity,
    };
  });

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Slide ${index + 1} of ${FEATURE_CARDS.length}`}
      hitSlop={8}
      onPress={() => onPress(index)}
    >
      <Animated.View
        style={[
          styles.paginationDot,
          { backgroundColor: activeColor },
          animatedDotStyle,
        ]}
      />
    </Pressable>
  );
});

export interface FeatureCarouselHostProps {
  readonly theme: AppTheme;
  readonly isPicking: boolean;
  readonly onBrowseFiles: () => void;
  readonly onPickGallery: () => void;
  readonly onSelectAction: (action: UkitActionId) => void;
  readonly onOpenScanner: () => void;
}

export function FeatureCarouselHost({
  theme,
  isPicking,
  onBrowseFiles,
  onPickGallery,
  onSelectAction,
  onOpenScanner,
}: FeatureCarouselHostProps) {
  const { width: windowWidth } = useWindowDimensions();
  const cardWidth = Math.max(
    260,
    Math.min(540, windowWidth - layout.screenPaddingH * 2),
  );
  const snapInterval = cardWidth + CARD_GAP;

  const scrollX = useSharedValue(0);
  const activePage = useSharedValue(0);

  const scrollHandler = useAnimatedScrollHandler({
    onScroll: (event) => {
      const offsetX = event.contentOffset.x;
      scrollX.set(offsetX);
      const nextPage = Math.round(offsetX / snapInterval);
      if (
        nextPage !== activePage.value &&
        nextPage >= 0 &&
        nextPage < FEATURE_CARDS.length
      ) {
        activePage.set(nextPage);
        scheduleOnRN(fireSelectionHaptic);
      }
    },
  });

  const assignFlatListRef = useCallback(
    (node: FlatList<FeatureCardSpec> | null) => {
      carouselRefs.flatList = node;
    },
    [],
  );

  const handleDotPress = useCallback(
    (index: number) => {
      fireSelectionHaptic();
      carouselRefs.flatList?.scrollToOffset({
        offset: index * snapInterval,
        animated: true,
      });
    },
    [snapInterval],
  );

  const renderItem = useCallback(
    ({ item, index }: { readonly item: FeatureCardSpec; readonly index: number }) => (
      <FeatureCardItem
        item={item}
        index={index}
        cardWidth={cardWidth}
        snapInterval={snapInterval}
        scrollX={scrollX}
        theme={theme}
        isPicking={isPicking}
        onBrowseFiles={onBrowseFiles}
        onPickGallery={onPickGallery}
        onSelectAction={onSelectAction}
        onOpenScanner={onOpenScanner}
      />
    ),
    [
      cardWidth,
      snapInterval,
      scrollX,
      theme,
      isPicking,
      onBrowseFiles,
      onPickGallery,
      onSelectAction,
      onOpenScanner,
    ],
  );

  const getItemLayout = useCallback(
    (_: ArrayLike<FeatureCardSpec> | null | undefined, index: number) => ({
      length: snapInterval,
      offset: snapInterval * index,
      index,
    }),
    [snapInterval],
  );

  return (
    <View style={styles.wrapper}>
      <Animated.FlatList
        ref={assignFlatListRef}
        data={FEATURE_CARDS}
        horizontal
        keyExtractor={featureCardKeyExtractor}
        renderItem={renderItem}
        getItemLayout={getItemLayout}
        windowSize={5}
        maxToRenderPerBatch={3}
        removeClippedSubviews
        onScroll={scrollHandler}
        scrollEventThrottle={16}
        snapToInterval={snapInterval}
        snapToAlignment="start"
        decelerationRate="fast"
        disableIntervalMomentum
        showsHorizontalScrollIndicator={false}
        bounces={false}
        overScrollMode="never"
        style={{ width: cardWidth }}
      />

      <View style={styles.paginationRow}>
        {FEATURE_CARDS.map((card, index) => (
          <CarouselDot
            key={card.id}
            index={index}
            snapInterval={snapInterval}
            scrollX={scrollX}
            activeColor={theme.colors.accent.primary}
            onPress={handleDotPress}
          />
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    gap: 10,
  },
  card: {
    borderRadius: layout.radiusXl,
    borderWidth: layout.borderWidth,
    padding: 16,
    gap: 12,
    justifyContent: "space-between",
    minHeight: 204,
  },
  cardHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },
  iconBadge: {
    width: 42,
    height: 42,
    borderRadius: layout.radiusMd,
    alignItems: "center",
    justifyContent: "center",
  },
  badgePill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: layout.radiusPill,
    borderWidth: layout.borderWidth,
    flexShrink: 1,
  },
  badgeText: {
    fontSize: 10,
    fontWeight: "700",
    letterSpacing: 0.6,
  },
  copyBlock: {
    gap: 4,
  },
  cardTitle: {
    fontSize: 18,
    fontWeight: "700",
    lineHeight: 23,
  },
  cardSubtitle: {
    fontSize: 13,
    fontWeight: "400",
    lineHeight: 18,
  },
  pillsRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
  },
  capabilityPill: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: layout.radiusPill,
    borderWidth: layout.borderWidth,
  },
  capabilityPillText: {
    fontSize: 11,
    fontWeight: "600",
  },
  dualButtonRow: {
    flexDirection: "row",
    gap: 10,
  },
  actionButton: {
    minHeight: 42,
    borderRadius: layout.radiusMd,
    paddingHorizontal: 14,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  actionButtonFlex: {
    flex: 1,
  },
  actionButtonText: {
    fontSize: 13.5,
    fontWeight: "700",
  },
  paginationRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingVertical: 2,
  },
  paginationDot: {
    height: 7,
    borderRadius: 999,
  },
});
