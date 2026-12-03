import {
  ChevronLeft,
  ChevronRight,
  Maximize2,
  Minimize2,
  ShieldAlert,
  Trash2,
} from "lucide-react-native";
import React, { useCallback } from "react";
import {
  Image,
  Pressable,
  StyleSheet,
  Switch,
  Text,
  View,
  useWindowDimensions,
} from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, {
  useAnimatedProps,
  useSharedValue,
} from "react-native-reanimated";
import Svg, { Rect } from "react-native-svg";
import { scheduleOnRN } from "react-native-worklets";
import {
  triggerLightHaptic,
  triggerSelectionHaptic,
} from "../../../core/Haptics";
import type { RedactionBox } from "../../../core/pdf/ghostRedact";
import { requestVisiblePdfThumbnails } from "../../../core/pdf/pdfThumbnails";
import { type AppTheme, layout } from "../../../theme/themes";
import type { OrganizePageItem } from "../Workspace.schema";

const AnimatedRect = Animated.createAnimatedComponent(Rect);

function fireLightHaptic() {
  void triggerLightHaptic();
}

function fireSelectionHaptic() {
  void triggerSelectionHaptic();
}

export interface GhostRedactCanvasHostProps {
  readonly pages: readonly OrganizePageItem[];
  readonly currentPageIndex: number;
  readonly regions: readonly RedactionBox[];
  readonly stripMetadata: boolean;
  readonly fullscreen: boolean;
  readonly theme: AppTheme;
  readonly onChangePage: (pageIndex: number) => void;
  readonly onAddRegion: (region: RedactionBox) => void;
  readonly onRemoveRegion: (id: string) => void;
  readonly onClearPage: () => void;
  readonly onToggleStripMetadata: (enabled: boolean) => void;
  readonly onToggleFullscreen: () => void;
}

export function GhostRedactCanvasHost({
  pages,
  currentPageIndex,
  regions,
  stripMetadata,
  fullscreen,
  theme,
  onChangePage,
  onAddRegion,
  onRemoveRegion,
  onClearPage,
  onToggleStripMetadata,
  onToggleFullscreen,
}: GhostRedactCanvasHostProps) {
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();
  const totalPages = Math.max(1, pages.length);
  const safePageIndex = Math.max(0, Math.min(totalPages - 1, currentPageIndex));
  const currentPage = pages[safePageIndex];

  if (currentPage && currentPage.uri === null) {
    requestVisiblePdfThumbnails([currentPage.pageNumber], 1080);
  }

  const stageWidth = Math.max(
    240,
    windowWidth - (fullscreen ? layout.screenPaddingH * 2 : layout.screenPaddingH * 2 + 28),
  );
  const aspectRatio =
    currentPage && currentPage.width > 0 && currentPage.height > 0
      ? currentPage.height / currentPage.width
      : 1.414;
  const maxStageHeight = fullscreen
    ? Math.max(320, windowHeight - 290)
    : Math.min(350, Math.round(windowHeight * 0.42));
  const stageHeight = Math.min(
    maxStageHeight,
    Math.round(stageWidth * aspectRatio),
  );
  const fittedStageWidth = Math.round(stageHeight / aspectRatio);

  const startX = useSharedValue(0);
  const startY = useSharedValue(0);
  const liveX = useSharedValue(0);
  const liveY = useSharedValue(0);
  const liveW = useSharedValue(0);
  const liveH = useSharedValue(0);
  const isDrawing = useSharedValue(0);

  const commitRegion = useCallback(
    (x1: number, y1: number, x2: number, y2: number) => {
      const nx1 = Math.max(0, Math.min(1, x1 / fittedStageWidth));
      const ny1 = Math.max(0, Math.min(1, y1 / stageHeight));
      const nx2 = Math.max(0, Math.min(1, x2 / fittedStageWidth));
      const ny2 = Math.max(0, Math.min(1, y2 / stageHeight));
      const minX = Math.min(nx1, nx2);
      const minY = Math.min(ny1, ny2);
      const w = Math.abs(nx2 - nx1);
      const h = Math.abs(ny2 - ny1);
      if (w < 0.025 || h < 0.015) return;

      fireLightHaptic();
      onAddRegion({
        id: `redact-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        pageIndex: safePageIndex,
        x: minX,
        y: minY,
        width: w,
        height: h,
      });
    },
    [fittedStageWidth, onAddRegion, safePageIndex, stageHeight],
  );

  const panGesture = Gesture.Pan()
    .minDistance(4)
    .onStart((evt) => {
      isDrawing.set(1);
      const cx = Math.max(0, Math.min(fittedStageWidth, evt.x));
      const cy = Math.max(0, Math.min(stageHeight, evt.y));
      startX.set(cx);
      startY.set(cy);
      liveX.set(cx);
      liveY.set(cy);
      liveW.set(0);
      liveH.set(0);
    })
    .onUpdate((evt) => {
      const cx = Math.max(0, Math.min(fittedStageWidth, evt.x));
      const cy = Math.max(0, Math.min(stageHeight, evt.y));
      liveX.set(Math.min(startX.value, cx));
      liveY.set(Math.min(startY.value, cy));
      liveW.set(Math.abs(cx - startX.value));
      liveH.set(Math.abs(cy - startY.value));
    })
    .onEnd((evt) => {
      isDrawing.set(0);
      const cx = Math.max(0, Math.min(fittedStageWidth, evt.x));
      const cy = Math.max(0, Math.min(stageHeight, evt.y));
      const x1 = startX.value;
      const y1 = startY.value;
      liveW.set(0);
      liveH.set(0);
      scheduleOnRN(commitRegion, x1, y1, cx, cy);
    });

  const liveRectProps = useAnimatedProps(() => ({
    x: liveX.value,
    y: liveY.value,
    width: liveW.value,
    height: liveH.value,
    opacity: isDrawing.value > 0 ? 0.9 : 0,
  }));

  const pageRegions = regions.filter((r) => r.pageIndex === safePageIndex);

  return (
    <View style={[styles.container, fullscreen ? { flex: 1 } : undefined]}>
      {/* Top Bar: Page Navigation + Clear Page + Full Screen */}
      <View
        style={[
          styles.topBar,
          {
            backgroundColor: theme.colors.bg.elevated,
            borderColor: theme.colors.border.subtle,
          },
        ]}
      >
        <View style={styles.pageNavGroup}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Previous page"
            disabled={safePageIndex <= 0}
            onPress={() => {
              fireSelectionHaptic();
              onChangePage(Math.max(0, safePageIndex - 1));
            }}
            style={[
              styles.iconBtn,
              { opacity: safePageIndex <= 0 ? 0.35 : 1 },
            ]}
          >
            <ChevronLeft size={18} color={theme.colors.ink.primary} />
          </Pressable>
          <Text style={[styles.pageLabel, { color: theme.colors.ink.primary }]}>
            {`Page ${safePageIndex + 1} of ${totalPages}`}
          </Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Next page"
            disabled={safePageIndex >= totalPages - 1}
            onPress={() => {
              fireSelectionHaptic();
              onChangePage(Math.min(totalPages - 1, safePageIndex + 1));
            }}
            style={[
              styles.iconBtn,
              { opacity: safePageIndex >= totalPages - 1 ? 0.35 : 1 },
            ]}
          >
            <ChevronRight size={18} color={theme.colors.ink.primary} />
          </Pressable>
        </View>

        <View style={styles.actionsRight}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Clear page redactions"
            disabled={pageRegions.length === 0}
            onPress={() => {
              fireSelectionHaptic();
              onClearPage();
            }}
            style={[
              styles.clearPill,
              {
                backgroundColor: theme.colors.bg.surface,
                borderColor: theme.colors.border.subtle,
                opacity: pageRegions.length === 0 ? 0.4 : 1,
              },
            ]}
          >
            <Trash2 size={13} color={theme.colors.status.danger} />
            <Text
              style={[
                styles.clearLabel,
                { color: theme.colors.status.danger },
              ]}
            >
              Clear Page
            </Text>
          </Pressable>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel={
              fullscreen ? "Minimize GhostRedact" : "Full screen GhostRedact"
            }
            onPress={() => {
              fireSelectionHaptic();
              onToggleFullscreen();
            }}
            style={[
              styles.iconBtn,
              {
                backgroundColor: theme.colors.bg.surface,
                borderWidth: layout.borderWidth,
                borderColor: theme.colors.border.subtle,
              },
            ]}
          >
            {fullscreen ? (
              <Minimize2 size={15} color={theme.colors.ink.primary} />
            ) : (
              <Maximize2 size={15} color={theme.colors.ink.primary} />
            )}
          </Pressable>
        </View>
      </View>

      {/* Interactive Redaction Canvas Stage */}
      <View
        style={[
          styles.stageOuter,
          {
            height: fullscreen ? undefined : stageHeight + 12,
            flex: fullscreen ? 1 : undefined,
            backgroundColor: theme.colors.bg.tonal,
            borderColor: theme.colors.border.subtle,
          },
        ]}
      >
        <GestureDetector gesture={panGesture}>
          <View
            style={[
              styles.stagePaper,
              {
                width: fittedStageWidth,
                height: stageHeight,
                backgroundColor: "#FFFFFF",
              },
            ]}
          >
            {currentPage?.uri ? (
              <Image
                source={{ uri: currentPage.uri }}
                resizeMode="contain"
                style={StyleSheet.absoluteFill}
              />
            ) : (
              <View style={styles.loadingPage}>
                <Text style={{ color: "#64748B", fontSize: 13 }}>
                  {`Rendering page ${safePageIndex + 1}...`}
                </Text>
              </View>
            )}

            {/* Live Drag Preview SVG */}
            <Svg
              width={fittedStageWidth}
              height={stageHeight}
              style={StyleSheet.absoluteFill}
              pointerEvents="none"
            >
              <AnimatedRect
                animatedProps={liveRectProps}
                fill="#000000"
                stroke="#EF4444"
                strokeWidth={1.5}
              />
            </Svg>

            {/* Interactive Tap-to-Delete Redaction Boxes */}
            {pageRegions.map((region) => (
              <Pressable
                key={region.id}
                accessibilityRole="button"
                accessibilityLabel="Remove redaction box"
                onPress={() => {
                  fireSelectionHaptic();
                  onRemoveRegion(region.id);
                }}
                style={[
                  styles.redactionBox,
                  {
                    left: region.x * fittedStageWidth,
                    top: region.y * stageHeight,
                    width: Math.max(12, region.width * fittedStageWidth),
                    height: Math.max(10, region.height * stageHeight),
                  },
                ]}
              />
            ))}
          </View>
        </GestureDetector>
      </View>

      <Text style={[styles.hintText, { color: theme.colors.ink.secondary }]}>
        Drag over sensitive text to burn black boxes. Tap any box to remove it.
      </Text>

      {/* Metadata Purge Toggle Row */}
      <View
        style={[
          styles.switchCard,
          {
            backgroundColor: theme.colors.bg.elevated,
            borderColor: theme.colors.border.subtle,
          },
        ]}
      >
        <View style={styles.switchLeft}>
          <View
            style={[
              styles.switchIconBadge,
              { backgroundColor: theme.colors.status.dangerSoft },
            ]}
          >
            <ShieldAlert size={18} color={theme.colors.status.danger} />
          </View>
          <View style={{ flex: 1, gap: 2 }}>
            <Text
              style={[
                styles.switchTitle,
                { color: theme.colors.ink.primary },
              ]}
            >
              Purge All Hidden Metadata (Author, EXIF, XMP)
            </Text>
            <Text
              style={[
                styles.switchSub,
                { color: theme.colors.ink.secondary },
              ]}
            >
              {`${regions.length} region${regions.length === 1 ? "" : "s"} queued for irreversible pixel burn`}
            </Text>
          </View>
        </View>

        <Switch
          value={stripMetadata}
          onValueChange={(next) => {
            fireSelectionHaptic();
            onToggleStripMetadata(next);
          }}
          trackColor={{
            false: theme.colors.border.subtle,
            true: theme.colors.accent.primary,
          }}
          thumbColor="#FFFFFF"
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: 10,
  },
  topBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: layout.radiusMd,
    borderWidth: layout.borderWidth,
    gap: 8,
  },
  pageNavGroup: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  iconBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: "center",
    justifyContent: "center",
  },
  pageLabel: {
    fontSize: 12.5,
    fontWeight: "700",
  },
  actionsRight: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  clearPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: layout.radiusPill,
    borderWidth: layout.borderWidth,
  },
  clearLabel: {
    fontSize: 11.5,
    fontWeight: "600",
  },
  stageOuter: {
    borderRadius: layout.radiusLg,
    borderWidth: layout.borderWidth,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
    padding: 6,
  },
  stagePaper: {
    borderRadius: 4,
    overflow: "hidden",
    elevation: 2,
    shadowColor: "#000000",
    shadowOpacity: 0.14,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
  },
  loadingPage: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  redactionBox: {
    position: "absolute",
    backgroundColor: "#000000",
    borderWidth: 1,
    borderColor: "#EF4444",
  },
  hintText: {
    fontSize: 12,
    textAlign: "center",
  },
  switchCard: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: layout.radiusMd,
    borderWidth: layout.borderWidth,
  },
  switchLeft: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  switchIconBadge: {
    width: 34,
    height: 34,
    borderRadius: layout.radiusSm,
    alignItems: "center",
    justifyContent: "center",
  },
  switchTitle: {
    fontSize: 13,
    fontWeight: "700",
  },
  switchSub: {
    fontSize: 11.5,
  },
});
