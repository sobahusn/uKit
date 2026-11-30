import { Native } from "@effect/ui-native";
import type * as View from "@effect/ui/View";
import { type AppTheme, layout, THEMES } from "../../theme/themes";
import { ukitIcon } from "./Icon";

export interface M3ErrorBannerOptions<Msg> {
  readonly message: string | null;
  readonly onDismiss: View.Handler<Msg, Native.PressPayload>;
  readonly theme?: AppTheme | undefined;
  readonly marginHorizontal?: number | undefined;
  readonly marginTop?: number | undefined;
  readonly marginBottom?: number | undefined;
}

/**
 * Renders a uniform Material 3 dismissible inline error banner when `message` is non-null.
 */
export function m3ErrorBanner<Msg>(
  h: Native.H<Msg>,
  options: M3ErrorBannerOptions<Msg>,
) {
  if (options.message === null) {
    return null;
  }
  const theme = options.theme ?? THEMES.charcoal;

  return h.view
    .style({
      ...(options.marginHorizontal !== undefined
        ? { marginHorizontal: options.marginHorizontal }
        : {}),
      ...(options.marginTop !== undefined
        ? { marginTop: options.marginTop }
        : {}),
      ...(options.marginBottom !== undefined
        ? { marginBottom: options.marginBottom }
        : {}),
      paddingHorizontal: 14,
      paddingVertical: 10,
      borderRadius: layout.radiusMd,
      backgroundColor: theme.colors.status.dangerSoft,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      gap: 8,
    })
    .children(
      h.text
        .style({
          flex: 1,
          fontSize: 13,
          color: theme.colors.status.danger,
        })
        .children(options.message),
      h.view
        .style({
          width: 30,
          height: 30,
          alignItems: "center",
          justifyContent: "center",
        })
        .prop("role", "button")
        .prop("accessibilityLabel", "Dismiss error")
        .on("press", options.onDismiss)
        .children(
          ukitIcon(h, {
            name: "X",
            size: 16,
            color: theme.colors.status.danger,
          }),
        ),
    );
}
