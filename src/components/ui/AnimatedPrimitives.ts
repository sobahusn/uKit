import { Native } from "@effect/ui-native";
import type * as View from "effect/ui/View";
import type { CropAspectOption, ImageCropRect } from "../../core/EnginesLayer";
import { type AppTheme, THEMES } from "../../theme/themes";

const animatedSwitchElement = Native.defineView(
  () =>
    new Native.Element<
      never,
      never,
      { toggle: { readonly checked: boolean } },
      "ukit-animated-switch"
    >("ukit-animated-switch"),
  { viewName: "RCTView" },
);

export function m3AnimatedThemeCard<Msg, R = never>(
  h: Native.H<Msg>,
  options: {
    readonly key: string;
    readonly selected: boolean;
    readonly borderColor: string;
    readonly backgroundColor: string;
    readonly accessibilityLabel: string;
    readonly onPress: View.Handler<Msg, Native.PressPayload>;
    readonly style?: Native.ViewStyle | undefined;
  },
  ...children: readonly Native.NoTextInput<Msg, R>[]
) {
  return h.view
    .key(options.key)
    .prop("role", "button")
    .prop("accessibilityHint", "ukit-animated-theme-card")
    .prop("accessibilityLabel", options.accessibilityLabel)
    .prop("accessibilityState", { selected: options.selected })
    .style({
      borderColor: options.borderColor,
      backgroundColor: options.backgroundColor,
      ...options.style,
    })
    .on("press", options.onPress)
    .children(...children);
}

export function m3AnimatedSwitch<Msg>(
  _h: Native.H<Msg>,
  options: {
    readonly checked: boolean;
    readonly onToggle: View.Handler<
      Msg,
      { readonly checked: boolean }
    >;
    readonly theme?: AppTheme | undefined;
    readonly accessibilityLabel?: string | undefined;
  },
) {
  const theme = options.theme ?? THEMES.charcoal;
  return (
    animatedSwitchElement as Native.Element<
      Msg,
      never,
      { toggle: { readonly checked: boolean } },
      "ukit-animated-switch"
    >
  )
    .prop("checked", options.checked)
    .prop("activeColor", theme.colors.accent.primary)
    .prop("inactiveColor", theme.colors.bg.elevated)
    .prop("borderColor", theme.colors.border.subtle)
    .prop("thumbColor", theme.colors.ink.primary)
    .prop("thumbActiveColor", theme.colors.accent.ink)
    .prop(
      "accessibilityLabel",
      options.accessibilityLabel ?? "Toggle setting",
    )
    .on("toggle", options.onToggle);
}

const bottomDrawerElement = Native.defineView(
  () =>
    new Native.ViewElement<
      never,
      never,
      {
        dismiss: Record<string, never>;
        toggleFullscreen: { readonly fullscreen: boolean };
      },
      "ukit-bottom-drawer"
    >("ukit-bottom-drawer"),
  { viewName: "RCTView" },
);

export function m3BottomDrawer<
  Msg,
  const C extends readonly Native.NoTextInput<Msg, unknown>[],
>(
  _h: Native.H<Msg>,
  options: {
    readonly visible?: boolean | undefined;
    readonly fullscreen?: boolean | undefined;
    readonly onDismiss: View.Handler<Msg, Record<string, never>>;
    readonly onToggleFullscreen?: View.Handler<
      Msg,
      { readonly fullscreen: boolean }
    >;
    readonly theme?: AppTheme | undefined;
  },
  ...children: C
) {
  const theme = options.theme ?? THEMES.charcoal;
  const builder = (
    bottomDrawerElement as Native.ViewElement<
      Msg,
      never,
      {
        dismiss: Record<string, never>;
        toggleFullscreen: { readonly fullscreen: boolean };
      },
      "ukit-bottom-drawer"
    >
  )
    .prop("visible", options.visible ?? true)
    .prop("fullscreen", options.fullscreen ?? false)
    .prop("backgroundColor", theme.colors.bg.canvas)
    .prop("handleColor", theme.colors.ink.muted)
    .prop("iconColor", theme.colors.ink.primary)
    .prop("buttonBgColor", theme.colors.bg.surface)
    .prop("borderColor", theme.colors.border.subtle)
    .on("dismiss", options.onDismiss);

  return (
    options.onToggleFullscreen !== undefined
      ? builder.on("toggleFullscreen", options.onToggleFullscreen)
      : builder
  ).children(...children);
}

const imageCropperElement = Native.defineView(
  () =>
    new Native.Element<
      never,
      never,
      {
        cropChange: {
          readonly rect: ImageCropRect;
          readonly sourceWidth?: number | undefined;
          readonly sourceHeight?: number | undefined;
        };
      },
      "ukit-image-cropper"
    >("ukit-image-cropper"),
  { viewName: "RCTView" },
);

export function m3ImageCropper<Msg>(
  _h: Native.H<Msg>,
  options: {
    readonly uri: string;
    readonly imageWidth?: number | undefined;
    readonly imageHeight?: number | undefined;
    readonly aspect: CropAspectOption;
    readonly cropRect: ImageCropRect | null;
    readonly onCropChange: View.Handler<
      Msg,
      {
        readonly rect: ImageCropRect;
        readonly sourceWidth?: number | undefined;
        readonly sourceHeight?: number | undefined;
      }
    >;
    readonly theme?: AppTheme | undefined;
  },
) {
  const theme = options.theme ?? THEMES.charcoal;
  return (
    imageCropperElement as Native.Element<
      Msg,
      never,
      {
        cropChange: {
          readonly rect: ImageCropRect;
          readonly sourceWidth?: number | undefined;
          readonly sourceHeight?: number | undefined;
        };
      },
      "ukit-image-cropper"
    >
  )
    .prop("uri", options.uri)
    .prop("imageWidth", options.imageWidth)
    .prop("imageHeight", options.imageHeight)
    .prop("aspect", options.aspect)
    .prop("cropRect", options.cropRect)
    .prop("themeId", theme.id)
    .on("cropChange", options.onCropChange);
}

const previewViewerElement = Native.defineView(
  () =>
    new Native.Element<
      never,
      never,
      {
        close: Record<string, never>;
        prev: Record<string, never>;
        next: Record<string, never>;
        toggleSelect: Record<string, never>;
      },
      "ukit-preview-viewer"
    >("ukit-preview-viewer"),
  { viewName: "RCTView" },
);

export function m3PreviewViewer<Msg>(
  _h: Native.H<Msg>,
  options: {
    readonly uri: string | null;
    readonly title: string;
    readonly subtitle?: string | undefined;
    readonly emptyMessage?: string | undefined;
    readonly canPrev: boolean;
    readonly canNext: boolean;
    readonly selectLabel?: string | undefined;
    readonly isSelected?: boolean | undefined;
    readonly theme?: AppTheme | undefined;
    readonly onClose: View.Handler<Msg, Record<string, never>>;
    readonly onPrev?: View.Handler<Msg, Record<string, never>> | undefined;
    readonly onNext?: View.Handler<Msg, Record<string, never>> | undefined;
    readonly onToggleSelect?:
      | View.Handler<Msg, Record<string, never>>
      | undefined;
  },
) {
  const theme = options.theme ?? THEMES.charcoal;
  let builder = (
    previewViewerElement as Native.Element<
      Msg,
      never,
      {
        close: Record<string, never>;
        prev: Record<string, never>;
        next: Record<string, never>;
        toggleSelect: Record<string, never>;
      },
      "ukit-preview-viewer"
    >
  )
    .prop("uri", options.uri)
    .prop("title", options.title)
    .prop("subtitle", options.subtitle)
    .prop("emptyMessage", options.emptyMessage)
    .prop("canPrev", options.canPrev)
    .prop("canNext", options.canNext)
    .prop("selectLabel", options.selectLabel)
    .prop("isSelected", options.isSelected ?? false)
    .prop("themeId", theme.id)
    .on("close", options.onClose);

  if (options.onPrev !== undefined) {
    builder = builder.on("prev", options.onPrev);
  }
  if (options.onNext !== undefined) {
    builder = builder.on("next", options.onNext);
  }
  if (options.onToggleSelect !== undefined) {
    builder = builder.on("toggleSelect", options.onToggleSelect);
  }
  return builder;
}

const collapsibleElement = Native.defineView(
  () =>
    new Native.ViewElement<
      never,
      never,
      Record<string, never>,
      "ukit-collapsible"
    >("ukit-collapsible"),
  { viewName: "RCTView" },
);

export function m3Collapsible<Msg, R = never>(
  _h: Native.H<Msg>,
  options: {
    readonly expanded: boolean;
    readonly fallbackHeight?: number | undefined;
  },
  ...children: readonly Native.NoTextInput<Msg, R>[]
) {
  return (
    collapsibleElement as Native.ViewElement<
      Msg,
      R,
      Record<string, never>,
      "ukit-collapsible"
    >
  )
    .prop("expanded", options.expanded)
    .prop("fallbackHeight", options.fallbackHeight ?? 56)
    .children(...children);
}

const backgroundConversionPillElement = Native.defineView(
  () =>
    new Native.Element<
      never,
      never,
      {
        press: Record<string, never>;
        dismiss: Record<string, never>;
      },
      "ukit-background-conversion-pill"
    >("ukit-background-conversion-pill"),
  { viewName: "RCTView" },
);

const confirmDeleteDialogElement = Native.defineView(
  () =>
    new Native.Element<
      never,
      never,
      {
        confirm: Record<string, never>;
        cancel: Record<string, never>;
      },
      "ukit-confirm-delete-dialog"
    >("ukit-confirm-delete-dialog"),
  { viewName: "RCTView" },
);

const guestAvatarElement = Native.defineView(
  () =>
    new Native.Element<never, never, Record<string, never>, "ukit-guest-avatar">(
      "ukit-guest-avatar",
    ),
  { viewName: "RCTView" },
);

export function m3BackgroundConversionPill<Msg>(
  _h: Native.H<Msg>,
  options: {
    readonly visible: boolean;
    readonly status: "processing" | "completed" | "error";
    readonly progress: number;
    readonly title: string;
    readonly subtitle: string;
    readonly theme: AppTheme;
    readonly onPress: View.Handler<Msg, Record<string, never>>;
    readonly onDismiss?: View.Handler<Msg, Record<string, never>>;
  },
) {
  const base = (
    backgroundConversionPillElement as Native.Element<
      Msg,
      never,
      {
        press: Record<string, never>;
        dismiss: Record<string, never>;
      },
      "ukit-background-conversion-pill"
    >
  )
    .prop("visible", options.visible)
    .prop("status", options.status)
    .prop("progress", options.progress)
    .prop("title", options.title)
    .prop("subtitle", options.subtitle)
    .prop("theme", options.theme)
    .on("press", options.onPress);

  return options.onDismiss !== undefined
    ? base.on("dismiss", options.onDismiss)
    : base;
}

export function m3ConfirmDeleteDialog<Msg>(
  _h: Native.H<Msg>,
  options: {
    readonly visible: boolean;
    readonly title: string;
    readonly message: string;
    readonly confirmLabel?: string | undefined;
    readonly cancelLabel?: string | undefined;
    readonly theme?: AppTheme | undefined;
    readonly onConfirm: View.Handler<Msg, Record<string, never>>;
    readonly onCancel: View.Handler<Msg, Record<string, never>>;
  },
) {
  const theme = options.theme ?? THEMES.charcoal;
  return (
    confirmDeleteDialogElement as Native.Element<
      Msg,
      never,
      {
        confirm: Record<string, never>;
        cancel: Record<string, never>;
      },
      "ukit-confirm-delete-dialog"
    >
  )
    .prop("visible", options.visible)
    .prop("title", options.title)
    .prop("message", options.message)
    .prop("confirmLabel", options.confirmLabel ?? "Yes")
    .prop("cancelLabel", options.cancelLabel ?? "Cancel")
    .prop("surfaceHighColor", theme.colors.bg.elevated)
    .prop("outlineColor", theme.colors.border.subtle)
    .prop("tonalColor", theme.colors.bg.tonal)
    .prop("inkPrimaryColor", theme.colors.ink.primary)
    .prop("inkSecondaryColor", theme.colors.ink.secondary)
    .prop("dangerColor", theme.colors.status.danger)
    .prop("dangerSoftColor", theme.colors.status.dangerSoft)
    .on("confirm", options.onConfirm)
    .on("cancel", options.onCancel);
}

export function ukitGuestAvatar<Msg>(
  _h: Native.H<Msg>,
  options?: {
    readonly size?: number | undefined;
    readonly theme?: AppTheme | undefined;
  },
) {
  const theme = options?.theme ?? THEMES.charcoal;
  return (
    guestAvatarElement as Native.Element<
      Msg,
      never,
      Record<string, never>,
      "ukit-guest-avatar"
    >
  )
    .prop("size", options?.size ?? 36)
    .prop("themeId", theme.id);
}
