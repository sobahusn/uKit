import React, { useCallback, useEffect, useMemo } from "react";
import {
  Image as RNImage,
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
} from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";
import {
  type CropAspectOption,
  type ImageCropRect,
  computeContainBounds,
  mapPreviewCropToSourcePixels,
} from "../../core/EnginesLayer";
import { type AppTheme, layout } from "../../theme/themes";

export interface InteractiveImageCropperHostProps {
  readonly uri: string;
  readonly imageWidth?: number | undefined;
  readonly imageHeight?: number | undefined;
  readonly aspect: CropAspectOption;
  readonly cropRect: ImageCropRect | null;
  readonly theme: AppTheme;
  readonly onCropChange: (payload: {
    readonly rect: ImageCropRect;
    readonly sourceWidth: number;
    readonly sourceHeight: number;
  }) => void;
}

type CropHandle =
  | "move"
  | "top-left"
  | "top-right"
  | "bottom-left"
  | "bottom-right"
  | "top"
  | "bottom"
  | "left"
  | "right";

const MIN_NORM = 0.12;
const VIEWPORT_MIN_HEIGHT = 340;

function ratioValue(aspect: CropAspectOption): number {
  "worklet";
  switch (aspect) {
    case "1:1":
      return 1;
    case "4:3":
      return 4 / 3;
    case "16:9":
      return 16 / 9;
    case "free":
      return 0;
  }
}

function clampWorklet(val: number, min: number, max: number): number {
  "worklet";
  return Math.max(min, Math.min(max, val));
}

function buildCenteredNormRect(
  natW: number,
  natH: number,
  aspect: CropAspectOption,
): { readonly x: number; readonly y: number; readonly w: number; readonly h: number } {
  const targetRatio = ratioValue(aspect);
  if (targetRatio <= 0 || natW <= 0 || natH <= 0) {
    return { x: 0, y: 0, w: 1, h: 1 };
  }
  const currentRatio = natW / natH;
  if (currentRatio > targetRatio) {
    const w = (natH * targetRatio) / natW;
    return { x: (1 - w) / 2, y: 0, w, h: 1 };
  }
  const h = natW / (targetRatio * natH);
  return { x: 0, y: (1 - h) / 2, w: 1, h };
}

export function InteractiveImageCropperHost({
  uri,
  imageWidth,
  imageHeight,
  aspect,
  cropRect,
  theme,
  onCropChange,
}: InteractiveImageCropperHostProps) {
  const { width: windowWidth } = useWindowDimensions();
  const initialNatW = imageWidth && imageWidth > 0 ? imageWidth : 1000;
  const initialNatH = imageHeight && imageHeight > 0 ? imageHeight : 1000;
  const initialContainerW = Math.max(240, windowWidth - 64);
  const initialBounds = computeContainBounds(
    initialContainerW,
    VIEWPORT_MIN_HEIGHT,
    initialNatW,
    initialNatH,
  );

  const containerWidth = useSharedValue(initialContainerW);
  const containerHeight = useSharedValue(VIEWPORT_MIN_HEIGHT);
  const naturalWidth = useSharedValue(initialNatW);
  const naturalHeight = useSharedValue(initialNatH);
  const renderedWidth = useSharedValue(initialBounds.renderedWidth);
  const renderedHeight = useSharedValue(initialBounds.renderedHeight);
  const offsetX = useSharedValue(initialBounds.offsetX);
  const offsetY = useSharedValue(initialBounds.offsetY);

  const normX = useSharedValue(0);
  const normY = useSharedValue(0);
  const normW = useSharedValue(1);
  const normH = useSharedValue(1);

  const startX = useSharedValue(0);
  const startY = useSharedValue(0);
  const startW = useSharedValue(1);
  const startH = useSharedValue(1);

  const syncContainBounds = useCallback(
    (cw: number, ch: number, nw: number, nh: number) => {
      const bounds = computeContainBounds(cw, ch, nw, nh);
      renderedWidth.set(bounds.renderedWidth);
      renderedHeight.set(bounds.renderedHeight);
      offsetX.set(bounds.offsetX);
      offsetY.set(bounds.offsetY);
    },
    [offsetX, offsetY, renderedHeight, renderedWidth],
  );

  const emitCropPixels = useCallback(
    (
      nx: number,
      ny: number,
      nw: number,
      nh: number,
      rendW: number,
      rendH: number,
      natW: number,
      natH: number,
    ) => {
      const mapped = mapPreviewCropToSourcePixels({
        cropBox: {
          originX: nx * rendW,
          originY: ny * rendH,
          width: nw * rendW,
          height: nh * rendH,
        },
        renderedWidth: rendW,
        renderedHeight: rendH,
        naturalWidth: natW,
        naturalHeight: natH,
      });
      if (mapped !== undefined) {
        onCropChange({
          rect: mapped,
          sourceWidth: Math.round(natW),
          sourceHeight: Math.round(natH),
        });
      }
    },
    [onCropChange],
  );

  useEffect(() => {
    let active = true;
    const applyNaturalSize = (w: number, h: number) => {
      if (!active || w <= 0 || h <= 0) return;
      naturalWidth.set(w);
      naturalHeight.set(h);
      syncContainBounds(containerWidth.get(), containerHeight.get(), w, h);
    };

    if (imageWidth && imageWidth > 0 && imageHeight && imageHeight > 0) {
      applyNaturalSize(imageWidth, imageHeight);
    }

    if (typeof RNImage.getSize === "function" && uri.length > 0) {
      RNImage.getSize(
        uri,
        (w, h) => {
          applyNaturalSize(w, h);
        },
        () => {
          // Fall back to metadata/onLoad dimensions when getSize cannot probe URI
        },
      );
    }

    return () => {
      active = false;
    };
  }, [
    containerHeight,
    containerWidth,
    imageHeight,
    imageWidth,
    naturalHeight,
    naturalWidth,
    syncContainBounds,
    uri,
  ]);

  useEffect(() => {
    const natW = naturalWidth.get();
    const natH = naturalHeight.get();
    if (cropRect !== null && natW > 0 && natH > 0) {
      const nx = Math.max(0, Math.min(1 - MIN_NORM, cropRect.originX / natW));
      const ny = Math.max(0, Math.min(1 - MIN_NORM, cropRect.originY / natH));
      const nw = Math.max(MIN_NORM, Math.min(1 - nx, cropRect.width / natW));
      const nh = Math.max(MIN_NORM, Math.min(1 - ny, cropRect.height / natH));
      normX.set(nx);
      normY.set(ny);
      normW.set(nw);
      normH.set(nh);
      return;
    }

    const centered = buildCenteredNormRect(natW, natH, aspect);
    normX.set(centered.x);
    normY.set(centered.y);
    normW.set(centered.w);
    normH.set(centered.h);
  }, [aspect, cropRect, naturalHeight, naturalWidth, normH, normW, normX, normY, uri]);

  const makeHandleGesture = useCallback(
    (handle: CropHandle) =>
      Gesture.Pan()
        .minDistance(2)
        .onBegin(() => {
          startX.set(normX.get());
          startY.set(normY.get());
          startW.set(normW.get());
          startH.set(normH.get());
        })
        .onUpdate((event) => {
          const rw = Math.max(100, renderedWidth.get());
          const rh = Math.max(100, renderedHeight.get());
          const dx = event.translationX / rw;
          const dy = event.translationY / rh;
          const sx = startX.get();
          const sy = startY.get();
          const sw = startW.get();
          const sh = startH.get();
          const sRight = sx + sw;
          const sBottom = sy + sh;

          if (handle === "move") {
            normX.set(clampWorklet(sx + dx, 0, 1 - sw));
            normY.set(clampWorklet(sy + dy, 0, 1 - sh));
            return;
          }

          const targetPxRatio = ratioValue(aspect);
          const natW = Math.max(1, naturalWidth.get());
          const natH = Math.max(1, naturalHeight.get());
          const normAspect = targetPxRatio > 0 ? targetPxRatio * (natH / natW) : 0;

          if (normAspect <= 0) {
            let nx = sx;
            let ny = sy;
            let nw = sw;
            let nh = sh;

            if (handle === "left" || handle === "top-left" || handle === "bottom-left") {
              nx = clampWorklet(sx + dx, 0, sRight - MIN_NORM);
              nw = sRight - nx;
            } else if (
              handle === "right" ||
              handle === "top-right" ||
              handle === "bottom-right"
            ) {
              nw = clampWorklet(sw + dx, MIN_NORM, 1 - sx);
            }

            if (handle === "top" || handle === "top-left" || handle === "top-right") {
              ny = clampWorklet(sy + dy, 0, sBottom - MIN_NORM);
              nh = sBottom - ny;
            } else if (
              handle === "bottom" ||
              handle === "bottom-left" ||
              handle === "bottom-right"
            ) {
              nh = clampWorklet(sh + dy, MIN_NORM, 1 - sy);
            }

            normX.set(nx);
            normY.set(ny);
            normW.set(nw);
            normH.set(nh);
            return;
          }

          const minW = Math.max(MIN_NORM, MIN_NORM * normAspect);
          const minH = minW / normAspect;

          if (handle === "bottom-right") {
            const availW = 1 - sx;
            const availH = 1 - sy;
            const maxW = Math.min(availW, availH * normAspect);
            const nextW = clampWorklet(sw + dx, Math.min(minW, maxW), maxW);
            normW.set(nextW);
            normH.set(nextW / normAspect);
            return;
          }

          if (handle === "bottom-left") {
            const availW = sRight;
            const availH = 1 - sy;
            const maxW = Math.min(availW, availH * normAspect);
            const nextW = clampWorklet(sw - dx, Math.min(minW, maxW), maxW);
            normX.set(sRight - nextW);
            normW.set(nextW);
            normH.set(nextW / normAspect);
            return;
          }

          if (handle === "top-right") {
            const availW = 1 - sx;
            const availH = sBottom;
            const maxW = Math.min(availW, availH * normAspect);
            const nextW = clampWorklet(sw + dx, Math.min(minW, maxW), maxW);
            const nextH = nextW / normAspect;
            normY.set(sBottom - nextH);
            normW.set(nextW);
            normH.set(nextH);
            return;
          }

          if (handle === "top-left") {
            const availW = sRight;
            const availH = sBottom;
            const maxW = Math.min(availW, availH * normAspect);
            const nextW = clampWorklet(sw - dx, Math.min(minW, maxW), maxW);
            const nextH = nextW / normAspect;
            normX.set(sRight - nextW);
            normY.set(sBottom - nextH);
            normW.set(nextW);
            normH.set(nextH);
            return;
          }

          if (handle === "left" || handle === "right") {
            const maxW = Math.min(handle === "left" ? sRight : 1 - sx, normAspect);
            const nextW = clampWorklet(
              handle === "left" ? sw - dx : sw + dx,
              Math.min(minW, maxW),
              maxW,
            );
            const nextH = nextW / normAspect;
            const nextX = handle === "left" ? sRight - nextW : sx;
            const nextY = clampWorklet(sy + (sh - nextH) / 2, 0, 1 - nextH);
            normX.set(nextX);
            normY.set(nextY);
            normW.set(nextW);
            normH.set(nextH);
            return;
          }

          const maxH = Math.min(handle === "top" ? sBottom : 1 - sy, 1 / normAspect);
          const nextH = clampWorklet(
            handle === "top" ? sh - dy : sh + dy,
            Math.min(minH, maxH),
            maxH,
          );
          const nextW = nextH * normAspect;
          const nextY = handle === "top" ? sBottom - nextH : sy;
          const nextX = clampWorklet(sx + (sw - nextW) / 2, 0, 1 - nextW);
          normX.set(nextX);
          normY.set(nextY);
          normW.set(nextW);
          normH.set(nextH);
        })
        .onFinalize((_event, success) => {
          if (!success) return;
          scheduleOnRN(
            emitCropPixels,
            normX.get(),
            normY.get(),
            normW.get(),
            normH.get(),
            renderedWidth.get(),
            renderedHeight.get(),
            naturalWidth.get(),
            naturalHeight.get(),
          );
        }),
    [
      aspect,
      emitCropPixels,
      naturalHeight,
      naturalWidth,
      normH,
      normW,
      normX,
      normY,
      renderedHeight,
      renderedWidth,
      startH,
      startW,
      startX,
      startY,
    ],
  );

  const moveGesture = useMemo(() => makeHandleGesture("move"), [makeHandleGesture]);
  const tlGesture = useMemo(() => makeHandleGesture("top-left"), [makeHandleGesture]);
  const trGesture = useMemo(() => makeHandleGesture("top-right"), [makeHandleGesture]);
  const blGesture = useMemo(() => makeHandleGesture("bottom-left"), [makeHandleGesture]);
  const brGesture = useMemo(() => makeHandleGesture("bottom-right"), [makeHandleGesture]);
  const topGesture = useMemo(() => makeHandleGesture("top"), [makeHandleGesture]);
  const bottomGesture = useMemo(() => makeHandleGesture("bottom"), [makeHandleGesture]);
  const leftGesture = useMemo(() => makeHandleGesture("left"), [makeHandleGesture]);
  const rightGesture = useMemo(() => makeHandleGesture("right"), [makeHandleGesture]);

  const overlayCanvasStyle = useAnimatedStyle(() => ({
    left: offsetX.get(),
    top: offsetY.get(),
    width: renderedWidth.get(),
    height: renderedHeight.get(),
  }));

  const cropBoxStyle = useAnimatedStyle(() => {
    const rw = renderedWidth.get();
    const rh = renderedHeight.get();
    return {
      left: normX.get() * rw,
      top: normY.get() * rh,
      width: normW.get() * rw,
      height: normH.get() * rh,
    };
  });

  const topMaskStyle = useAnimatedStyle(() => ({
    top: 0,
    left: 0,
    right: 0,
    height: Math.max(0, normY.get() * renderedHeight.get()),
  }));

  const bottomMaskStyle = useAnimatedStyle(() => {
    const rh = renderedHeight.get();
    const bottomY = (normY.get() + normH.get()) * rh;
    return {
      top: Math.max(0, bottomY),
      left: 0,
      right: 0,
      height: Math.max(0, rh - bottomY),
    };
  });

  const leftMaskStyle = useAnimatedStyle(() => {
    const rw = renderedWidth.get();
    const rh = renderedHeight.get();
    return {
      top: Math.max(0, normY.get() * rh),
      left: 0,
      width: Math.max(0, normX.get() * rw),
      height: Math.max(0, normH.get() * rh),
    };
  });

  const rightMaskStyle = useAnimatedStyle(() => {
    const rw = renderedWidth.get();
    const rh = renderedHeight.get();
    const rightX = (normX.get() + normW.get()) * rw;
    return {
      top: Math.max(0, normY.get() * rh),
      left: Math.max(0, rightX),
      width: Math.max(0, rw - rightX),
      height: Math.max(0, normH.get() * rh),
    };
  });

  const activeDimensionsLabel = useMemo(() => {
    if (cropRect !== null) {
      return `${cropRect.width} × ${cropRect.height} px`;
    }
    if (imageWidth && imageHeight) {
      const centered = buildCenteredNormRect(imageWidth, imageHeight, aspect);
      return `${Math.max(1, Math.round(centered.w * imageWidth))} × ${Math.max(1, Math.round(centered.h * imageHeight))} px`;
    }
    return "Drag L-brackets or edges to adjust crop";
  }, [aspect, cropRect, imageHeight, imageWidth]);

  return (
    <View style={styles.outer}>
      <View
        style={[
          styles.viewport,
          {
            backgroundColor: theme.colors.bg.elevated,
            borderRadius: layout.radiusMd,
            borderColor: theme.colors.border.subtle,
          },
        ]}
        onLayout={(event) => {
          const cw = Math.max(200, event.nativeEvent.layout.width);
          const ch = Math.max(VIEWPORT_MIN_HEIGHT, event.nativeEvent.layout.height);
          containerWidth.set(cw);
          containerHeight.set(ch);
          syncContainBounds(cw, ch, naturalWidth.get(), naturalHeight.get());
        }}
      >
        <RNImage
          source={{ uri }}
          resizeMode="contain"
          style={styles.image}
          onLoad={(event) => {
            const src = event.nativeEvent.source;
            if (src?.width > 0 && src?.height > 0) {
              naturalWidth.set(src.width);
              naturalHeight.set(src.height);
              syncContainBounds(
                containerWidth.get(),
                containerHeight.get(),
                src.width,
                src.height,
              );
              if (cropRect === null) {
                const centered = buildCenteredNormRect(src.width, src.height, aspect);
                normX.set(centered.x);
                normY.set(centered.y);
                normW.set(centered.w);
                normH.set(centered.h);
              }
            }
          }}
        />

        {/* Letterbox-aligned crop coordinate space */}
        <Animated.View style={[styles.overlayCanvas, overlayCanvasStyle]}>
          {/* Darkened outer masks */}
          <Animated.View pointerEvents="none" style={[styles.mask, topMaskStyle]} />
          <Animated.View pointerEvents="none" style={[styles.mask, bottomMaskStyle]} />
          <Animated.View pointerEvents="none" style={[styles.mask, leftMaskStyle]} />
          <Animated.View pointerEvents="none" style={[styles.mask, rightMaskStyle]} />

          {/* Active interactive crop rectangle */}
          <Animated.View
            style={[
              styles.cropBox,
              { borderColor: theme.colors.accent.primary },
              cropBoxStyle,
            ]}
          >
            {/* Rule-of-thirds grid */}
            <View pointerEvents="none" style={[styles.gridLineV, { left: "33.33%" }]} />
            <View pointerEvents="none" style={[styles.gridLineV, { left: "66.66%" }]} />
            <View pointerEvents="none" style={[styles.gridLineH, { top: "33.33%" }]} />
            <View pointerEvents="none" style={[styles.gridLineH, { top: "66.66%" }]} />

            {/* Center drag-to-move region */}
            <GestureDetector gesture={moveGesture}>
              <View
                accessibilityLabel="Drag crop selection"
                style={styles.moveRegion}
              />
            </GestureDetector>

            {/* 4 Edge Handles */}
            <EdgeHandle gesture={topGesture} position="top" label="Top crop edge" />
            <EdgeHandle gesture={bottomGesture} position="bottom" label="Bottom crop edge" />
            <EdgeHandle gesture={leftGesture} position="left" label="Left crop edge" />
            <EdgeHandle gesture={rightGesture} position="right" label="Right crop edge" />

            {/* 4 High-Visibility L-Bracket Corner Handles (44x44 touch area) */}
            <CornerLBracket
              gesture={tlGesture}
              corner="top-left"
              color="#FFFFFF"
              label="Top left crop corner"
            />
            <CornerLBracket
              gesture={trGesture}
              corner="top-right"
              color="#FFFFFF"
              label="Top right crop corner"
            />
            <CornerLBracket
              gesture={blGesture}
              corner="bottom-left"
              color="#FFFFFF"
              label="Bottom left crop corner"
            />
            <CornerLBracket
              gesture={brGesture}
              corner="bottom-right"
              color="#FFFFFF"
              label="Bottom right crop corner"
            />
          </Animated.View>
        </Animated.View>
      </View>

      <Text
        style={{
          fontSize: 11.5,
          fontVariant: ["tabular-nums"],
          color: theme.colors.ink.secondary,
        }}
      >
        {`Crop selection: ${activeDimensionsLabel}`}
      </Text>
    </View>
  );
}

function CornerLBracket({
  gesture,
  corner,
  color,
  label,
}: {
  readonly gesture: ReturnType<typeof Gesture.Pan>;
  readonly corner: "top-left" | "top-right" | "bottom-left" | "bottom-right";
  readonly color: string;
  readonly label: string;
}) {
  const posStyle =
    corner === "top-left"
      ? styles.cornerTL
      : corner === "top-right"
        ? styles.cornerTR
        : corner === "bottom-left"
          ? styles.cornerBL
          : styles.cornerBR;

  const armBorderStyle =
    corner === "top-left"
      ? { borderTopWidth: 4, borderLeftWidth: 4, top: 18, left: 18 }
      : corner === "top-right"
        ? { borderTopWidth: 4, borderRightWidth: 4, top: 18, right: 18 }
        : corner === "bottom-left"
          ? { borderBottomWidth: 4, borderLeftWidth: 4, bottom: 18, left: 18 }
          : { borderBottomWidth: 4, borderRightWidth: 4, bottom: 18, right: 18 };

  return (
    <GestureDetector gesture={gesture}>
      <View
        accessibilityRole="adjustable"
        accessibilityLabel={label}
        hitSlop={10}
        style={[styles.cornerTouch, posStyle]}
      >
        <View
          style={[
            styles.cornerBracket,
            { borderColor: color },
            armBorderStyle,
          ]}
        />
      </View>
    </GestureDetector>
  );
}

function EdgeHandle({
  gesture,
  position,
  label,
}: {
  readonly gesture: ReturnType<typeof Gesture.Pan>;
  readonly position: "top" | "bottom" | "left" | "right";
  readonly label: string;
}) {
  const isHorizontal = position === "top" || position === "bottom";
  const posStyle =
    position === "top"
      ? styles.edgeTop
      : position === "bottom"
        ? styles.edgeBottom
        : position === "left"
          ? styles.edgeLeft
          : styles.edgeRight;

  return (
    <GestureDetector gesture={gesture}>
      <View
        accessibilityRole="adjustable"
        accessibilityLabel={label}
        hitSlop={8}
        style={[
          isHorizontal ? styles.edgeTouchH : styles.edgeTouchV,
          posStyle,
        ]}
      >
        <View style={isHorizontal ? styles.edgePillH : styles.edgePillV} />
      </View>
    </GestureDetector>
  );
}

export type SharedCropValue = SharedValue<number>;

const styles = StyleSheet.create({
  outer: {
    width: "100%",
    alignItems: "center",
    gap: 8,
  },
  viewport: {
    width: "100%",
    minHeight: VIEWPORT_MIN_HEIGHT,
    height: VIEWPORT_MIN_HEIGHT,
    overflow: "hidden",
    borderWidth: 1,
    position: "relative",
  },
  image: {
    width: "100%",
    height: "100%",
  },
  overlayCanvas: {
    position: "absolute",
    overflow: "hidden",
  },
  mask: {
    position: "absolute",
    backgroundColor: "rgba(0, 0, 0, 0.56)",
  },
  cropBox: {
    position: "absolute",
    borderWidth: 1.5,
  },
  moveRegion: {
    position: "absolute",
    top: 18,
    right: 18,
    bottom: 18,
    left: 18,
  },
  gridLineV: {
    position: "absolute",
    top: 0,
    bottom: 0,
    width: 1,
    backgroundColor: "rgba(255, 255, 255, 0.34)",
  },
  gridLineH: {
    position: "absolute",
    left: 0,
    right: 0,
    height: 1,
    backgroundColor: "rgba(255, 255, 255, 0.34)",
  },
  cornerTouch: {
    position: "absolute",
    width: 44,
    height: 44,
    zIndex: 25,
  },
  cornerTL: {
    top: -22,
    left: -22,
  },
  cornerTR: {
    top: -22,
    right: -22,
  },
  cornerBL: {
    bottom: -22,
    left: -22,
  },
  cornerBR: {
    bottom: -22,
    right: -22,
  },
  cornerBracket: {
    position: "absolute",
    width: 22,
    height: 22,
  },
  edgeTouchH: {
    position: "absolute",
    width: 52,
    height: 24,
    left: "50%",
    marginLeft: -26,
    alignItems: "center",
    justifyContent: "center",
    zIndex: 18,
  },
  edgeTouchV: {
    position: "absolute",
    width: 24,
    height: 52,
    top: "50%",
    marginTop: -26,
    alignItems: "center",
    justifyContent: "center",
    zIndex: 18,
  },
  edgeTop: {
    top: -12,
  },
  edgeBottom: {
    bottom: -12,
  },
  edgeLeft: {
    left: -12,
  },
  edgeRight: {
    right: -12,
  },
  edgePillH: {
    width: 28,
    height: 4,
    borderRadius: 2,
    backgroundColor: "#FFFFFF",
  },
  edgePillV: {
    width: 4,
    height: 28,
    borderRadius: 2,
    backgroundColor: "#FFFFFF",
  },
});
