import {
  ArrowRight,
  Camera,
  Check,
  FileText,
  ShieldCheck,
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
import { SafeAreaView } from "react-native-safe-area-context";
import { scheduleOnRN } from "react-native-worklets";
import { triggerLightHaptic, triggerSelectionHaptic } from "../../core/Haptics";
import { type AppTheme, layout } from "../../theme/themes";
import { UkitLogo } from "../../components/ui/UkitLogo";

interface OnboardingSlideSpec {
  readonly id: string;
  readonly badge: string;
  readonly title: string;
  readonly description: string;
  readonly highlights: readonly string[];
  readonly icon: "workspace" | "shield" | "scan";
}

const SLIDES: readonly OnboardingSlideSpec[] = [
  {
    id: "offline-workspace",
    badge: "01 · ZERO CLOUD",
    title: "All-in-One Offline Workspace",
    description:
      "Process PDFs, Images, ZIP & Markdown 100% locally — zero cloud uploads.",
    highlights: ["PDF Tools", "Image Optimizer", "ZIP & Markdown"],
    icon: "workspace",
  },
  {
    id: "pro-pdf-suite",
    badge: "02 · PRIVACY FIRST",
    title: "Pro PDF Suite & Privacy Guard",
    description:
      "Organize, Compress, Edit, GhostRedact sensitive text, and ProofSeal documents.",
    highlights: ["GhostRedact", "ProofSeal", "Extreme Compress"],
    icon: "shield",
  },
  {
    id: "scan-export",
    badge: "03 · INSTANT EXPORT",
    title: "Scan & Export Effortlessly",
    description:
      "Scan multi-page docs with UCam and save straight to Downloads/ukit.",
    highlights: ["UCam Scanner", "Downloads/ukit", "Batch History"],
    icon: "scan",
  },
];

function fireSelectionHaptic(): void {
  void triggerSelectionHaptic();
}

const listRefHolder: { flatList: FlatList<OnboardingSlideSpec> | null } = {
  flatList: null,
};

const OnboardingSlideCard = React.memo(function OnboardingSlideCard({
  item,
  index,
  slideWidth,
  scrollX,
  theme,
}: {
  readonly item: OnboardingSlideSpec;
  readonly index: number;
  readonly slideWidth: number;
  readonly scrollX: SharedValue<number>;
  readonly theme: AppTheme;
}) {
  const animStyle = useAnimatedStyle(() => {
    const inputRange = [
      (index - 1) * slideWidth,
      index * slideWidth,
      (index + 1) * slideWidth,
    ];
    const scale = interpolate(
      scrollX.get(),
      inputRange,
      [0.94, 1, 0.94],
      Extrapolation.CLAMP,
    );
    const opacity = interpolate(
      scrollX.get(),
      inputRange,
      [0.72, 1, 0.72],
      Extrapolation.CLAMP,
    );
    return {
      transform: [{ scale }],
      opacity,
    };
  });

  return (
    <View style={[styles.slideOuter, { width: slideWidth }]}>
      <Animated.View
        style={[
          styles.slideCard,
          {
            backgroundColor: theme.colors.bg.surface,
            borderColor: theme.colors.border.subtle,
          },
          animStyle,
        ]}
      >
        <View
          style={[
            styles.iconStage,
            { backgroundColor: theme.colors.accent.soft },
          ]}
        >
          {item.icon === "workspace" ? (
            <FileText size={34} color={theme.colors.accent.primary} strokeWidth={1.9} />
          ) : item.icon === "shield" ? (
            <ShieldCheck size={34} color={theme.colors.accent.primary} strokeWidth={1.9} />
          ) : (
            <Camera size={34} color={theme.colors.accent.primary} strokeWidth={1.9} />
          )}
        </View>

        <View
          style={[
            styles.badgePill,
            { backgroundColor: theme.colors.bg.tonal },
          ]}
        >
          <Sparkles size={12} color={theme.colors.accent.primary} />
          <Text
            style={[styles.badgeText, { color: theme.colors.accent.primary }]}
          >
            {item.badge}
          </Text>
        </View>

        <Text style={[styles.slideTitle, { color: theme.colors.ink.primary }]}>
          {item.title}
        </Text>

        <Text
          style={[styles.slideDesc, { color: theme.colors.ink.secondary }]}
        >
          {item.description}
        </Text>

        <View style={styles.highlightRow}>
          {item.highlights.map((label) => (
            <View
              key={label}
              style={[
                styles.highlightPill,
                {
                  backgroundColor: theme.colors.bg.elevated,
                  borderColor: theme.colors.border.subtle,
                },
              ]}
            >
              <Text
                style={[
                  styles.highlightText,
                  { color: theme.colors.ink.primary },
                ]}
              >
                {label}
              </Text>
            </View>
          ))}
        </View>
      </Animated.View>
    </View>
  );
});

const SlideDot = React.memo(function SlideDot({
  index,
  slideWidth,
  scrollX,
  activeColor,
  inactiveColor,
}: {
  readonly index: number;
  readonly slideWidth: number;
  readonly scrollX: SharedValue<number>;
  readonly activeColor: string;
  readonly inactiveColor: string;
}) {
  const dotStyle = useAnimatedStyle(() => {
    const inputRange = [
      (index - 1) * slideWidth,
      index * slideWidth,
      (index + 1) * slideWidth,
    ];
    const width = interpolate(
      scrollX.get(),
      inputRange,
      [8, 24, 8],
      Extrapolation.CLAMP,
    );
    const opacity = interpolate(
      scrollX.get(),
      inputRange,
      [0.35, 1, 0.35],
      Extrapolation.CLAMP,
    );
    return {
      width,
      opacity,
      backgroundColor: width > 14 ? activeColor : inactiveColor,
    };
  });

  return <Animated.View style={[styles.dot, dotStyle]} />;
});

export interface WelcomeScreenProps {
  readonly theme: AppTheme;
  readonly activeSlide: number;
  readonly onSlideChange: (index: number) => void;
  readonly onComplete: () => void;
}

/**
 * First-launch 3-slide Reanimated onboarding experience for uKit Mobile.
 */
export const WelcomeScreen = React.memo(function WelcomeScreen({
  theme,
  activeSlide,
  onSlideChange,
  onComplete,
}: WelcomeScreenProps) {
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();
  const slideWidth = Math.max(300, Math.min(560, windowWidth));
  const isCompactHeight = windowHeight < 700;
  const scrollX = useSharedValue(activeSlide * slideWidth);
  const currentPageShared = useSharedValue(activeSlide);

  const assignListRef = useCallback(
    (node: FlatList<OnboardingSlideSpec> | null) => {
      listRefHolder.flatList = node;
    },
    [],
  );

  const scrollHandler = useAnimatedScrollHandler({
    onScroll: (event) => {
      const offsetX = event.contentOffset.x;
      scrollX.set(offsetX);
      const nextPage = Math.round(offsetX / slideWidth);
      if (
        nextPage !== currentPageShared.get() &&
        nextPage >= 0 &&
        nextPage < SLIDES.length
      ) {
        currentPageShared.set(nextPage);
        scheduleOnRN(fireSelectionHaptic);
        scheduleOnRN(onSlideChange, nextPage);
      }
    },
  });

  const getItemLayout = useCallback(
    (_: ArrayLike<OnboardingSlideSpec> | null | undefined, index: number) => ({
      length: slideWidth,
      offset: slideWidth * index,
      index,
    }),
    [slideWidth],
  );

  const renderItem = useCallback(
    ({ item, index }: { readonly item: OnboardingSlideSpec; readonly index: number }) => (
      <OnboardingSlideCard
        item={item}
        index={index}
        slideWidth={slideWidth}
        scrollX={scrollX}
        theme={theme}
      />
    ),
    [slideWidth, scrollX, theme],
  );

  const isLastSlide = activeSlide >= SLIDES.length - 1;

  const handlePrimaryPress = () => {
    void triggerLightHaptic();
    if (isLastSlide) {
      onComplete();
      return;
    }
    const nextIndex = activeSlide + 1;
    onSlideChange(nextIndex);
    listRefHolder.flatList?.scrollToOffset({
      offset: nextIndex * slideWidth,
      animated: true,
    });
  };

  return (
    <SafeAreaView
      style={[styles.safeArea, { backgroundColor: theme.colors.bg.canvas }]}
    >
      {/* Top Header */}
      <View style={styles.header}>
        <View style={styles.brandRow}>
          <UkitLogo size={36} theme={theme} />
          <View
            style={[
              styles.brandBadge,
              { backgroundColor: theme.colors.bg.surface },
            ]}
          >
            <Text style={[styles.brandName, { color: theme.colors.ink.primary }]}>
              uKit
            </Text>
          </View>
        </View>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Skip onboarding"
          onPress={() => {
            void triggerLightHaptic();
            onComplete();
          }}
          style={({ pressed }) => [
            styles.skipPill,
            {
              backgroundColor: theme.colors.bg.surface,
              opacity: pressed ? 0.75 : 1,
            },
          ]}
        >
          <Text
            style={[styles.skipText, { color: theme.colors.ink.secondary }]}
          >
            Skip
          </Text>
        </Pressable>
      </View>

      {/* 3-Slide Feature Carousel */}
      <View style={styles.carouselContainer}>
        <Animated.FlatList
          ref={assignListRef}
          data={SLIDES}
          horizontal
          pagingEnabled
          keyExtractor={(item) => item.id}
          renderItem={renderItem}
          getItemLayout={getItemLayout}
          windowSize={3}
          removeClippedSubviews
          onScroll={scrollHandler}
          scrollEventThrottle={16}
          showsHorizontalScrollIndicator={false}
          bounces={false}
          overScrollMode="never"
          style={{ width: slideWidth }}
        />
      </View>

      {/* Indicators + Primary CTA */}
      <View
        style={[
          styles.footer,
          isCompactHeight ? { paddingBottom: 16, gap: 14 } : undefined,
        ]}
      >
        <View style={styles.dotsRow}>
          {SLIDES.map((slide, idx) => (
            <SlideDot
              key={slide.id}
              index={idx}
              slideWidth={slideWidth}
              scrollX={scrollX}
              activeColor={theme.colors.accent.primary}
              inactiveColor={theme.colors.ink.muted}
            />
          ))}
        </View>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel={isLastSlide ? "Get Started" : "Next slide"}
          onPress={handlePrimaryPress}
          style={({ pressed }) => [
            styles.ctaButton,
            {
              backgroundColor: theme.colors.accent.primary,
              opacity: pressed ? 0.88 : 1,
            },
          ]}
        >
          <Text style={[styles.ctaText, { color: theme.colors.accent.ink }]}>
            {isLastSlide ? "Get Started" : "Next"}
          </Text>
          {isLastSlide ? (
            <Check size={18} color={theme.colors.accent.ink} strokeWidth={2.5} />
          ) : (
            <ArrowRight size={18} color={theme.colors.accent.ink} strokeWidth={2.4} />
          )}
        </Pressable>
      </View>
    </SafeAreaView>
  );
});

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },
  header: {
    paddingHorizontal: layout.screenPaddingH,
    paddingVertical: 14,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  brandRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  brandBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  brandName: {
    fontSize: 16,
    fontWeight: "800",
    letterSpacing: -0.3,
  },
  skipPill: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 999,
  },
  skipText: {
    fontSize: 13,
    fontWeight: "600",
  },
  carouselContainer: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  slideOuter: {
    paddingHorizontal: layout.screenPaddingH,
    justifyContent: "center",
  },
  slideCard: {
    borderRadius: 24,
    borderWidth: 1,
    padding: 24,
    gap: 14,
    alignItems: "center",
  },
  iconStage: {
    width: 76,
    height: 76,
    borderRadius: 24,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 4,
  },
  badgePill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 999,
  },
  badgeText: {
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 0.6,
  },
  slideTitle: {
    fontSize: 22,
    fontWeight: "800",
    textAlign: "center",
    letterSpacing: -0.4,
  },
  slideDesc: {
    fontSize: 14.5,
    lineHeight: 21,
    textAlign: "center",
  },
  highlightRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "center",
    gap: 8,
    marginTop: 6,
  },
  highlightPill: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
  },
  highlightText: {
    fontSize: 12,
    fontWeight: "600",
  },
  footer: {
    paddingHorizontal: layout.screenPaddingH,
    paddingBottom: 24,
    paddingTop: 12,
    gap: 18,
    alignItems: "center",
  },
  dotsRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
  },
  dot: {
    height: 8,
    borderRadius: 999,
  },
  ctaButton: {
    width: "100%",
    height: 52,
    borderRadius: 999,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  ctaText: {
    fontSize: 16,
    fontWeight: "700",
  },
});
