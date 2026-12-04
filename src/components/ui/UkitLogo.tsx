import React from "react";
import Svg, { Path, Rect } from "react-native-svg";
import { type AppTheme, THEMES } from "../../theme/themes";

export interface UkitLogoProps {
  readonly size?: number | undefined;
  readonly theme?: AppTheme | undefined;
  readonly showBadge?: boolean | undefined;
}

/**
 * Minimalist rounded-geometric "U" brand monogram inside an M3 squircle badge.
 * Adapts dynamically to the active Material Design 3 theme.
 */
export const UkitLogo = React.memo(function UkitLogo({
  size = 48,
  theme = THEMES.charcoal,
  showBadge = true,
}: UkitLogoProps) {
  return (
    <Svg
      width={size}
      height={size}
      viewBox="0 0 100 100"
      accessibilityLabel="uKit logo"
    >
      {showBadge ? (
        <Rect
          x={4}
          y={4}
          width={92}
          height={92}
          rx={26}
          fill={theme.colors.bg.elevated}
          stroke={theme.colors.accent.primary}
          strokeOpacity={0.35}
          strokeWidth={2.5}
        />
      ) : null}
      <Path
        d="M 31 28 V 52 C 31 64.5 39.5 73 50 73 C 60.5 73 69 64.5 69 52 V 28"
        fill="none"
        stroke={theme.colors.accent.primary}
        strokeWidth={12.5}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
});
