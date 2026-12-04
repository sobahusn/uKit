import React from "react";
import { StyleSheet, type TextStyle, View } from "react-native";
import Animated, {
  Easing,
  FadeInDown,
  FadeOutUp,
} from "react-native-reanimated";

export interface TextMorphProps {
  readonly text: string;
  readonly style?: TextStyle | undefined;
}

const ENTERING_PHRASE = FadeInDown.duration(240).easing(
  Easing.out(Easing.cubic),
);
const EXITING_PHRASE = FadeOutUp.duration(180).easing(
  Easing.in(Easing.cubic),
);

/**
 * Smooth whole-phrase Reanimated v4 text transition component.
 * Renders a single centered single-line phrase so text never splits,
 * overlaps, or wraps awkwardly across screen widths.
 */
export const TextMorph = React.memo(function TextMorph({
  text,
  style,
}: TextMorphProps) {
  return (
    <View style={styles.container} accessibilityLabel={text}>
      <Animated.Text
        key={text}
        entering={ENTERING_PHRASE}
        exiting={EXITING_PHRASE}
        numberOfLines={1}
        adjustsFontSizeToFit
        style={[styles.text, style]}
      >
        {text}
      </Animated.Text>
    </View>
  );
});

const styles = StyleSheet.create({
  container: {
    minHeight: 32,
    width: "100%",
    alignItems: "center",
    justifyContent: "center",
  },
  text: {
    textAlign: "center",
  },
});
