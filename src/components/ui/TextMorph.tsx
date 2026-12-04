import React, { useMemo } from "react";
import { StyleSheet, type TextStyle } from "react-native";
import Animated, {
  FadeInDown,
  FadeOutUp,
  LinearTransition,
} from "react-native-reanimated";

export interface TextMorphProps {
  readonly text: string;
  readonly style?: TextStyle | undefined;
}

const ENTERING_CHAR = FadeInDown.springify().damping(18).stiffness(240);
const EXITING_CHAR = FadeOutUp.duration(160);
const LAYOUT_TRANSITION = LinearTransition.springify()
  .damping(20)
  .stiffness(260);

interface MorphCharToken {
  readonly key: string;
  readonly char: string;
}

function tokenizeForMorph(text: string): readonly MorphCharToken[] {
  const counts: Record<string, number> = Object.create(null);
  const tokens: MorphCharToken[] = [];
  for (let i = 0; i < text.length; i += 1) {
    const raw = text[i] ?? "";
    const occ = (counts[raw] ?? 0) + 1;
    counts[raw] = occ;
    tokens.push({
      key: `${raw}#${occ}`,
      char: raw === " " ? "\u00A0" : raw,
    });
  }
  return tokens;
}

/**
 * beUI-style character-level Reanimated v4 text morph component.
 * Shared characters retain occurrence-based keys so they glide into new
 * positions while entering/exiting characters morph without layout jumps.
 */
export const TextMorph = React.memo(function TextMorph({
  text,
  style,
}: TextMorphProps) {
  const tokens = useMemo(() => tokenizeForMorph(text), [text]);

  return (
    <Animated.View
      layout={LAYOUT_TRANSITION}
      style={styles.row}
      accessibilityLabel={text}
    >
      {tokens.map((token) => (
        <Animated.View
          key={token.key}
          entering={ENTERING_CHAR}
          exiting={EXITING_CHAR}
          layout={LAYOUT_TRANSITION}
        >
          <Animated.Text style={style}>{token.char}</Animated.Text>
        </Animated.View>
      ))}
    </Animated.View>
  );
});

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "center",
  },
});
