import {
  ChevronLeft,
  ChevronRight,
  Highlighter,
  ImagePlus,
  Maximize2,
  Minimize2,
  PenTool,
  Square,
  Trash2,
  Type,
  Undo2,
} from "lucide-react-native";
import React, { useCallback } from "react";
import {
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, {
  useAnimatedProps,
  useAnimatedStyle,
  useSharedValue,
} from "react-native-reanimated";
import Svg, { Line, Path, Rect } from "react-native-svg";
import { scheduleOnRN } from "react-native-worklets";
import {
  triggerLightHaptic,
  triggerSelectionHaptic,
} from "../../../core/Haptics";
import type {
  NormalizedPoint,
  PdfAnnotation,
} from "../../../core/pdf/annotatePdf";
import { requestVisiblePdfThumbnails } from "../../../core/pdf/pdfThumbnails";
import { type AppTheme, layout } from "../../../theme/themes";
import type { OrganizePageItem } from "../Workspace.schema";

export type PdfEditorTool = "text" | "highlight" | "draw" | "shape" | "image";
export type PdfEditorShapeKind = "rect" | "arrow";

const INK_SWATCHES = [
  "#111827",
  "#EF4444",
  "#2563EB",
  "#16A34A",
  "#F59E0B",
] as const;

const STROKE_SIZES = [
  { id: "S", label: "S", stroke: 2.5, font: 14 },
  { id: "M", label: "M", stroke: 4.5, font: 20 },
  { id: "L", label: "L", stroke: 8, font: 28 },
] as const;

const AnimatedPath = Animated.createAnimatedComponent(Path);
const AnimatedRect = Animated.createAnimatedComponent(Rect);
const AnimatedLine = Animated.createAnimatedComponent(Line);

function fireLightHaptic() {
  void triggerLightHaptic();
}

function fireSelectionHaptic() {
  void triggerSelectionHaptic();
}

function buildSvgPathFromNorm(
  points: readonly NormalizedPoint[],
  stageWidth: number,
  stageHeight: number,
): string {
  if (points.length === 0) return "";
  const first = points[0];
  if (!first) return "";
  let d = `M ${(first.x * stageWidth).toFixed(1)} ${(first.y * stageHeight).toFixed(1)}`;
  for (let i = 1; i < points.length; i += 1) {
    const pt = points[i];
    if (!pt) continue;
    d += ` L ${(pt.x * stageWidth).toFixed(1)} ${(pt.y * stageHeight).toFixed(1)}`;
  }
  return d;
}

export interface PdfEditorHostProps {
  readonly pages: readonly OrganizePageItem[];
  readonly currentPageIndex: number;
  readonly activeTool: PdfEditorTool;
  readonly shapeKind: PdfEditorShapeKind;
  readonly activeColor: string;
  readonly strokeWidth: number;
  readonly fontSize: number;
  readonly pendingText: string;
  readonly annotations: readonly PdfAnnotation[];
  readonly fullscreen: boolean;
  readonly theme: AppTheme;
  readonly onChangePage: (pageIndex: number) => void;
  readonly onSelectTool: (tool: PdfEditorTool) => void;
  readonly onSelectShapeKind: (kind: PdfEditorShapeKind) => void;
  readonly onSelectColor: (color: string) => void;
  readonly onSelectSize: (strokeWidth: number, fontSize: number) => void;
  readonly onChangePendingText: (text: string) => void;
  readonly onAddAnnotation: (annotation: PdfAnnotation) => void;
  readonly onMoveAnnotation: (id: string, x: number, y: number) => void;
  readonly onPickStampImage: () => void;
  readonly onUndoPage: () => void;
  readonly onClearPage: () => void;
  readonly onToggleFullscreen: () => void;
}

export function PdfEditorHost({
  pages,
  currentPageIndex,
  activeTool,
  shapeKind,
  activeColor,
  strokeWidth,
  fontSize,
  pendingText,
  annotations,
  fullscreen,
  theme,
  onChangePage,
  onSelectTool,
  onSelectShapeKind,
  onSelectColor,
  onSelectSize,
  onChangePendingText,
  onAddAnnotation,
  onMoveAnnotation,
  onPickStampImage,
  onUndoPage,
  onClearPage,
  onToggleFullscreen,
}: PdfEditorHostProps) {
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
    ? Math.max(320, windowHeight - 310)
    : Math.min(360, Math.round(windowHeight * 0.44));
  const stageHeight = Math.min(
    maxStageHeight,
    Math.round(stageWidth * aspectRatio),
  );
  const fittedStageWidth = Math.round(stageHeight / aspectRatio);

  // Zoom & Pan shared values for the stage
  const zoomScale = useSharedValue(1);
  const savedScale = useSharedValue(1);

  // Live in-progress drawing shared values (60fps UI thread)
  const livePathD = useSharedValue("");
  const liveRectX = useSharedValue(0);
  const liveRectY = useSharedValue(0);
  const liveRectW = useSharedValue(0);
  const liveRectH = useSharedValue(0);
  const liveLineX1 = useSharedValue(0);
  const liveLineY1 = useSharedValue(0);
  const liveLineX2 = useSharedValue(0);
  const liveLineY2 = useSharedValue(0);
  const isDrawingLive = useSharedValue(0);

  const stagePointsRef = useSharedValue<NormalizedPoint[]>([]);

  const commitDrawnStroke = useCallback(
    (points: readonly NormalizedPoint[]) => {
      if (points.length < 2) return;
      fireLightHaptic();
      onAddAnnotation({
        id: `ann-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        type: "draw",
        pageIndex: safePageIndex,
        points: [...points],
        color: activeColor,
        strokeWidth,
      });
    },
    [activeColor, onAddAnnotation, safePageIndex, strokeWidth],
  );

  const commitBoxAnnotation = useCallback(
    (x1: number, y1: number, x2: number, y2: number) => {
      const nx1 = Math.max(0, Math.min(1, x1 / fittedStageWidth));
      const ny1 = Math.max(0, Math.min(1, y1 / stageHeight));
      const nx2 = Math.max(0, Math.min(1, x2 / fittedStageWidth));
      const ny2 = Math.max(0, Math.min(1, y2 / stageHeight));
      const minX = Math.min(nx1, nx2);
      const minY = Math.min(ny1, ny2);
      const w = Math.max(0.04, Math.abs(nx2 - nx1));
      const h = Math.max(0.025, Math.abs(ny2 - ny1));

      fireLightHaptic();
      if (activeTool === "highlight") {
        onAddAnnotation({
          id: `ann-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          type: "highlight",
          pageIndex: safePageIndex,
          x: minX,
          y: minY,
          width: w,
          height: h,
          color: activeColor,
        });
      } else if (activeTool === "shape") {
        onAddAnnotation({
          id: `ann-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          type: "shape",
          pageIndex: safePageIndex,
          shapeKind,
          x: shapeKind === "arrow" ? nx1 : minX,
          y: shapeKind === "arrow" ? ny1 : minY,
          width: shapeKind === "arrow" ? nx2 - nx1 : w,
          height: shapeKind === "arrow" ? ny2 - ny1 : h,
          color: activeColor,
          strokeWidth,
        });
      }
    },
    [
      activeColor,
      activeTool,
      fittedStageWidth,
      onAddAnnotation,
      safePageIndex,
      shapeKind,
      stageHeight,
      strokeWidth,
    ],
  );

  const placeTextAtPoint = useCallback(
    (px: number, py: number) => {
      const text = pendingText.trim() || "Note";
      const nx = Math.max(0.02, Math.min(0.82, px / fittedStageWidth));
      const ny = Math.max(0.02, Math.min(0.9, py / stageHeight));
      fireLightHaptic();
      onAddAnnotation({
        id: `ann-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        type: "text",
        pageIndex: safePageIndex,
        x: nx,
        y: ny,
        text,
        color: activeColor,
        fontSize,
      });
    },
    [
      activeColor,
      fittedStageWidth,
      fontSize,
      onAddAnnotation,
      pendingText,
      safePageIndex,
      stageHeight,
    ],
  );

  const pinchGesture = Gesture.Pinch()
    .onUpdate((event) => {
      zoomScale.set(Math.max(1, Math.min(3, savedScale.value * event.scale)));
    })
    .onEnd(() => {
      savedScale.set(zoomScale.value);
    });

  const tapGesture = Gesture.Tap()
    .enabled(activeTool === "text" || activeTool === "image")
    .onEnd((event) => {
      if (activeTool === "text") {
        scheduleOnRN(placeTextAtPoint, event.x, event.y);
      } else if (activeTool === "image") {
        scheduleOnRN(onPickStampImage);
      }
    });

  const drawPanGesture = Gesture.Pan()
    .enabled(
      activeTool === "draw" ||
        activeTool === "highlight" ||
        activeTool === "shape",
    )
    .minDistance(2)
    .onStart((event) => {
      isDrawingLive.set(1);
      const cx = Math.max(0, Math.min(fittedStageWidth, event.x));
      const cy = Math.max(0, Math.min(stageHeight, event.y));
      liveLineX1.set(cx);
      liveLineY1.set(cy);
      liveLineX2.set(cx);
      liveLineY2.set(cy);
      liveRectX.set(cx);
      liveRectY.set(cy);
      liveRectW.set(0);
      liveRectH.set(0);
      if (activeTool === "draw") {
        const nx = cx / fittedStageWidth;
        const ny = cy / stageHeight;
        stagePointsRef.set([{ x: nx, y: ny }]);
        livePathD.set(`M ${cx.toFixed(1)} ${cy.toFixed(1)}`);
      }
    })
    .onUpdate((event) => {
      const cx = Math.max(0, Math.min(fittedStageWidth, event.x));
      const cy = Math.max(0, Math.min(stageHeight, event.y));
      if (activeTool === "draw") {
        const nx = cx / fittedStageWidth;
        const ny = cy / stageHeight;
        stagePointsRef.set([...stagePointsRef.value, { x: nx, y: ny }]);
        livePathD.set(`${livePathD.value} L ${cx.toFixed(1)} ${cy.toFixed(1)}`);
      } else {
        liveLineX2.set(cx);
        liveLineY2.set(cy);
        liveRectX.set(Math.min(liveLineX1.value, cx));
        liveRectY.set(Math.min(liveLineY1.value, cy));
        liveRectW.set(Math.abs(cx - liveLineX1.value));
        liveRectH.set(Math.abs(cy - liveLineY1.value));
      }
    })
    .onEnd(() => {
      isDrawingLive.set(0);
      if (activeTool === "draw") {
        const pts = stagePointsRef.value;
        livePathD.set("");
        stagePointsRef.set([]);
        scheduleOnRN(commitDrawnStroke, pts);
      } else {
        const x1 = liveLineX1.value;
        const y1 = liveLineY1.value;
        const x2 = liveLineX2.value;
        const y2 = liveLineY2.value;
        liveRectW.set(0);
        liveRectH.set(0);
        scheduleOnRN(commitBoxAnnotation, x1, y1, x2, y2);
      }
    });

  const stageGesture = Gesture.Simultaneous(
    pinchGesture,
    Gesture.Race(drawPanGesture, tapGesture),
  );

  const stageAnimatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: zoomScale.value }],
  }));

  const livePathProps = useAnimatedProps(() => ({
    d: livePathD.value,
  }));

  const liveRectProps = useAnimatedProps(() => ({
    x: liveRectX.value,
    y: liveRectY.value,
    width: liveRectW.value,
    height: liveRectH.value,
    opacity: isDrawingLive.value > 0 ? 1 : 0,
  }));

  const liveLineProps = useAnimatedProps(() => ({
    x1: liveLineX1.value,
    y1: liveLineY1.value,
    x2: liveLineX2.value,
    y2: liveLineY2.value,
    opacity: isDrawingLive.value > 0 ? 1 : 0,
  }));

  const pageAnnotations = annotations.filter(
    (ann) => ann.pageIndex === safePageIndex,
  );

  return (
    <View style={[styles.container, fullscreen ? { flex: 1 } : undefined]}>
      {/* Top Page Navigation & Full-Screen Bar */}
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

        <Pressable
          accessibilityRole="button"
          accessibilityLabel={fullscreen ? "Minimize editor" : "Full screen editor"}
          onPress={() => {
            fireSelectionHaptic();
            onToggleFullscreen();
          }}
          style={[
            styles.fullscreenPill,
            {
              backgroundColor: theme.colors.bg.surface,
              borderColor: theme.colors.border.subtle,
            },
          ]}
        >
          {fullscreen ? (
            <Minimize2 size={14} color={theme.colors.ink.primary} />
          ) : (
            <Maximize2 size={14} color={theme.colors.ink.primary} />
          )}
          <Text
            style={[
              styles.fullscreenLabel,
              { color: theme.colors.ink.primary },
            ]}
          >
            {fullscreen ? "Minimize" : "Full Screen"}
          </Text>
        </Pressable>
      </View>

      {/* Interactive Page Stage */}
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
        <GestureDetector gesture={stageGesture}>
          <Animated.View
            style={[
              styles.stagePaper,
              {
                width: fittedStageWidth,
                height: stageHeight,
                backgroundColor: "#FFFFFF",
              },
              stageAnimatedStyle,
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

            {/* Vector Annotation SVG Layer */}
            <Svg
              width={fittedStageWidth}
              height={stageHeight}
              style={StyleSheet.absoluteFill}
              pointerEvents="none"
            >
              {pageAnnotations.map((ann) => {
                if (ann.type === "highlight") {
                  return (
                    <Rect
                      key={ann.id}
                      x={ann.x * fittedStageWidth}
                      y={ann.y * stageHeight}
                      width={ann.width * fittedStageWidth}
                      height={ann.height * stageHeight}
                      fill={ann.color}
                      fillOpacity={0.35}
                      rx={2}
                    />
                  );
                }
                if (ann.type === "draw") {
                  const d = buildSvgPathFromNorm(
                    ann.points,
                    fittedStageWidth,
                    stageHeight,
                  );
                  return (
                    <Path
                      key={ann.id}
                      d={d}
                      stroke={ann.color}
                      strokeWidth={ann.strokeWidth}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      fill="none"
                    />
                  );
                }
                if (ann.type === "shape") {
                  if (ann.shapeKind === "rect") {
                    return (
                      <Rect
                        key={ann.id}
                        x={ann.x * fittedStageWidth}
                        y={ann.y * stageHeight}
                        width={ann.width * fittedStageWidth}
                        height={ann.height * stageHeight}
                        stroke={ann.color}
                        strokeWidth={ann.strokeWidth}
                        fill="none"
                      />
                    );
                  }
                  const x1 = ann.x * fittedStageWidth;
                  const y1 = ann.y * stageHeight;
                  const x2 = (ann.x + ann.width) * fittedStageWidth;
                  const y2 = (ann.y + ann.height) * stageHeight;
                  return (
                    <Line
                      key={ann.id}
                      x1={x1}
                      y1={y1}
                      x2={x2}
                      y2={y2}
                      stroke={ann.color}
                      strokeWidth={ann.strokeWidth}
                      strokeLinecap="round"
                    />
                  );
                }
                return null;
              })}

              {/* Live In-Progress Stroke / Box */}
              {activeTool === "draw" ? (
                <AnimatedPath
                  animatedProps={livePathProps}
                  stroke={activeColor}
                  strokeWidth={strokeWidth}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  fill="none"
                />
              ) : activeTool === "highlight" ? (
                <AnimatedRect
                  animatedProps={liveRectProps}
                  fill={activeColor}
                  fillOpacity={0.35}
                />
              ) : activeTool === "shape" && shapeKind === "rect" ? (
                <AnimatedRect
                  animatedProps={liveRectProps}
                  stroke={activeColor}
                  strokeWidth={strokeWidth}
                  fill="none"
                />
              ) : activeTool === "shape" && shapeKind === "arrow" ? (
                <AnimatedLine
                  animatedProps={liveLineProps}
                  stroke={activeColor}
                  strokeWidth={strokeWidth}
                  strokeLinecap="round"
                />
              ) : null}
            </Svg>

            {/* Draggable Text Boxes & Image Stamps */}
            {pageAnnotations.map((ann) => {
              if (ann.type === "text") {
                return (
                  <DraggableOverlayBox
                    key={ann.id}
                    id={ann.id}
                    x={ann.x * fittedStageWidth}
                    y={ann.y * stageHeight}
                    stageWidth={fittedStageWidth}
                    stageHeight={stageHeight}
                    onCommitPosition={onMoveAnnotation}
                  >
                    <View style={styles.textStamp}>
                      <Text
                        style={{
                          color: ann.color,
                          fontSize: Math.max(11, Math.round(ann.fontSize * 0.72)),
                          fontWeight: "700",
                        }}
                      >
                        {ann.text}
                      </Text>
                    </View>
                  </DraggableOverlayBox>
                );
              }
              if (ann.type === "image") {
                return (
                  <DraggableOverlayBox
                    key={ann.id}
                    id={ann.id}
                    x={ann.x * fittedStageWidth}
                    y={ann.y * stageHeight}
                    stageWidth={fittedStageWidth}
                    stageHeight={stageHeight}
                    onCommitPosition={onMoveAnnotation}
                  >
                    <Image
                      source={{ uri: ann.uri }}
                      resizeMode="contain"
                      style={{
                        width: ann.width * fittedStageWidth,
                        height: ann.height * stageHeight,
                      }}
                    />
                  </DraggableOverlayBox>
                );
              }
              return null;
            })}
          </Animated.View>
        </GestureDetector>
      </View>

      {/* Inline Text Input when Text Tool is active */}
      {activeTool === "text" ? (
        <View
          style={[
            styles.textInputBar,
            {
              backgroundColor: theme.colors.bg.elevated,
              borderColor: theme.colors.border.subtle,
            },
          ]}
        >
          <TextInput
            value={pendingText}
            onChangeText={onChangePendingText}
            placeholder="Type text, then tap on page to place"
            placeholderTextColor={theme.colors.ink.muted}
            style={[styles.textInputField, { color: theme.colors.ink.primary }]}
          />
        </View>
      ) : null}

      {/* Compact Style Controls Row */}
      <View
        style={[
          styles.styleBar,
          {
            backgroundColor: theme.colors.bg.elevated,
            borderColor: theme.colors.border.subtle,
          },
        ]}
      >
        <View style={styles.swatchesRow}>
          {INK_SWATCHES.map((swatch) => {
            const selected = activeColor === swatch;
            return (
              <Pressable
                key={swatch}
                accessibilityRole="button"
                accessibilityLabel={`Color ${swatch}`}
                onPress={() => {
                  fireSelectionHaptic();
                  onSelectColor(swatch);
                }}
                style={[
                  styles.swatchOuter,
                  {
                    borderColor: selected
                      ? theme.colors.accent.primary
                      : "transparent",
                  },
                ]}
              >
                <View
                  style={[styles.swatchInner, { backgroundColor: swatch }]}
                />
              </Pressable>
            );
          })}
        </View>

        <View style={styles.sizesRow}>
          {activeTool === "shape" ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Toggle shape kind"
              onPress={() => {
                fireSelectionHaptic();
                onSelectShapeKind(shapeKind === "rect" ? "arrow" : "rect");
              }}
              style={[
                styles.sizePill,
                {
                  backgroundColor: theme.colors.accent.soft,
                  borderColor: theme.colors.accent.primary,
                },
              ]}
            >
              <Text
                style={{
                  fontSize: 11,
                  fontWeight: "700",
                  color: theme.colors.accent.primary,
                }}
              >
                {shapeKind === "rect" ? "Box" : "Arrow"}
              </Text>
            </Pressable>
          ) : null}

          {STROKE_SIZES.map((sz) => {
            const active = strokeWidth === sz.stroke;
            return (
              <Pressable
                key={sz.id}
                accessibilityRole="button"
                accessibilityLabel={`Size ${sz.label}`}
                onPress={() => {
                  fireSelectionHaptic();
                  onSelectSize(sz.stroke, sz.font);
                }}
                style={[
                  styles.sizePill,
                  {
                    backgroundColor: active
                      ? theme.colors.accent.soft
                      : theme.colors.bg.surface,
                    borderColor: active
                      ? theme.colors.accent.primary
                      : theme.colors.border.subtle,
                  },
                ]}
              >
                <Text
                  style={{
                    fontSize: 11,
                    fontWeight: "700",
                    color: active
                      ? theme.colors.accent.primary
                      : theme.colors.ink.secondary,
                  }}
                >
                  {sz.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      {/* Bottom Editor Toolbar */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.toolbarRow}
      >
        {(
          [
            { id: "text", label: "Text", Icon: Type },
            { id: "highlight", label: "Highlight", Icon: Highlighter },
            { id: "draw", label: "Draw", Icon: PenTool },
            { id: "shape", label: "Shapes", Icon: Square },
            { id: "image", label: "Image", Icon: ImagePlus },
          ] as const
        ).map((tool) => {
          const active = activeTool === tool.id;
          const IconComponent = tool.Icon;
          return (
            <Pressable
              key={tool.id}
              accessibilityRole="button"
              accessibilityLabel={tool.label}
              onPress={() => {
                fireSelectionHaptic();
                onSelectTool(tool.id);
                if (tool.id === "image") {
                  onPickStampImage();
                }
              }}
              style={[
                styles.toolButton,
                {
                  backgroundColor: active
                    ? theme.colors.accent.primary
                    : theme.colors.bg.elevated,
                  borderColor: active
                    ? theme.colors.accent.primary
                    : theme.colors.border.subtle,
                },
              ]}
            >
              <IconComponent
                size={16}
                color={active ? theme.colors.accent.ink : theme.colors.ink.primary}
              />
              <Text
                style={[
                  styles.toolLabel,
                  {
                    color: active
                      ? theme.colors.accent.ink
                      : theme.colors.ink.primary,
                  },
                ]}
              >
                {tool.label}
              </Text>
            </Pressable>
          );
        })}

        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Undo last annotation"
          disabled={pageAnnotations.length === 0}
          onPress={() => {
            fireSelectionHaptic();
            onUndoPage();
          }}
          style={[
            styles.toolButton,
            {
              backgroundColor: theme.colors.bg.elevated,
              borderColor: theme.colors.border.subtle,
              opacity: pageAnnotations.length === 0 ? 0.4 : 1,
            },
          ]}
        >
          <Undo2 size={16} color={theme.colors.ink.primary} />
          <Text style={[styles.toolLabel, { color: theme.colors.ink.primary }]}>
            Undo
          </Text>
        </Pressable>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Clear page annotations"
          disabled={pageAnnotations.length === 0}
          onPress={() => {
            fireSelectionHaptic();
            onClearPage();
          }}
          style={[
            styles.toolButton,
            {
              backgroundColor: theme.colors.bg.elevated,
              borderColor: theme.colors.border.subtle,
              opacity: pageAnnotations.length === 0 ? 0.4 : 1,
            },
          ]}
        >
          <Trash2 size={16} color={theme.colors.status.danger} />
          <Text
            style={[styles.toolLabel, { color: theme.colors.status.danger }]}
          >
            Clear
          </Text>
        </Pressable>
      </ScrollView>
    </View>
  );
}

function DraggableOverlayBox({
  id,
  x,
  y,
  stageWidth,
  stageHeight,
  onCommitPosition,
  children,
}: {
  readonly id: string;
  readonly x: number;
  readonly y: number;
  readonly stageWidth: number;
  readonly stageHeight: number;
  readonly onCommitPosition: (id: string, nx: number, ny: number) => void;
  readonly children: React.ReactNode;
}) {
  const dx = useSharedValue(0);
  const dy = useSharedValue(0);

  const pan = Gesture.Pan()
    .onUpdate((evt) => {
      dx.set(evt.translationX);
      dy.set(evt.translationY);
    })
    .onEnd((evt) => {
      const nextX = Math.max(0, Math.min(0.88, (x + evt.translationX) / stageWidth));
      const nextY = Math.max(0, Math.min(0.92, (y + evt.translationY) / stageHeight));
      dx.set(0);
      dy.set(0);
      scheduleOnRN(onCommitPosition, id, nextX, nextY);
    });

  const style = useAnimatedStyle(() => ({
    position: "absolute",
    left: x,
    top: y,
    transform: [{ translateX: dx.value }, { translateY: dy.value }],
  }));

  return (
    <GestureDetector gesture={pan}>
      <Animated.View style={style}>{children}</Animated.View>
    </GestureDetector>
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
  },
  pageNavGroup: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  iconBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: "center",
    justifyContent: "center",
  },
  pageLabel: {
    fontSize: 13,
    fontWeight: "700",
  },
  fullscreenPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: layout.radiusPill,
    borderWidth: layout.borderWidth,
  },
  fullscreenLabel: {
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
  textStamp: {
    paddingHorizontal: 4,
    paddingVertical: 2,
    borderWidth: 1,
    borderColor: "rgba(37, 99, 235, 0.35)",
    borderStyle: "dashed",
    borderRadius: 4,
    backgroundColor: "rgba(255,255,255,0.6)",
  },
  textInputBar: {
    borderRadius: layout.radiusMd,
    borderWidth: layout.borderWidth,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  textInputField: {
    fontSize: 13.5,
    padding: 0,
  },
  styleBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: layout.radiusMd,
    borderWidth: layout.borderWidth,
    gap: 8,
  },
  swatchesRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  swatchOuter: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 2,
    alignItems: "center",
    justifyContent: "center",
  },
  swatchInner: {
    width: 16,
    height: 16,
    borderRadius: 8,
  },
  sizesRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  sizePill: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: layout.radiusPill,
    borderWidth: layout.borderWidth,
  },
  toolbarRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingVertical: 2,
  },
  toolButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: layout.radiusMd,
    borderWidth: layout.borderWidth,
  },
  toolLabel: {
    fontSize: 12.5,
    fontWeight: "600",
  },
});
