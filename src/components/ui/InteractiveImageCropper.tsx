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
import type { CropAspectOption, ImageCropRect } from "../../core/EnginesLayer";
import { type AppTheme, layout } from "../../theme/themes";

export interface InteractiveImageCropperHostProps {
  readonly uri: string;
  readonly imageWidth?: number | undefined;
  readonly imageHeight?: number | undefined;
  readonly aspect: CropAspectOption;
  readonly cropRect: ImageCropRect | null;
  readonly theme: AppTheme;
  readonly onCropChange: (rect: ImageCropRect) => void;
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

const MIN_NORM = 0.14;
const MAX_FRAME_HEIGHT = 250;

function computeFittedFrame(
  maxWidth: number,
  maxHeight: number,
  imgW: number,
  imgH: number,
): { readonly width: number; readonly height: number } {
  const safeW = Math.max(120, maxWidth);
  const safeH = Math.max(120, maxHeight);
  const ratio = imgW > 0 && imgH > 0 ? imgW / imgH : 1;
  let width = safeW;
  let height = Math.round(width / ratio);
  if (height > safeH) {
    height = safeH;
    width = Math.max(120, Math.round(height * ratio));
  }
  return { width, height };
}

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
  const maxFrameW = Math.max(220, Math.min(360, windowWidth - 72));
  const initialFrame = computeFittedFrame(
    maxFrameW,
    MAX_FRAME_HEIGHT,
    initialNatW,
    initialNatH,
  );

  const containerMaxW = useSharedValue(maxFrameW);
  const naturalWidth = useSharedValue(initialNatW);
  const naturalHeight = useSharedValue(initialNatH);
  const frameWidth = useSharedValue(initialFrame.width);
  const frameHeight = useSharedValue(initialFrame.height);

  const normX = useSharedValue(0);
  const normY = useSharedValue(0);
  const normW = useSharedValue(1);
  const normH = useSharedValue(1);

  const startX = useSharedValue(0);
  const startY = useSharedValue(0);
  const startW = useSharedValue(1);
  const startH = useSharedValue(1);

  const emitCropPixels = useCallback(
    (nx: number, ny: number, nw: number, nh: number, pxW: number, pxH: number) => {
      const originX = Math.max(0, Math.round(nx * pxW));
      const originY = Math.max(0, Math.round(ny * pxH));
      const width = Math.max(1, Math.min(Math.round(pxW) - originX, Math.round(nw * pxW)));
      const height = Math.max(
        1,
        Math.min(Math.round(pxH) - originY, Math.round(nh * pxH)),
      );
      onCropChange({ originX, originY, width, height });
    },
    [onCropChange],
  );

  useEffect(() => {
    containerMaxW.set(maxFrameW);
    const natW = naturalWidth.get();
    const natH = naturalHeight.get();
    const fitted = computeFittedFrame(maxFrameW, MAX_FRAME_HEIGHT, natW, natH);
    frameWidth.set(fitted.width);
    frameHeight.set(fitted.height);
  }, [containerMaxW, frameHeight, frameWidth, maxFrameW, naturalHeight, naturalWidth]);

  useEffect(() => {
    if (imageWidth && imageWidth > 0 && imageHeight && imageHeight > 0) {
      naturalWidth.set(imageWidth);
      naturalHeight.set(imageHeight);
      const fitted = computeFittedFrame(
        containerMaxW.get(),
        MAX_FRAME_HEIGHT,
        imageWidth,
        imageHeight,
      );
      frameWidth.set(fitted.width);
      frameHeight.set(fitted.height);
    }
  }, [
    containerMaxW,
    frameHeight,
    frameWidth,
    imageHeight,
    imageWidth,
    naturalHeight,
    naturalWidth,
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
          const fw = Math.max(120, frameWidth.get());
          const fh = Math.max(120, frameHeight.get());
          const dx = event.translationX / fw;
          const dy = event.translationY / fh;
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

          // Aspect-ratio locked resize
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
        .onEnd(() => {
          scheduleOnRN(
            emitCropPixels,
            normX.get(),
            normY.get(),
            normW.get(),
            normH.get(),
            naturalWidth.get(),
            naturalHeight.get(),
          );
        }),
    [
      aspect,
      emitCropPixels,
      frameHeight,
      frameWidth,
      naturalHeight,
      naturalWidth,
      normH,
      normW,
      normX,
      normY,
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

  const frameStyle = useAnimatedStyle(() => ({
    width: frameWidth.get(),
    height: frameHeight.get(),
  }));

  const cropBoxStyle = useAnimatedStyle(() => {
    const fw = frameWidth.get();
    const fh = frameHeight.get();
    return {
      left: normX.get() * fw,
      top: normY.get() * fh,
      width: normW.get() * fw,
      height: normH.get() * fh,
    };
  });

  const topMaskStyle = useAnimatedStyle(() => ({
    top: 0,
    left: 0,
    right: 0,
    height: Math.max(0, normY.get() * frameHeight.get()),
  }));

  const bottomMaskStyle = useAnimatedStyle(() => {
    const fh = frameHeight.get();
    const bottomY = (normY.get() + normH.get()) * fh;
    return {
      top: Math.max(0, bottomY),
      left: 0,
      right: 0,
      height: Math.max(0, fh - bottomY),
    };
  });

  const leftMaskStyle = useAnimatedStyle(() => {
    const fw = frameWidth.get();
    const fh = frameHeight.get();
    return {
      top: Math.max(0, normY.get() * fh),
      left: 0,
      width: Math.max(0, normX.get() * fw),
      height: Math.max(0, normH.get() * fh),
    };
  });

  const rightMaskStyle = useAnimatedStyle(() => {
    const fw = frameWidth.get();
    const fh = frameHeight.get();
    const rightX = (normX.get() + normW.get()) * fw;
    return {
      top: Math.max(0, normY.get() * fh),
      left: Math.max(0, rightX),
      width: Math.max(0, fw - rightX),
      height: Math.max(0, normH.get() * fh),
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
    return "Drag corners or edges to crop";
  }, [aspect, cropRect, imageHeight, imageWidth]);

  return (
    <View
      style={styles.outer}
      onLayout={(event) => {
        const availW = Math.max(200, Math.round(event.nativeEvent.layout.width));
        containerMaxW.set(availW);
        const fitted = computeFittedFrame(
          availW,
          MAX_FRAME_HEIGHT,
          naturalWidth.get(),
          naturalHeight.get(),
        );
        frameWidth.set(fitted.width);
        frameHeight.set(fitted.height);
      }}
    >
      <Animated.View
        style={[
          styles.frame,
          {
            backgroundColor: theme.colors.bg.elevated,
            borderRadius: layout.radiusMd,
            borderColor: theme.colors.border.subtle,
          },
          frameStyle,
        ]}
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
              const fitted = computeFittedFrame(
                containerMaxW.get(),
                MAX_FRAME_HEIGHT,
                src.width,
                src.height,
              );
              frameWidth.set(fitted.width);
              frameHeight.set(fitted.height);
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

          {/* 4 Corner Handles */}
          <CornerHandle
            gesture={tlGesture}
            corner="top-left"
            color={theme.colors.accent.primary}
            label="Top left crop corner"
          />
          <CornerHandle
            gesture={trGesture}
            corner="top-right"
            color={theme.colors.accent.primary}
            label="Top right crop corner"
          />
          <CornerHandle
            gesture={blGesture}
            corner="bottom-left"
            color={theme.colors.accent.primary}
            label="Bottom left crop corner"
          />
          <CornerHandle
            gesture={brGesture}
            corner="bottom-right"
            color={theme.colors.accent.primary}
            label="Bottom right crop corner"
          />
        </Animated.View>
      </Animated.View>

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

function CornerHandle({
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

  return (
    <GestureDetector gesture={gesture}>
      <View
        accessibilityRole="adjustable"
        accessibilityLabel={label}
        hitSlop={10}
        style={[styles.cornerTouch, posStyle]}
      >
        <View style={[styles.cornerDot, { backgroundColor: color }]} />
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
  frame: {
    overflow: "hidden",
    borderWidth: 1,
    position: "relative",
  },
  image: {
    width: "100%",
    height: "100%",
  },
  mask: {
    position: "absolute",
    backgroundColor: "rgba(0, 0, 0, 0.56)",
  },
  cropBox: {
    position: "absolute",
    borderWidth: 2,
  },
  moveRegion: {
    position: "absolute",
    top: 12,
    right: 12,
    bottom: 12,
    left: 12,
  },
  gridLineV: {
    position: "absolute",
    top: 0,
    bottom: 0,
    width: 1,
    backgroundColor: "rgba(255, 255, 255, 0.28)",
  },
  gridLineH: {
    position: "absolute",
    left: 0,
    right: 0,
    height: 1,
    backgroundColor: "rgba(255, 255, 255, 0.28)",
  },
  cornerTouch: {
    position: "absolute",
    width: 24,
    height: 24,
    alignItems: "center",
    justifyContent: "center",
    zIndex: 20,
  },
  cornerTL: {
    top: -12,
    left: -12,
  },
  cornerTR: {
    top: -12,
    right: -12,
  },
  cornerBL: {
    bottom: -12,
    left: -12,
  },
  cornerBR: {
    bottom: -12,
    right: -12,
  },
  cornerDot: {
    width: 14,
    height: 14,
    borderRadius: 7,
    borderWidth: 2,
    borderColor: "#FFFFFF",
  },
  edgeTouchH: {
    position: "absolute",
    width: 44,
    height: 20,
    left: "50%",
    marginLeft: -22,
    alignItems: "center",
    justifyContent: "center",
    zIndex: 15,
  },
  edgeTouchV: {
    position: "absolute",
    width: 20,
    height: 44,
    top: "50%",
    marginTop: -22,
    alignItems: "center",
    justifyContent: "center",
    zIndex: 15,
  },
  edgeTop: {
    top: -10,
  },
  edgeBottom: {
    bottom: -10,
  },
  edgeLeft: {
    left: -10,
  },
  edgeRight: {
    right: -10,
  },
  edgePillH: {
    width: 24,
    height: 4,
    borderRadius: 2,
    backgroundColor: "#FFFFFF",
  },
  edgePillV: {
    width: 4,
    height: 24,
    borderRadius: 2,
    backgroundColor: "#FFFFFF",
  },
});
