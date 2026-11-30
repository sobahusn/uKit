import { Check, CheckCircle2, Copy, Trash2 } from "lucide-react-native";
import { useEffect } from "react";
import { Text as RNText, StyleSheet, View } from "react-native";
import Animated, {
  cancelAnimation,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSequence,
  withSpring,
  withTiming,
} from "react-native-reanimated";

export type StatusToastPillPlacement = "top-overlay" | "inline";
export type StatusToastPillIcon = "Check" | "CheckCircle2" | "Trash2" | "Copy";

export interface StatusToastPillHostProps {
  readonly revision: number;
  readonly isActive?: boolean | undefined;
  readonly label: string | null;
  readonly placement?: StatusToastPillPlacement | undefined;
  readonly icon?: StatusToastPillIcon | undefined;
  readonly durationMs?: number | undefined;
  readonly topOffset?: number | undefined;
  readonly backgroundColor: string;
  readonly foregroundColor: string;
  readonly borderColor?: string | undefined;
}

const DEFAULT_DURATION_MS = 1100;
const PILL_IN_MS = 110;
const PILL_OUT_MS = 120;
const PILL_SPRING = { damping: 26, stiffness: 380, mass: 0.8 } as const;

function renderPillIcon(icon: StatusToastPillIcon, color: string) {
  switch (icon) {
    case "CheckCircle2":
      return <CheckCircle2 size={14} color={color} strokeWidth={2.3} />;
    case "Trash2":
      return <Trash2 size={13} color={color} strokeWidth={2.2} />;
    case "Copy":
      return <Copy size={13} color={color} strokeWidth={2.2} />;
    case "Check":
      return <Check size={13} color={color} strokeWidth={2.5} />;
  }
}

export function StatusToastPillHost({
  revision,
  isActive = false,
  label,
  placement = "top-overlay",
  icon = "Check",
  durationMs = DEFAULT_DURATION_MS,
  topOffset = 10,
  backgroundColor,
  foregroundColor,
  borderColor,
}: StatusToastPillHostProps) {
  const hiddenY = placement === "inline" ? -6 : -14;
  const opacity = useSharedValue(0);
  const translateY = useSharedValue(hiddenY);

  useEffect(() => {
    cancelAnimation(opacity);
    cancelAnimation(translateY);

    if (isActive && label) {
      opacity.set(withTiming(1, { duration: PILL_IN_MS }));
      translateY.set(withSpring(0, PILL_SPRING));
      return;
    }

    if (revision > 0 && label && label.trim().length > 0) {
      const holdMs = Math.max(400, durationMs);
      opacity.set(
        withSequence(
          withTiming(1, { duration: PILL_IN_MS }),
          withDelay(holdMs, withTiming(0, { duration: PILL_OUT_MS })),
        ),
      );
      translateY.set(
        withSequence(
          withSpring(0, PILL_SPRING),
          withDelay(holdMs, withTiming(hiddenY, { duration: PILL_OUT_MS })),
        ),
      );
    } else {
      opacity.set(0);
      translateY.set(hiddenY);
    }
  }, [revision, isActive, label, durationMs, hiddenY, opacity, translateY]);

  const animatedStyle = useAnimatedStyle(() => ({
    opacity: opacity.get(),
    transform: [{ translateY: translateY.get() }],
  }));

  const pillNode = (
    <Animated.View
      pointerEvents="none"
      accessibilityLiveRegion="polite"
      style={[
        placement === "top-overlay" ? styles.overlayPill : styles.inlinePill,
        {
          backgroundColor,
          ...(borderColor !== undefined
            ? { borderWidth: 1, borderColor }
            : {}),
        },
        animatedStyle,
      ]}
    >
      {renderPillIcon(icon, foregroundColor)}
      <RNText
        numberOfLines={1}
        ellipsizeMode="tail"
        style={[
          placement === "top-overlay" ? styles.overlayText : styles.inlineText,
          { color: foregroundColor },
        ]}
      >
        {label ?? ""}
      </RNText>
    </Animated.View>
  );

  if (placement === "inline") {
    return pillNode;
  }

  return (
    <View
      pointerEvents="none"
      style={[styles.overlayAnchor, { top: Math.max(4, topOffset) }]}
    >
      {pillNode}
    </View>
  );
}

const styles = StyleSheet.create({
  overlayAnchor: {
    position: "absolute",
    left: 16,
    right: 16,
    alignItems: "center",
    zIndex: 120,
    elevation: 14,
  },
  overlayPill: {
    maxWidth: "92%",
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
    shadowColor: "#000000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.22,
    shadowRadius: 10,
    elevation: 8,
  },
  inlinePill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
  },
  overlayText: {
    fontSize: 13,
    fontWeight: "600",
    flexShrink: 1,
  },
  inlineText: {
    fontSize: 12,
    fontWeight: "600",
  },
});
