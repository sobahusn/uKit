import type { Native } from "@effect/ui-native";
import type * as View from "@effect/ui/View";
import {
  type AppTheme,
  layout,
  makeTypography,
  THEMES,
} from "../../theme/themes";
import { m3Chip } from "./ActionPill";
import { type UkitIconName, ukitIcon } from "./Icon";

export function m3SettingsDivider<Msg>(
  h: Native.H<Msg>,
  theme: AppTheme = THEMES.charcoal,
) {
  return h.view.style({
    height: 1,
    marginLeft: 52,
    backgroundColor: theme.colors.border.subtle,
  });
}

export function m3SettingsGroup<Msg, R = never>(
  h: Native.H<Msg>,
  options: {
    readonly title: string;
    readonly theme?: AppTheme | undefined;
  },
  ...children: readonly Native.NoTextInput<Msg, R>[]
) {
  const theme = options.theme ?? THEMES.charcoal;
  const nonNullChildren = children.filter(
    (item): item is NonNullable<Native.NoTextInput<Msg, R>> =>
      item !== null && item !== undefined && item !== false,
  );

  return h.view
    .style({ gap: 6 })
    .children(
      h.text
        .style({
          fontSize: 11,
          fontWeight: "700",
          letterSpacing: 0.7,
          color: theme.colors.ink.muted,
          paddingHorizontal: 4,
        })
        .children(options.title.toUpperCase()),
      h.view
        .style({
          borderRadius: 16,
          backgroundColor: theme.colors.bg.surface,
          borderWidth: layout.borderWidth,
          borderColor: theme.colors.border.subtle,
          overflow: "hidden",
        })
        .children(...nonNullChildren),
    );
}

export interface M3SettingsRowOptions<Msg, R = never> {
  readonly icon: UkitIconName;
  readonly title: string;
  readonly subtitle?: string | undefined;
  readonly valueLabel?: string | undefined;
  readonly showChevron?: boolean | undefined;
  readonly chevronDown?: boolean | undefined;
  readonly destructive?: boolean | undefined;
  readonly disabled?: boolean | undefined;
  readonly accessibilityLabel?: string | undefined;
  readonly onPress?: View.Handler<Msg, Native.PressPayload> | undefined;
  readonly rightContent?: Native.NoTextInput<Msg, R> | undefined;
  readonly theme?: AppTheme | undefined;
}

export function m3SettingsRow<Msg, R = never>(
  h: Native.H<Msg>,
  options: M3SettingsRowOptions<Msg, R>,
) {
  const theme = options.theme ?? THEMES.charcoal;
  const typo = makeTypography(theme);
  const destructive = options.destructive ?? false;
  const disabled = options.disabled ?? false;

  const iconBg = destructive
    ? theme.colors.status.dangerSoft
    : theme.colors.bg.tonal;
  const iconColor = destructive
    ? theme.colors.status.danger
    : theme.colors.accent.primary;
  const titleColor = destructive
    ? theme.colors.status.danger
    : theme.colors.ink.primary;

  const trailingNodes: Native.NoTextInput<Msg, R>[] = [];

  if (options.rightContent !== undefined) {
    trailingNodes.push(options.rightContent);
  }
  if (options.valueLabel !== undefined) {
    trailingNodes.push(
      h.text
        .style({
          ...typo.monoMeta,
          fontSize: 12.5,
          color: theme.colors.ink.secondary,
          maxWidth: 132,
        })
        .prop("numberOfLines", 1)
        .prop("ellipsizeMode", "middle")
        .children(options.valueLabel),
    );
  }
  if (options.showChevron) {
    trailingNodes.push(
      ukitIcon(h, {
        name: options.chevronDown ? "ChevronDown" : "ChevronRight",
        size: 16,
        color: theme.colors.ink.muted,
        strokeWidth: 2,
      }),
    );
  }

  let row = h.view
    .style({
      minHeight: 52,
      paddingHorizontal: 14,
      paddingVertical: 8,
      flexDirection: "row",
      alignItems: "center",
      gap: 12,
      opacity: disabled ? 0.5 : 1,
    });

  if (options.onPress !== undefined && !disabled) {
    row = row
      .prop("role", "button")
      .prop(
        "accessibilityLabel",
        options.accessibilityLabel ?? options.title,
      )
      .on("press", options.onPress);
  }

  return row.children(
    // Left 32x32 tonal square with 20px icon
    h.view
      .style({
        width: 32,
        height: 32,
        borderRadius: 8,
        backgroundColor: iconBg,
        alignItems: "center",
        justifyContent: "center",
      })
      .children(
        ukitIcon(h, {
          name: options.icon,
          size: 20,
          color: iconColor,
          strokeWidth: 1.9,
        }),
      ),

    // Center single-line title + optional compact subtitle
    h.view
      .style({ flex: 1, gap: 1 })
      .children(
        h.text
          .style({
            fontSize: 14,
            fontWeight: "500",
            color: titleColor,
          })
          .prop("numberOfLines", 1)
          .prop("ellipsizeMode", "tail")
          .children(options.title),
        options.subtitle !== undefined
          ? h.text
              .style({
                fontSize: 12,
                fontWeight: "400",
                color: theme.colors.ink.secondary,
              })
              .prop("numberOfLines", 1)
              .prop("ellipsizeMode", "middle")
              .children(options.subtitle)
          : null,
      ),

    // Right inline control / value / chevron
    trailingNodes.length > 0
      ? h.view
          .style({
            flexDirection: "row",
            alignItems: "center",
            gap: 6,
          })
          .children(...trailingNodes)
      : null,
  );
}

export function m3SettingsInlineOptions<Msg>(
  h: Native.H<Msg>,
  options: {
    readonly items: readonly {
      readonly label: string;
      readonly active: boolean;
      readonly onPress: View.Handler<Msg, Native.PressPayload>;
    }[];
    readonly theme?: AppTheme | undefined;
  },
) {
  const theme = options.theme ?? THEMES.charcoal;
  return h.view
    .style({
      paddingLeft: 56,
      paddingRight: 14,
      paddingTop: 2,
      paddingBottom: 12,
      flexDirection: "row",
      flexWrap: "wrap",
      gap: 8,
    })
    .children(
      ...options.items.map((opt) =>
        m3Chip(h, {
          label: opt.label,
          active: opt.active,
          compact: true,
          theme,
          onPress: opt.onPress,
        }),
      ),
    );
}
