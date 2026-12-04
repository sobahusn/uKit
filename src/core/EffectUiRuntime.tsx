import { type Component, Renderer, type View as EffectView } from "effect/ui";
import { Native } from "@effect/ui-native";
import { Effect, Exit, Fiber, Layer, ManagedRuntime, Scope } from "effect";
import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  Camera,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Copy,
  Crop,
  Download,
  FileArchive,
  FileCode2,
  Eye,
  EyeOff,
  FileImage,
  FilePlus2,
  FileText,
  FolderOpen,
  FolderPlus,
  FolderUp,
  GripVertical,
  HardDrive,
  Heart,
  History,
  ImagePlus,
  Images,
  Info,
  Laptop,
  LayoutGrid,
  List,
  ArrowUpDown,
  Lock,
  LogOut,
  type LucideProps,
  PenTool,
  Maximize2,
  Minimize2,
  Palette,
  Plus,
  QrCode,
  RefreshCw,
  RotateCw,
  ScanLine,
  Scissors,
  Send,
  Settings,
  Share2,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  Smartphone,
  Stamp,
  Star,
  Tag,
  Trash2,
  User,
  Wand2,
  Wifi,
  WifiOff,
  X,
  ZoomIn,
} from "lucide-react-native";
import React, {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import {
  type AccessibilityRole,
  type AccessibilityState,
  type ImageStyle,
  type KeyboardTypeOptions,
  Image as RNImage,
  Modal as RNModal,
  Pressable,
  ScrollView,
  type SwitchProps,
  Switch as RNSwitch,
  Text as RNText,
  type TextInputProps,
  TextInput as RNTextInput,
  type TextStyle,
  View as RNView,
  type ViewStyle,
} from "react-native";
import { FlatList as GestureFlatList } from "react-native-gesture-handler";
import Animated, {
  interpolate,
  interpolateColor,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import { SafeAreaView } from "react-native-safe-area-context";
import {
  type AnimatedButtonIcon,
  AnimatedDownloadButtonHost,
  type DownloadButtonStatus,
  ShimmerProgressBarHost,
} from "../components/ui/AnimatedDownloadButton";
import {
  BackgroundConversionPillHost,
} from "../components/ui/BackgroundConversionPill";
import { BottomDrawerHost } from "../components/ui/BottomDrawer";
import { CollapsibleSectionHost } from "../components/ui/CollapsibleSection";
import { SelectedFilesSectionHost } from "../components/ui/DraggableFileQueue";
import type { UkitIconName } from "../components/ui/Icon";
import { ConfirmDeleteDialogHost } from "../components/ui/ConfirmDeleteDialog";
import { GuestAvatarHost } from "../features/profile/GuestAvatarView";
import { InteractiveImageCropperHost } from "../components/ui/InteractiveImageCropper";
import { PreviewViewerModalHost } from "../components/ui/PreviewViewerModal";
import type { SortableFileItem } from "../components/ui/SortableList";
import { FeatureCarouselHost } from "../features/home/components/FeatureCarousel";
import type { PdfAnnotation } from "../core/pdf/annotatePdf";
import type { RedactionBox } from "../core/pdf/ghostRedact";
import { GhostRedactCanvasHost } from "../features/workspace/components/GhostRedactCanvasHost";
import {
  PdfEditorHost,
  type PdfEditorShapeKind,
  type PdfEditorTool,
} from "../features/workspace/components/PdfEditorHost";
import {
  PdfPageGridHost,
  type PdfPageGridMode,
} from "../features/workspace/components/PdfPageGrid";
import type { OrganizePageItem } from "../features/workspace/Workspace.schema";
import type { CropAspectOption, ImageCropRect } from "./EnginesLayer";
import {
  ClearCacheCommand,
  DeleteHistoryEntriesCommand,
  DeleteHistoryEntryCommand,
  LoadHistoryCommand,
  SaveHistoryEntryCommand,
  ShareHistoryEntriesCommand,
  ShareHistoryEntryCommand,
} from "../features/history/History.commands";
import {
  LoadHomeDefaultsCommand,
  PickDropzoneDocumentsCommand,
  PickDropzoneGalleryCommand,
  PickForToolCommand,
} from "../features/home/Home.commands";
import {
  ClearSavedOutputsCommand,
  ClearTempCacheCommand,
  LoadSettingsCommand,
  PickSaveDirectoryCommand,
  PurgeAllDataCommand,
  ResetSaveDirectoryCommand,
  SaveSettingsCommand,
  SetThemeCommand,
  SignInGithubCommand,
  SignInGoogleCommand,
  SignOutCommand,
} from "../features/settings/Settings.commands";
import {
  ApplyPresetToAllPagesCommand,
  CaptureCameraScanCommand,
  EnhanceScanPageCommand,
  ExportScannedPdfCommand,
  ImportScanPhotosCommand,
  LoadUCamDefaultsCommand,
  OpenScansInWorkspaceCommand,
  PickUCamSaveDirectoryCommand,
  ResetUCamSaveDirectoryCommand,
  ShareExportedPdfCommand,
} from "../features/ucam/UCam.commands";
import {
  InspectExifCommand,
  InspectPdfPagesCommand,
  InspectZipCommand,
  VerifyProofSealCommand,
  PickDocumentsCommand,
  PickImagesCommand,
  PickPdfStampImageCommand,
  PickWorkspaceSaveDirectoryCommand,
  ProcessFilesCommand,
  ResetWorkspaceSaveDirectoryCommand,
  SaveOutputCommand,
  ShareOutputCommand,
} from "../features/workspace/Workspace.commands";
import { useAnimatedTheme } from "../theme/AnimatedThemeContext";
import {
  type AppTheme,
  getTheme,
  resolveThemeTokenForRole,
  type ThemeColorToken,
  type ThemeId,
} from "../theme/themes";
import { AuthLive } from "./AuthLayer";
import { EnginesLive } from "./EnginesLayer";
import { FileSystemLive } from "./FileSystemLayer";
import { triggerLightHaptic } from "./Haptics";
import { HistoryLive } from "./HistoryLayer";
import { PickerLive } from "./PickerLayer";
import {
  getCurrentThemeId,
  getPreviousThemeId,
  SettingsLive,
  subscribeTheme,
} from "./SettingsLayer";

interface BridgeNode {
  readonly id: number;
  readonly _tag: "Element" | "Text";
  readonly tag: string;
  text: string;
  props: Record<string, unknown>;
  attrs: Record<string, string>;
  handlers: Readonly<Record<string, Parameters<Renderer.Dispatch>[1]>>;
  eventOptions: Readonly<Record<string, EffectView.EventOptions>>;
  dispatch: Renderer.Dispatch | undefined;
  parent: BridgeNode | undefined;
  readonly children: BridgeNode[];
}

const STYLE_KEYS = new Set([
  "display",
  "position",
  "direction",
  "boxSizing",
  "flex",
  "flexBasis",
  "flexDirection",
  "flexGrow",
  "flexShrink",
  "flexWrap",
  "justifyContent",
  "alignItems",
  "alignSelf",
  "alignContent",
  "gap",
  "rowGap",
  "columnGap",
  "width",
  "height",
  "minWidth",
  "minHeight",
  "maxWidth",
  "maxHeight",
  "aspectRatio",
  "top",
  "right",
  "bottom",
  "left",
  "start",
  "end",
  "inset",
  "margin",
  "marginHorizontal",
  "marginVertical",
  "marginTop",
  "marginRight",
  "marginBottom",
  "marginLeft",
  "padding",
  "paddingHorizontal",
  "paddingVertical",
  "paddingTop",
  "paddingRight",
  "paddingBottom",
  "paddingLeft",
  "overflow",
  "zIndex",
  "backgroundColor",
  "opacity",
  "backfaceVisibility",
  "borderWidth",
  "borderTopWidth",
  "borderRightWidth",
  "borderBottomWidth",
  "borderLeftWidth",
  "borderColor",
  "borderTopColor",
  "borderRightColor",
  "borderBottomColor",
  "borderLeftColor",
  "borderRadius",
  "borderStyle",
  "shadowColor",
  "shadowOffset",
  "shadowOpacity",
  "shadowRadius",
  "elevation",
  "transform",
  "color",
  "fontFamily",
  "fontSize",
  "fontStyle",
  "fontWeight",
  "fontVariant",
  "letterSpacing",
  "lineHeight",
  "textAlign",
  "textAlignVertical",
  "textDecorationLine",
  "textTransform",
]);

function splitNativeProps(rawProps: Record<string, unknown>): {
  readonly style: Record<string, unknown>;
  readonly rest: Record<string, unknown>;
} {
  const style: Record<string, unknown> = {};
  const rest: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(rawProps)) {
    if (value === undefined) continue;
    if (STYLE_KEYS.has(key)) {
      style[key] = value;
    } else {
      rest[key] = value;
    }
  }
  return { style, rest };
}

function createBridgeHost(onCommit: () => void): Renderer.Host<BridgeNode> {
  let nextId = 1;
  return {
    createElement: (tag, props) => ({
      id: nextId++,
      _tag: "Element",
      tag,
      text: "",
      props: { ...props },
      attrs: {},
      handlers: {},
      eventOptions: {},
      dispatch: undefined,
      parent: undefined,
      children: [],
    }),
    createText: (text) => ({
      id: nextId++,
      _tag: "Text",
      tag: "#text",
      text,
      props: {},
      attrs: {},
      handlers: {},
      eventOptions: {},
      dispatch: undefined,
      parent: undefined,
      children: [],
    }),
    setText: (node, text) => {
      node.text = text;
    },
    setAttr: (node, name, value) => {
      if (value === undefined) {
        delete node.attrs[name];
      } else {
        node.attrs[name] = value;
      }
    },
    setProp: (node, name, value) => {
      if (value === undefined) {
        delete node.props[name];
      } else {
        node.props[name] = value;
      }
    },
    setEvents: (node, handlers, dispatch, options) => {
      node.handlers = handlers;
      node.dispatch = dispatch;
      node.eventOptions = options;
    },
    insertBefore: (parent, node, ref) => {
      if (node.parent) {
        const prevIdx = node.parent.children.indexOf(node);
        if (prevIdx >= 0) {
          node.parent.children.splice(prevIdx, 1);
        }
      }
      node.parent = parent;
      if (ref === undefined) {
        parent.children.push(node);
        return;
      }
      const refIdx = parent.children.indexOf(ref);
      if (refIdx >= 0) {
        parent.children.splice(refIdx, 0, node);
      } else {
        parent.children.push(node);
      }
    },
    remove: (node) => {
      if (!node.parent) return;
      const idx = node.parent.children.indexOf(node);
      if (idx >= 0) {
        node.parent.children.splice(idx, 1);
      }
      node.parent = undefined;
    },
    parentOf: (node) => node.parent,
    nextOf: (node) => {
      if (!node.parent) return undefined;
      const idx = node.parent.children.indexOf(node);
      if (idx < 0) return undefined;
      return node.parent.children[idx + 1];
    },
    elements: "any",
    controlled: new Set(["value", "checked", "selected", "open"]),
    runsMounts: false,
    commit: onCommit,
  };
}

const ICON_MAP: Readonly<Record<UkitIconName, React.ComponentType<LucideProps>>> = {
  LayoutGrid,
  List,
  ArrowUpDown,
  Heart,
  ScanLine,
  Camera,
  Wand2,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  ArrowRight,
  History,
  Settings,
  WifiOff,
  FilePlus2,
  Scissors,
  RotateCw,
  Stamp,
  FileImage,
  FileText,
  Images,
  Maximize2,
  Minimize2,
  RefreshCw,
  Crop,
  ShieldAlert,
  ShieldCheck,
  FileCode2,
  FileArchive,
  QrCode,
  FolderUp,
  FolderOpen,
  ImagePlus,
  GripVertical,
  Share2,
  Download,
  Trash2,
  User: User,
  LogOut,
  Palette,
  SlidersHorizontal,
  Smartphone,
  Tag,
  Info,
  X,
  Check,
  CheckCircle2,
  ArrowUp,
  ArrowDown,
  Plus,
  HardDrive,
  ZoomIn,
  Send,
  Lock,
  PenTool,
  Eye,
  EyeOff,
  Star,
  Wifi,
  Copy,
  Laptop,
  FolderPlus,
};

const AnimatedSafeArea = Animated.createAnimatedComponent(SafeAreaView);
const AnimatedPressable = Animated.createAnimatedComponent(Pressable);
const AnimatedTextInput = Animated.createAnimatedComponent(RNTextInput);

function ThemedBridgeView({
  style,
  bgToken,
  borderToken,
  borderTopToken,
  borderBottomToken,
  accessibilityRole,
  accessibilityLabel,
  pointerEvents,
  children,
}: {
  readonly style: Record<string, unknown>;
  readonly bgToken: ThemeColorToken | null;
  readonly borderToken: ThemeColorToken | null;
  readonly borderTopToken: ThemeColorToken | null;
  readonly borderBottomToken: ThemeColorToken | null;
  readonly accessibilityRole?: AccessibilityRole | undefined;
  readonly accessibilityLabel?: string | undefined;
  readonly pointerEvents?: "auto" | "none" | "box-none" | "box-only" | undefined;
  readonly children: React.ReactNode;
}) {
  const animatedTheme = useAnimatedTheme();
  const themeStyle = useAnimatedStyle(() => {
    if (!animatedTheme) return {};
    const out: Record<string, string> = {};
    if (bgToken !== null) {
      out.backgroundColor = animatedTheme.colors[bgToken].get();
    }
    if (borderToken !== null) {
      out.borderColor = animatedTheme.colors[borderToken].get();
    }
    if (borderTopToken !== null) {
      out.borderTopColor = animatedTheme.colors[borderTopToken].get();
    }
    if (borderBottomToken !== null) {
      out.borderBottomColor = animatedTheme.colors[borderBottomToken].get();
    }
    return out;
  });

  if (
    bgToken === null &&
    borderToken === null &&
    borderTopToken === null &&
    borderBottomToken === null
  ) {
    return (
      <RNView
        style={style as ViewStyle}
        accessibilityRole={accessibilityRole}
        accessibilityLabel={accessibilityLabel}
        pointerEvents={pointerEvents}
      >
        {children}
      </RNView>
    );
  }

  return (
    <Animated.View
      style={[style as ViewStyle, themeStyle]}
      accessibilityRole={accessibilityRole}
      accessibilityLabel={accessibilityLabel}
      pointerEvents={pointerEvents}
    >
      {children}
    </Animated.View>
  );
}

const BUTTON_PRESS_DURATION_MS = 80;
const CONTROL_SPRING = {
  damping: 26,
  stiffness: 380,
  mass: 0.8,
} as const;

function ThemedBridgePressable({
  style,
  baseOpacity,
  bgToken,
  borderToken,
  borderTopToken,
  hasHardShadow,
  accessibilityRole,
  accessibilityLabel,
  accessibilityState,
  onPress,
  onLongPress,
  children,
}: {
  readonly style: Record<string, unknown>;
  readonly baseOpacity: number;
  readonly bgToken: ThemeColorToken | null;
  readonly borderToken: ThemeColorToken | null;
  readonly borderTopToken: ThemeColorToken | null;
  readonly hasHardShadow: boolean;
  readonly accessibilityRole?: AccessibilityRole | undefined;
  readonly accessibilityLabel?: string | undefined;
  readonly accessibilityState?: AccessibilityState | undefined;
  readonly onPress?: (() => void) | undefined;
  readonly onLongPress?: (() => void) | undefined;
  readonly children: React.ReactNode;
}) {
  const animatedTheme = useAnimatedTheme();
  const pressProgress = useSharedValue(0);

  const animStyle = useAnimatedStyle(() => {
    const t = pressProgress.get();
    const out: Record<string, unknown> = {
      opacity: interpolate(t, [0, 1], [baseOpacity, hasHardShadow ? 0.92 : 0.82]),
    };
    if (animatedTheme) {
      if (bgToken !== null) {
        out.backgroundColor = animatedTheme.colors[bgToken].get();
      }
      if (borderToken !== null) {
        out.borderColor = animatedTheme.colors[borderToken].get();
      }
      if (borderTopToken !== null) {
        out.borderTopColor = animatedTheme.colors[borderTopToken].get();
      }
    }
    const scale = interpolate(t, [0, 1], [1, 0.975]);
    out.transform = hasHardShadow
      ? [
          { translateX: interpolate(t, [0, 1], [0, 2]) },
          { translateY: interpolate(t, [0, 1], [0, 2]) },
          { scale },
        ]
      : [{ scale }];
    return out;
  });

  return (
    <AnimatedPressable
      accessibilityRole={accessibilityRole}
      accessibilityLabel={accessibilityLabel}
      accessibilityState={accessibilityState}
      onPressIn={() =>
        pressProgress.set(withTiming(1, { duration: BUTTON_PRESS_DURATION_MS }))
      }
      onPressOut={() =>
        pressProgress.set(withTiming(0, { duration: BUTTON_PRESS_DURATION_MS }))
      }
      onPress={() => {
        if (accessibilityRole === "button") {
          void triggerLightHaptic();
        }
        onPress?.();
      }}
      onLongPress={onLongPress}
      style={[style as ViewStyle, animStyle]}
    >
      {children}
    </AnimatedPressable>
  );
}

function ThemedBridgeText({
  style,
  colorToken,
  numberOfLines,
  ellipsizeMode,
  selectable,
  children,
}: {
  readonly style: Record<string, unknown>;
  readonly colorToken: ThemeColorToken | null;
  readonly numberOfLines?: number | undefined;
  readonly ellipsizeMode?: "head" | "middle" | "tail" | "clip" | undefined;
  readonly selectable?: boolean | undefined;
  readonly children: React.ReactNode;
}) {
  const animatedTheme = useAnimatedTheme();
  const textStyle = useAnimatedStyle(() => {
    if (!animatedTheme || colorToken === null) return {};
    return {
      color: animatedTheme.colors[colorToken].get(),
    };
  });

  return (
    <Animated.Text
      style={[style as TextStyle, textStyle]}
      numberOfLines={numberOfLines}
      ellipsizeMode={ellipsizeMode}
      selectable={selectable}
    >
      {children}
    </Animated.Text>
  );
}

function ThemedSafeAreaView({
  style,
  bgToken,
  edges,
  children,
}: {
  readonly style: Record<string, unknown>;
  readonly bgToken: ThemeColorToken | null;
  readonly edges?: readonly ("top" | "right" | "bottom" | "left")[] | undefined;
  readonly children: React.ReactNode;
}) {
  const animatedTheme = useAnimatedTheme();
  const safeStyle = useAnimatedStyle(() => {
    if (!animatedTheme || bgToken === null) return {};
    return {
      backgroundColor: animatedTheme.colors[bgToken].get(),
    };
  });

  return (
    <AnimatedSafeArea
      edges={edges ?? ["top", "right", "bottom", "left"]}
      style={[style as ViewStyle, safeStyle]}
    >
      {children}
    </AnimatedSafeArea>
  );
}

function ThemedTextInputView({
  style,
  bgToken,
  borderToken,
  colorToken,
  value,
  placeholder,
  placeholderTextColor,
  autoCapitalize,
  autoCorrect,
  secureTextEntry,
  keyboardType,
  multiline,
  onChangeText,
  onSubmitEditing,
}: {
  readonly style: Record<string, unknown>;
  readonly bgToken: ThemeColorToken | null;
  readonly borderToken: ThemeColorToken | null;
  readonly colorToken: ThemeColorToken | null;
  readonly value: string;
  readonly placeholder?: string | undefined;
  readonly placeholderTextColor?: string | undefined;
  readonly autoCapitalize?: "none" | "sentences" | "words" | "characters" | undefined;
  readonly autoCorrect?: boolean | undefined;
  readonly secureTextEntry?: boolean | undefined;
  readonly keyboardType?: KeyboardTypeOptions | undefined;
  readonly multiline?: boolean | undefined;
  readonly onChangeText?: ((value: string) => void) | undefined;
  readonly onSubmitEditing?: TextInputProps["onSubmitEditing"] | undefined;
}) {
  const animatedTheme = useAnimatedTheme();
  const inputAnimStyle = useAnimatedStyle(() => {
    if (!animatedTheme) return {};
    const out: Record<string, string> = {};
    if (bgToken !== null) {
      out.backgroundColor = animatedTheme.colors[bgToken].get();
    }
    if (borderToken !== null) {
      out.borderColor = animatedTheme.colors[borderToken].get();
    }
    if (colorToken !== null) {
      out.color = animatedTheme.colors[colorToken].get();
    }
    return out;
  });

  return (
    <AnimatedTextInput
      style={[style as TextStyle, inputAnimStyle]}
      value={value}
      placeholder={placeholder}
      placeholderTextColor={placeholderTextColor}
      autoCapitalize={autoCapitalize}
      autoCorrect={autoCorrect}
      secureTextEntry={secureTextEntry}
      keyboardType={keyboardType}
      multiline={multiline}
      onChangeText={onChangeText}
      onSubmitEditing={onSubmitEditing}
    />
  );
}

const AnimatedThemeCardView = React.memo(function AnimatedThemeCardView({
  selected,
  style,
  accessibilityLabel,
  onPress,
  children,
}: {
  readonly selected: boolean;
  readonly style: Record<string, unknown>;
  readonly accessibilityLabel?: string | undefined;
  readonly onPress?: (() => void) | undefined;
  readonly children: React.ReactNode;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ selected }}
      onPress={() => {
        if (selected) {
          return;
        }
        void triggerLightHaptic();
        onPress?.();
      }}
      style={[
        style as ViewStyle,
        selected ? { transform: [{ scale: 1.02 }] } : undefined,
      ]}
    >
      {children}
    </Pressable>
  );
});

function AnimatedSwitchView({
  checked,
  activeColor,
  inactiveColor,
  borderColor,
  thumbColor,
  thumbActiveColor,
  accessibilityLabel,
  onToggle,
}: {
  readonly checked: boolean;
  readonly activeColor: string;
  readonly inactiveColor: string;
  readonly borderColor: string;
  readonly thumbColor: string;
  readonly thumbActiveColor: string;
  readonly accessibilityLabel?: string | undefined;
  readonly onToggle?: ((nextChecked: boolean) => void) | undefined;
}) {
  const progress = useSharedValue(checked ? 1 : 0);

  useEffect(() => {
    progress.set(withSpring(checked ? 1 : 0, CONTROL_SPRING));
  }, [checked, progress]);

  const trackStyle = useAnimatedStyle(() => ({
    backgroundColor: interpolateColor(
      progress.get(),
      [0, 1],
      [inactiveColor, activeColor],
    ),
    borderColor: interpolateColor(
      progress.get(),
      [0, 1],
      [borderColor, activeColor],
    ),
  }));

  const thumbStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: 2 + progress.get() * 20 }],
    backgroundColor: interpolateColor(
      progress.get(),
      [0, 1],
      [thumbColor, thumbActiveColor],
    ),
  }));

  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ checked }}
      onPress={() => {
        void triggerLightHaptic();
        onToggle?.(!checked);
      }}
      hitSlop={8}
    >
      <Animated.View
        style={[
          {
            width: 52,
            height: 32,
            borderRadius: 999,
            borderWidth: 1,
            justifyContent: "center",
          },
          trackStyle,
        ]}
      >
        <Animated.View
          style={[
            {
              width: 24,
              height: 24,
              borderRadius: 999,
            },
            thumbStyle,
          ]}
        />
      </Animated.View>
    </Pressable>
  );
}

const EMPTY_VIRTUALIZED_DATA: readonly never[] = [];

function renderNullVirtualizedItem(): null {
  return null;
}

function virtualizedKeyExtractor(_item: never, index: number): string {
  return String(index);
}

function renderBridgeNode(
  node: BridgeNode,
  activeTheme: AppTheme,
  prevTheme: AppTheme,
): React.ReactNode {
  if (node._tag === "Text") {
    return node.text;
  }

  const { style, rest } = splitNativeProps(node.props);
  const children = node.children.map((child) =>
    renderBridgeNode(child, activeTheme, prevTheme),
  );
  const dispatch = node.dispatch;
  const skipTheme = Boolean(rest.skipThemeTransition);

  switch (node.tag) {
    case "ukit-icon": {
      const iconName = rest.name as UkitIconName | undefined;
      const IconComponent = iconName ? ICON_MAP[iconName] : undefined;
      if (!IconComponent) return null;
      return (
        <IconComponent
          key={node.id}
          size={typeof rest.size === "number" ? rest.size : 20}
          color={typeof rest.color === "string" ? rest.color : "#F2EFE9"}
          strokeWidth={
            typeof rest.strokeWidth === "number" ? rest.strokeWidth : 2
          }
        />
      );
    }

    case "ukit-image": {
      const uri = typeof rest.uri === "string" ? rest.uri : "";
      if (!uri) return null;
      return (
        <RNImage
          key={node.id}
          source={{ uri }}
          resizeMode={
            (rest.resizeMode as "cover" | "contain" | undefined) ?? "cover"
          }
          style={style as ImageStyle}
        />
      );
    }

    case "ukit-background-conversion-pill": {
      const pressHandler = node.handlers.press;
      const dismissHandler = node.handlers.dismiss;
      const pillTheme =
        (rest.theme as AppTheme | undefined) ?? getTheme(getCurrentThemeId());
      return (
        <BackgroundConversionPillHost
          key={node.id}
          visible={Boolean(rest.visible)}
          status={
            (rest.status as "processing" | "completed" | "error" | undefined) ??
            "processing"
          }
          progress={typeof rest.progress === "number" ? rest.progress : 0}
          title={typeof rest.title === "string" ? rest.title : "Processing..."}
          subtitle={typeof rest.subtitle === "string" ? rest.subtitle : ""}
          theme={pillTheme}
          onPress={() => {
            if (pressHandler && dispatch) {
              dispatch("press", pressHandler, {});
            }
          }}
          onDismiss={
            dismissHandler && dispatch
              ? () => dispatch("dismiss", dismissHandler, {})
              : undefined
          }
        />
      );
    }

    case "ukit-bottom-drawer": {
      const dismissHandler = node.handlers.dismiss;
      const toggleFullscreenHandler = node.handlers.toggleFullscreen;
      return (
        <BottomDrawerHost
          key={node.id}
          visible={rest.visible !== false}
          fullscreen={Boolean(rest.fullscreen)}
          backgroundColor={
            typeof rest.backgroundColor === "string"
              ? rest.backgroundColor
              : "#18181B"
          }
          handleColor={
            typeof rest.handleColor === "string" ? rest.handleColor : "#3E4145"
          }
          iconColor={
            typeof rest.iconColor === "string" ? rest.iconColor : "#F2EFE9"
          }
          buttonBgColor={
            typeof rest.buttonBgColor === "string"
              ? rest.buttonBgColor
              : "#232528"
          }
          borderColor={
            typeof rest.borderColor === "string" ? rest.borderColor : "#2C2E32"
          }
          onDismiss={
            dismissHandler && dispatch
              ? () => dispatch("dismiss", dismissHandler, {})
              : undefined
          }
          onToggleFullscreen={
            toggleFullscreenHandler && dispatch
              ? (nextFullscreen) =>
                  dispatch("toggleFullscreen", toggleFullscreenHandler, {
                    fullscreen: nextFullscreen,
                  })
              : undefined
          }
        >
          {children}
        </BottomDrawerHost>
      );
    }

    case "ukit-collapsible": {
      return (
        <CollapsibleSectionHost
          key={node.id}
          expanded={Boolean(rest.expanded)}
          fallbackHeight={
            typeof rest.fallbackHeight === "number" ? rest.fallbackHeight : 56
          }
        >
          {children}
        </CollapsibleSectionHost>
      );
    }

    case "ukit-completed-footer": {
      const doneHandler = node.handlers.done;
      const resetHandler = node.handlers.reset;
      const showReset = Boolean(rest.showReset);
      const footerTheme =
        (rest.theme as AppTheme | undefined) ?? getTheme(getCurrentThemeId());
      return (
        <RNView
          key={node.id}
          style={{
            gap: 12,
            marginTop: 4,
            backgroundColor: "transparent",
            borderWidth: 0,
          }}
        >
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Done"
            onPress={() => {
              void triggerLightHaptic();
              if (doneHandler && dispatch) {
                dispatch("done", doneHandler, {});
              }
            }}
            style={({ pressed }) => ({
              minHeight: 46,
              width: "100%",
              borderRadius: 999,
              borderWidth: 0,
              overflow: "hidden",
              backgroundColor: footerTheme.colors.accent.soft,
              alignItems: "center",
              justifyContent: "center",
              paddingHorizontal: 16,
              paddingVertical: 11,
              opacity: pressed ? 0.82 : 1,
            })}
          >
            <RNText
              style={{
                fontSize: 15,
                fontWeight: "700",
                color: footerTheme.colors.accent.primary,
              }}
            >
              Done
            </RNText>
          </Pressable>

          {showReset ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Process Another File"
              onPress={() => {
                void triggerLightHaptic();
                if (resetHandler && dispatch) {
                  dispatch("reset", resetHandler, {});
                }
              }}
              style={({ pressed }) => ({
                minHeight: 44,
                width: "100%",
                backgroundColor: "transparent",
                borderWidth: 0,
                alignItems: "center",
                justifyContent: "center",
                paddingHorizontal: 16,
                paddingVertical: 10,
                opacity: pressed ? 0.65 : 1,
              })}
            >
              <RNText
                style={{
                  fontSize: 14.5,
                  fontWeight: "600",
                  color: footerTheme.colors.ink.secondary,
                }}
              >
                Process Another File
              </RNText>
            </Pressable>
          ) : null}
        </RNView>
      );
    }

    case "ukit-draggable-queue": {
      const reorderHandler = node.handlers.reorder;
      const removeHandler = node.handlers.remove;
      const addMoreHandler = node.handlers.addMore;
      const items = Array.isArray(rest.items)
        ? (rest.items as readonly SortableFileItem[])
        : [];
      const queueTheme = getTheme(
        typeof rest.themeId === "string"
          ? (rest.themeId as ThemeId)
          : getCurrentThemeId(),
      );
      return (
        <SelectedFilesSectionHost
          key={node.id}
          items={items}
          theme={queueTheme}
          canAddMore={Boolean(rest.canAddMore)}
          onReorder={(fromIndex, toIndex) => {
            if (reorderHandler && dispatch) {
              dispatch("reorder", reorderHandler, { fromIndex, toIndex });
            }
          }}
          onRemove={(id) => {
            if (removeHandler && dispatch) {
              dispatch("remove", removeHandler, { id });
            }
          }}
          onAddMore={
            addMoreHandler && dispatch
              ? () => dispatch("addMore", addMoreHandler, {})
              : undefined
          }
        />
      );
    }

    case "ukit-shimmer-progress": {
      const progress = typeof rest.progress === "number" ? rest.progress : 0;
      const color =
        typeof rest.color === "string"
          ? rest.color
          : getTheme(getCurrentThemeId()).colors.accent.primary;
      const trackColor =
        typeof rest.trackColor === "string"
          ? rest.trackColor
          : getTheme(getCurrentThemeId()).colors.bg.elevated;
      const height = typeof rest.height === "number" ? rest.height : 8;
      return (
        <ShimmerProgressBarHost
          key={node.id}
          progress={progress}
          color={color}
          trackColor={trackColor}
          height={height}
        />
      );
    }

    case "ukit-animated-download-button": {
      const pressHandler = node.handlers.press;
      const btnTheme = getTheme(
        typeof rest.themeId === "string"
          ? (rest.themeId as ThemeId)
          : getCurrentThemeId(),
      );
      const status = (
        typeof rest.status === "string" ? rest.status : "idle"
      ) as DownloadButtonStatus;
      const progress = typeof rest.progress === "number" ? rest.progress : 0;
      const icon = (
        typeof rest.icon === "string" ? rest.icon : "download"
      ) as AnimatedButtonIcon;
      return (
        <AnimatedDownloadButtonHost
          key={node.id}
          status={status}
          progress={progress}
          icon={icon}
          idleLabel={
            typeof rest.idleLabel === "string" ? rest.idleLabel : undefined
          }
          downloadingLabel={
            typeof rest.downloadingLabel === "string"
              ? rest.downloadingLabel
              : undefined
          }
          completedLabel={
            typeof rest.completedLabel === "string"
              ? rest.completedLabel
              : undefined
          }
          errorLabel={
            typeof rest.errorLabel === "string" ? rest.errorLabel : undefined
          }
          compact={Boolean(rest.compact)}
          disabled={Boolean(rest.disabled)}
          theme={btnTheme}
          onPress={() => {
            if (pressHandler && dispatch) {
              dispatch("press", pressHandler, {});
            }
          }}
        />
      );
    }

    case "ukit-feature-carousel": {
      const browseHandler = node.handlers.browseFiles;
      const galleryHandler = node.handlers.pickGallery;
      const selectActionHandler = node.handlers.selectAction;
      const openScannerHandler = node.handlers.openScanner;
      const carouselTheme =
        (rest.theme as AppTheme | undefined) ?? getTheme(getCurrentThemeId());
      return (
        <FeatureCarouselHost
          key={node.id}
          theme={carouselTheme}
          isPicking={Boolean(rest.isPicking)}
          onBrowseFiles={() => {
            if (browseHandler && dispatch) {
              dispatch("browseFiles", browseHandler, {});
            }
          }}
          onPickGallery={() => {
            if (galleryHandler && dispatch) {
              dispatch("pickGallery", galleryHandler, {});
            }
          }}
          onSelectAction={(action) => {
            if (selectActionHandler && dispatch) {
              dispatch("selectAction", selectActionHandler, { action });
            }
          }}
          onOpenScanner={() => {
            if (openScannerHandler && dispatch) {
              dispatch("openScanner", openScannerHandler, {});
            }
          }}
        />
      );
    }

    case "ukit-ghost-redact": {
      const changePageHandler = node.handlers.changePage;
      const addRegionHandler = node.handlers.addRegion;
      const removeRegionHandler = node.handlers.removeRegion;
      const clearPageHandler = node.handlers.clearPage;
      const toggleStripHandler = node.handlers.toggleStripMetadata;
      const toggleFullscreenHandler = node.handlers.toggleFullscreen;
      const redactTheme =
        (rest.theme as AppTheme | undefined) ?? getTheme(getCurrentThemeId());
      return (
        <GhostRedactCanvasHost
          key={node.id}
          pages={
            Array.isArray(rest.pages)
              ? (rest.pages as readonly OrganizePageItem[])
              : []
          }
          currentPageIndex={
            typeof rest.currentPageIndex === "number"
              ? rest.currentPageIndex
              : 0
          }
          regions={
            Array.isArray(rest.regions)
              ? (rest.regions as readonly RedactionBox[])
              : []
          }
          stripMetadata={Boolean(rest.stripMetadata)}
          fullscreen={Boolean(rest.fullscreen)}
          theme={redactTheme}
          onChangePage={(pageIndex) => {
            if (changePageHandler && dispatch) {
              dispatch("changePage", changePageHandler, { pageIndex });
            }
          }}
          onAddRegion={(region) => {
            if (addRegionHandler && dispatch) {
              dispatch("addRegion", addRegionHandler, { region });
            }
          }}
          onRemoveRegion={(id) => {
            if (removeRegionHandler && dispatch) {
              dispatch("removeRegion", removeRegionHandler, { id });
            }
          }}
          onClearPage={() => {
            if (clearPageHandler && dispatch) {
              dispatch("clearPage", clearPageHandler, {});
            }
          }}
          onToggleStripMetadata={(enabled) => {
            if (toggleStripHandler && dispatch) {
              dispatch("toggleStripMetadata", toggleStripHandler, { enabled });
            }
          }}
          onToggleFullscreen={() => {
            if (toggleFullscreenHandler && dispatch) {
              dispatch("toggleFullscreen", toggleFullscreenHandler, {});
            }
          }}
        />
      );
    }

    case "ukit-pdf-editor": {
      const changePageHandler = node.handlers.changePage;
      const selectToolHandler = node.handlers.selectTool;
      const selectShapeKindHandler = node.handlers.selectShapeKind;
      const selectColorHandler = node.handlers.selectColor;
      const selectSizeHandler = node.handlers.selectSize;
      const changePendingTextHandler = node.handlers.changePendingText;
      const addAnnotationHandler = node.handlers.addAnnotation;
      const moveAnnotationHandler = node.handlers.moveAnnotation;
      const pickStampImageHandler = node.handlers.pickStampImage;
      const undoPageHandler = node.handlers.undoPage;
      const clearPageHandler = node.handlers.clearPage;
      const toggleFullscreenHandler = node.handlers.toggleFullscreen;
      const editorTheme =
        (rest.theme as AppTheme | undefined) ?? getTheme(getCurrentThemeId());
      return (
        <PdfEditorHost
          key={node.id}
          pages={
            Array.isArray(rest.pages)
              ? (rest.pages as readonly OrganizePageItem[])
              : []
          }
          currentPageIndex={
            typeof rest.currentPageIndex === "number"
              ? rest.currentPageIndex
              : 0
          }
          activeTool={(rest.activeTool as PdfEditorTool | undefined) ?? "draw"}
          shapeKind={
            (rest.shapeKind as PdfEditorShapeKind | undefined) ?? "rect"
          }
          activeColor={
            typeof rest.activeColor === "string" ? rest.activeColor : "#EF4444"
          }
          strokeWidth={
            typeof rest.strokeWidth === "number" ? rest.strokeWidth : 4.5
          }
          fontSize={typeof rest.fontSize === "number" ? rest.fontSize : 20}
          pendingText={
            typeof rest.pendingText === "string" ? rest.pendingText : ""
          }
          annotations={
            Array.isArray(rest.annotations)
              ? (rest.annotations as readonly PdfAnnotation[])
              : []
          }
          fullscreen={Boolean(rest.fullscreen)}
          theme={editorTheme}
          onChangePage={(pageIndex) => {
            if (changePageHandler && dispatch) {
              dispatch("changePage", changePageHandler, { pageIndex });
            }
          }}
          onSelectTool={(tool) => {
            if (selectToolHandler && dispatch) {
              dispatch("selectTool", selectToolHandler, { tool });
            }
          }}
          onSelectShapeKind={(kind) => {
            if (selectShapeKindHandler && dispatch) {
              dispatch("selectShapeKind", selectShapeKindHandler, { kind });
            }
          }}
          onSelectColor={(color) => {
            if (selectColorHandler && dispatch) {
              dispatch("selectColor", selectColorHandler, { color });
            }
          }}
          onSelectSize={(strokeWidth, fontSize) => {
            if (selectSizeHandler && dispatch) {
              dispatch("selectSize", selectSizeHandler, {
                strokeWidth,
                fontSize,
              });
            }
          }}
          onChangePendingText={(text) => {
            if (changePendingTextHandler && dispatch) {
              dispatch("changePendingText", changePendingTextHandler, { text });
            }
          }}
          onAddAnnotation={(annotation) => {
            if (addAnnotationHandler && dispatch) {
              dispatch("addAnnotation", addAnnotationHandler, { annotation });
            }
          }}
          onMoveAnnotation={(id, x, y) => {
            if (moveAnnotationHandler && dispatch) {
              dispatch("moveAnnotation", moveAnnotationHandler, { id, x, y });
            }
          }}
          onPickStampImage={() => {
            if (pickStampImageHandler && dispatch) {
              dispatch("pickStampImage", pickStampImageHandler, {});
            }
          }}
          onUndoPage={() => {
            if (undoPageHandler && dispatch) {
              dispatch("undoPage", undoPageHandler, {});
            }
          }}
          onClearPage={() => {
            if (clearPageHandler && dispatch) {
              dispatch("clearPage", clearPageHandler, {});
            }
          }}
          onToggleFullscreen={() => {
            if (toggleFullscreenHandler && dispatch) {
              dispatch("toggleFullscreen", toggleFullscreenHandler, {});
            }
          }}
        />
      );
    }

    case "ukit-pdf-page-grid": {
      const reorderHandler = node.handlers.reorder;
      const toggleHandler = node.handlers.togglePage;
      const inspectHandler = node.handlers.inspectPage;
      const pages = Array.isArray(rest.pages)
        ? (rest.pages as readonly OrganizePageItem[])
        : [];
      const mode = (
        typeof rest.mode === "string" ? rest.mode : "organize"
      ) as PdfPageGridMode;
      const fullscreen = Boolean(rest.fullscreen);
      const rotateAngle =
        typeof rest.rotateAngle === "number" ? rest.rotateAngle : 0;
      const watermarkText =
        typeof rest.watermarkText === "string" ? rest.watermarkText : "";
      const watermarkOpacity =
        typeof rest.watermarkOpacity === "number" ? rest.watermarkOpacity : 35;
      const watermarkPosition = (
        typeof rest.watermarkPosition === "string"
          ? rest.watermarkPosition
          : "center-diagonal"
      ) as "center-diagonal" | "bottom-right";
      const gridTheme =
        (rest.theme as AppTheme | undefined) ?? getTheme(getCurrentThemeId());
      return (
        <PdfPageGridHost
          key={node.id}
          pages={pages}
          mode={mode}
          fullscreen={fullscreen}
          rotateAngle={rotateAngle}
          watermarkText={watermarkText}
          watermarkOpacity={watermarkOpacity}
          watermarkPosition={watermarkPosition}
          paused={Boolean(rest.paused)}
          theme={gridTheme}
          onReorder={(fromIndex, toIndex) => {
            if (reorderHandler && dispatch) {
              dispatch("reorder", reorderHandler, { fromIndex, toIndex });
            }
          }}
          onTogglePage={(pageIndex, pageNumber) => {
            if (toggleHandler && dispatch) {
              dispatch("togglePage", toggleHandler, { pageIndex, pageNumber });
            }
          }}
          onInspectPage={(pageNumber) => {
            if (inspectHandler && dispatch) {
              dispatch("inspectPage", inspectHandler, { pageNumber });
            }
          }}
        />
      );
    }

    case "ukit-image-cropper": {
      const cropChangeHandler = node.handlers.cropChange;
      const uri = typeof rest.uri === "string" ? rest.uri : "";
      if (!uri) return null;
      const cropTheme = getTheme(
        typeof rest.themeId === "string"
          ? (rest.themeId as ThemeId)
          : getCurrentThemeId(),
      );
      return (
        <InteractiveImageCropperHost
          key={node.id}
          uri={uri}
          imageWidth={
            typeof rest.imageWidth === "number" ? rest.imageWidth : undefined
          }
          imageHeight={
            typeof rest.imageHeight === "number" ? rest.imageHeight : undefined
          }
          aspect={
            (rest.aspect as CropAspectOption | undefined) ?? "free"
          }
          cropRect={(rest.cropRect as ImageCropRect | null | undefined) ?? null}
          theme={cropTheme}
          onCropChange={(payload) => {
            if (cropChangeHandler && dispatch) {
              dispatch("cropChange", cropChangeHandler, payload);
            }
          }}
        />
      );
    }

    case "ukit-preview-viewer": {
      const closeHandler = node.handlers.close;
      const prevHandler = node.handlers.prev;
      const nextHandler = node.handlers.next;
      const toggleSelectHandler = node.handlers.toggleSelect;
      const viewerTheme = getTheme(
        typeof rest.themeId === "string"
          ? (rest.themeId as ThemeId)
          : getCurrentThemeId(),
      );
      return (
        <PreviewViewerModalHost
          key={node.id}
          uri={typeof rest.uri === "string" ? rest.uri : null}
          title={typeof rest.title === "string" ? rest.title : "Preview"}
          subtitle={
            typeof rest.subtitle === "string" ? rest.subtitle : undefined
          }
          emptyMessage={
            typeof rest.emptyMessage === "string"
              ? rest.emptyMessage
              : undefined
          }
          canPrev={Boolean(rest.canPrev)}
          canNext={Boolean(rest.canNext)}
          selectLabel={
            typeof rest.selectLabel === "string" ? rest.selectLabel : undefined
          }
          isSelected={Boolean(rest.isSelected)}
          theme={viewerTheme}
          onClose={() => {
            if (closeHandler && dispatch) {
              dispatch("close", closeHandler, {});
            }
          }}
          onPrev={
            prevHandler && dispatch
              ? () => dispatch("prev", prevHandler, {})
              : undefined
          }
          onNext={
            nextHandler && dispatch
              ? () => dispatch("next", nextHandler, {})
              : undefined
          }
          onToggleSelect={
            toggleSelectHandler && dispatch
              ? () => dispatch("toggleSelect", toggleSelectHandler, {})
              : undefined
          }
        />
      );
    }

    case "ukit-guest-avatar": {
      const avatarTheme = getTheme(
        typeof rest.themeId === "string"
          ? (rest.themeId as ThemeId)
          : getCurrentThemeId(),
      );
      return (
        <GuestAvatarHost
          key={node.id}
          size={typeof rest.size === "number" ? rest.size : 36}
          theme={avatarTheme}
        />
      );
    }

    case "ukit-confirm-delete-dialog": {
      const confirmHandler = node.handlers.confirm;
      const cancelHandler = node.handlers.cancel;
      return (
        <ConfirmDeleteDialogHost
          key={node.id}
          visible={Boolean(rest.visible)}
          title={typeof rest.title === "string" ? rest.title : "Delete?"}
          message={
            typeof rest.message === "string"
              ? rest.message
              : "This action cannot be undone."
          }
          confirmLabel={
            typeof rest.confirmLabel === "string" ? rest.confirmLabel : "Yes"
          }
          cancelLabel={
            typeof rest.cancelLabel === "string" ? rest.cancelLabel : "Cancel"
          }
          surfaceHighColor={
            typeof rest.surfaceHighColor === "string"
              ? rest.surfaceHighColor
              : "#1E222A"
          }
          outlineColor={
            typeof rest.outlineColor === "string"
              ? rest.outlineColor
              : "rgba(255,255,255,0.12)"
          }
          tonalColor={
            typeof rest.tonalColor === "string" ? rest.tonalColor : "#2A2F3A"
          }
          inkPrimaryColor={
            typeof rest.inkPrimaryColor === "string"
              ? rest.inkPrimaryColor
              : "#FFFFFF"
          }
          inkSecondaryColor={
            typeof rest.inkSecondaryColor === "string"
              ? rest.inkSecondaryColor
              : "#9CA3AF"
          }
          dangerColor={
            typeof rest.dangerColor === "string" ? rest.dangerColor : "#EF4444"
          }
          dangerSoftColor={
            typeof rest.dangerSoftColor === "string"
              ? rest.dangerSoftColor
              : "rgba(239, 68, 68, 0.14)"
          }
          onConfirm={() => {
            if (confirmHandler && dispatch) {
              dispatch("confirm", confirmHandler, {});
            }
          }}
          onCancel={() => {
            if (cancelHandler && dispatch) {
              dispatch("cancel", cancelHandler, {});
            }
          }}
        />
      );
    }

    case "ukit-animated-theme-card": {
      const pressHandler = node.handlers.press;
      return (
        <AnimatedThemeCardView
          key={node.id}
          selected={Boolean(rest.selected)}
          style={style}
          accessibilityLabel={rest.accessibilityLabel as string | undefined}
          onPress={
            pressHandler && dispatch
              ? () => dispatch("press", pressHandler, {})
              : undefined
          }
        >
          {children}
        </AnimatedThemeCardView>
      );
    }

    case "ukit-animated-switch": {
      const toggleHandler = node.handlers.toggle;
      return (
        <AnimatedSwitchView
          key={node.id}
          checked={Boolean(rest.checked)}
          activeColor={
            typeof rest.activeColor === "string" ? rest.activeColor : "#E5A93C"
          }
          inactiveColor={
            typeof rest.inactiveColor === "string"
              ? rest.inactiveColor
              : "#383A3D"
          }
          borderColor={
            typeof rest.borderColor === "string" ? rest.borderColor : "#3E4145"
          }
          thumbColor={
            typeof rest.thumbColor === "string" ? rest.thumbColor : "#F2EFE9"
          }
          thumbActiveColor={
            typeof rest.thumbActiveColor === "string"
              ? rest.thumbActiveColor
              : "#18181B"
          }
          accessibilityLabel={rest.accessibilityLabel as string | undefined}
          onToggle={
            toggleHandler && dispatch
              ? (nextChecked) =>
                  dispatch("toggle", toggleHandler, { checked: nextChecked })
              : undefined
          }
        />
      );
    }

    case "text": {
      const colorToken = skipTheme
        ? null
        : resolveThemeTokenForRole(activeTheme, "text", style.color, prevTheme);
      return (
        <ThemedBridgeText
          key={node.id}
          style={style}
          colorToken={colorToken}
          numberOfLines={rest.numberOfLines as number | undefined}
          ellipsizeMode={
            rest.ellipsizeMode as
              | "head"
              | "middle"
              | "tail"
              | "clip"
              | undefined
          }
          selectable={rest.selectable as boolean | undefined}
        >
          {children}
        </ThemedBridgeText>
      );
    }

    case "input": {
      const inputHandler = node.handlers.input;
      const submitHandler = node.handlers.submit;
      const bgToken = skipTheme
        ? null
        : resolveThemeTokenForRole(
            activeTheme,
            "bg",
            style.backgroundColor,
            prevTheme,
          );
      const borderToken = skipTheme
        ? null
        : resolveThemeTokenForRole(
            activeTheme,
            "border",
            style.borderColor,
            prevTheme,
          );
      const colorToken = skipTheme
        ? null
        : resolveThemeTokenForRole(activeTheme, "text", style.color, prevTheme);
      return (
        <ThemedTextInputView
          key={node.id}
          style={style}
          bgToken={bgToken}
          borderToken={borderToken}
          colorToken={colorToken}
          value={typeof rest.value === "string" ? rest.value : ""}
          placeholder={rest.placeholder as string | undefined}
          placeholderTextColor={rest.placeholderTextColor as string | undefined}
          autoCapitalize={
            rest.autoCapitalize as
              | "none"
              | "sentences"
              | "words"
              | "characters"
              | undefined
          }
          autoCorrect={rest.autoCorrect as boolean | undefined}
          secureTextEntry={rest.secureTextEntry as boolean | undefined}
          keyboardType={rest.keyboardType as KeyboardTypeOptions | undefined}
          multiline={rest.multiline as boolean | undefined}
          onChangeText={
            inputHandler && dispatch
              ? (value) => dispatch("input", inputHandler, { value })
              : undefined
          }
          onSubmitEditing={
            submitHandler && dispatch
              ? (evt) =>
                  dispatch("submit", submitHandler, {
                    value: evt.nativeEvent.text,
                  })
              : undefined
          }
        />
      );
    }

    case "switch": {
      const changeHandler = node.handlers.change;
      return (
        <RNSwitch
          key={node.id}
          value={Boolean(rest.value)}
          disabled={Boolean(rest.disabled)}
          thumbColor={rest.thumbColor as string | undefined}
          trackColor={rest.trackColor as SwitchProps["trackColor"] | undefined}
          ios_backgroundColor={rest.iosBackgroundColor as string | undefined}
          onValueChange={
            changeHandler && dispatch
              ? (checked) => {
                  dispatch("change", changeHandler, { checked });
                }
              : undefined
          }
        />
      );
    }

    case "scroll":
      if (rest.virtualized) {
        return (
          <GestureFlatList
            key={node.id}
            style={style as ViewStyle}
            horizontal={Boolean(rest.horizontal)}
            data={EMPTY_VIRTUALIZED_DATA}
            renderItem={renderNullVirtualizedItem}
            keyExtractor={virtualizedKeyExtractor}
            ListHeaderComponent={<>{children}</>}
            ListHeaderComponentStyle={
              rest.contentContainerStyle as ViewStyle | undefined
            }
            nestedScrollEnabled
            keyboardShouldPersistTaps="handled"
          />
        );
      }
      return (
        <ScrollView
          key={node.id}
          style={style as ViewStyle}
          horizontal={Boolean(rest.horizontal)}
          contentContainerStyle={
            rest.contentContainerStyle as ViewStyle | undefined
          }
          keyboardShouldPersistTaps="handled"
        >
          {children}
        </ScrollView>
      );

    case "safeArea": {
      const bgToken = skipTheme
        ? null
        : resolveThemeTokenForRole(
            activeTheme,
            "bg",
            style.backgroundColor,
            prevTheme,
          );
      const edges = Array.isArray(rest.edges)
        ? (rest.edges as ("top" | "right" | "bottom" | "left")[])
        : undefined;
      return (
        <ThemedSafeAreaView
          key={node.id}
          style={style}
          bgToken={bgToken}
          edges={edges}
        >
          {children}
        </ThemedSafeAreaView>
      );
    }

    case "modal": {
      const requestCloseHandler = node.handlers.requestClose;
      return (
        <RNModal
          key={node.id}
          visible
          transparent={Boolean(rest.transparent)}
          animationType={
            (rest.animationType as "none" | "slide" | "fade" | undefined) ??
            "none"
          }
          onRequestClose={
            requestCloseHandler && dispatch
              ? () => {
                  dispatch("requestClose", requestCloseHandler, {});
                }
              : undefined
          }
        >
          {children}
        </RNModal>
      );
    }

    default: {
      const pressHandler = node.handlers.press;
      const longPressHandler = node.handlers.longPress;
      if (rest.accessibilityHint === "ukit-animated-theme-card") {
        const selected = Boolean(
          (rest.accessibilityState as { readonly selected?: boolean } | undefined)
            ?.selected,
        );
        return (
          <AnimatedThemeCardView
            key={node.id}
            selected={selected}
            style={style}
            accessibilityLabel={rest.accessibilityLabel as string | undefined}
            onPress={
              pressHandler && dispatch
                ? () => dispatch("press", pressHandler, {})
                : undefined
            }
          >
            {children}
          </AnimatedThemeCardView>
        );
      }

      const bgToken = skipTheme
        ? null
        : resolveThemeTokenForRole(
            activeTheme,
            "bg",
            style.backgroundColor,
            prevTheme,
          );
      const borderToken = skipTheme
        ? null
        : resolveThemeTokenForRole(
            activeTheme,
            "border",
            style.borderColor,
            prevTheme,
          );
      const borderTopToken = skipTheme
        ? null
        : resolveThemeTokenForRole(
            activeTheme,
            "border",
            style.borderTopColor,
            prevTheme,
          );
      const borderBottomToken = skipTheme
        ? null
        : resolveThemeTokenForRole(
            activeTheme,
            "border",
            style.borderBottomColor,
            prevTheme,
          );

      if ((pressHandler || longPressHandler) && dispatch) {
        const hasHardShadow =
          typeof style.shadowOffset === "object" && style.shadowOffset !== null;
        return (
          <ThemedBridgePressable
            key={node.id}
            style={style}
            baseOpacity={typeof style.opacity === "number" ? style.opacity : 1}
            bgToken={bgToken}
            borderToken={borderToken}
            borderTopToken={borderTopToken}
            hasHardShadow={hasHardShadow}
            accessibilityRole={rest.role as AccessibilityRole | undefined}
            accessibilityLabel={rest.accessibilityLabel as string | undefined}
            accessibilityState={
              rest.accessibilityState as AccessibilityState | undefined
            }
            onPress={
              pressHandler
                ? () => dispatch("press", pressHandler, {})
                : undefined
            }
            onLongPress={
              longPressHandler
                ? () => dispatch("longPress", longPressHandler, {})
                : undefined
            }
          >
            {children}
          </ThemedBridgePressable>
        );
      }
      return (
        <ThemedBridgeView
          key={node.id}
          style={style}
          bgToken={bgToken}
          borderToken={borderToken}
          borderTopToken={borderTopToken}
          borderBottomToken={borderBottomToken}
          accessibilityRole={rest.role as AccessibilityRole | undefined}
          accessibilityLabel={rest.accessibilityLabel as string | undefined}
          pointerEvents={
            rest.pointerEvents as
              | "auto"
              | "none"
              | "box-none"
              | "box-only"
              | undefined
          }
        >
          {children}
        </ThemedBridgeView>
      );
    }
  }
}

const noopNativeHostOps: Native.Host["Service"] = {
  focus: () => {},
  blur: () => {},
  scrollTo: () => {},
  scrollToEnd: () => {},
  measure: () => undefined,
  command: () => {},
  accessibilityEvent: () => {},
};

const BaseServicesLayer = Layer.mergeAll(
  FileSystemLive,
  PickerLive,
  AuthLive,
  EnginesLive.pipe(Layer.provide(FileSystemLive)),
  HistoryLive.pipe(Layer.provide(FileSystemLive)),
  SettingsLive.pipe(Layer.provide(FileSystemLive)),
  Layer.succeed(Native.Host, noopNativeHostOps),
);

const CommandsLayer = Layer.mergeAll(
  PickDocumentsCommand.layer,
  PickImagesCommand.layer,
  PickPdfStampImageCommand.layer,
  PickWorkspaceSaveDirectoryCommand.layer,
  ResetWorkspaceSaveDirectoryCommand.layer,
  InspectPdfPagesCommand.layer,
  InspectExifCommand.layer,
  InspectZipCommand.layer,
  VerifyProofSealCommand.layer,
  ProcessFilesCommand.layer,
  ShareOutputCommand.layer,
  SaveOutputCommand.layer,
  LoadHistoryCommand.layer,
  DeleteHistoryEntryCommand.layer,
  DeleteHistoryEntriesCommand.layer,
  ShareHistoryEntryCommand.layer,
  ShareHistoryEntriesCommand.layer,
  SaveHistoryEntryCommand.layer,
  ClearCacheCommand.layer,
  LoadHomeDefaultsCommand.layer,
  PickDropzoneDocumentsCommand.layer,
  PickDropzoneGalleryCommand.layer,
  PickForToolCommand.layer,
  LoadSettingsCommand.layer,
  SaveSettingsCommand.layer,
  PickSaveDirectoryCommand.layer,
  ResetSaveDirectoryCommand.layer,
  SetThemeCommand.layer,
  ClearTempCacheCommand.layer,
  ClearSavedOutputsCommand.layer,
  SignInGoogleCommand.layer,
  SignInGithubCommand.layer,
  SignOutCommand.layer,
  PurgeAllDataCommand.layer,
  LoadUCamDefaultsCommand.layer,
  CaptureCameraScanCommand.layer,
  ImportScanPhotosCommand.layer,
  EnhanceScanPageCommand.layer,
  ApplyPresetToAllPagesCommand.layer,
  ExportScannedPdfCommand.layer,
  ShareExportedPdfCommand.layer,
  PickUCamSaveDirectoryCommand.layer,
  ResetUCamSaveDirectoryCommand.layer,
  OpenScansInWorkspaceCommand.layer,
).pipe(Layer.provide(BaseServicesLayer));

export function useActiveTheme(): AppTheme {
  const themeId = useSyncExternalStore(
    subscribeTheme,
    getCurrentThemeId,
    getCurrentThemeId,
  );
  return getTheme(themeId);
}

export const AppLayer = Layer.mergeAll(BaseServicesLayer, CommandsLayer);

export type AppServices = Layer.Success<typeof AppLayer>;
export type AppRuntime = ManagedRuntime.ManagedRuntime<AppServices, never>;

const RuntimeContext = createContext<AppRuntime | null>(null);

export function EffectUiProvider({
  children,
}: {
  readonly children: React.ReactNode;
}) {
  const [runtime] = useState<AppRuntime>(() => ManagedRuntime.make(AppLayer));

  useEffect(() => {
    return () => {
      void runtime.dispose();
    };
  }, [runtime]);

  return (
    <RuntimeContext.Provider value={runtime}>
      {children}
    </RuntimeContext.Provider>
  );
}

export function useAppRuntime(): AppRuntime {
  const runtime = useContext(RuntimeContext);
  if (runtime === null) {
    throw new Error("useAppRuntime must be used inside EffectUiProvider");
  }
  return runtime;
}

export function EffectNativeMount<
  Name extends string,
  Props,
  Model,
  Msg,
  Events,
  R extends AppServices,
  L = unknown,
>({
  component,
  props,
  onEmit,
}: {
  readonly component: Component.Members<
    Name,
    Props,
    Model,
    Msg,
    Events,
    R,
    Native.Elements,
    L
  >;
  readonly props: Component.PropsInput<Props>;
  readonly onEmit?: ((event: Events) => void) | undefined;
}) {
  const runtime = useAppRuntime();
  const activeTheme = useActiveTheme();
  const [treeState, setTreeState] = useState<{
    readonly root: BridgeNode | null;
    readonly revision: number;
  }>({ root: null, revision: 0 });
  const onEmitRef = useRef(onEmit);

  useEffect(() => {
    onEmitRef.current = onEmit;
  }, [onEmit]);

  useEffect(() => {
    let active = true;
    let rootNode: BridgeNode | null = null;
    const host = createBridgeHost(() => {
      if (active) {
        setTreeState((prev) => ({
          root: rootNode,
          revision: prev.revision + 1,
        }));
      }
    });
    const container = host.createElement("root", {});
    rootNode = container;

    const scope = Effect.runSync(Scope.make());
    const mountProgram = Renderer.mount(
      component,
      props,
      container,
      {
        onEmit: (event: Events) => {
          onEmitRef.current?.(event);
        },
      },
    ).pipe(
      Effect.provide(Renderer.layer(host)),
      Scope.provide(scope),
    ) as Effect.Effect<Renderer.Root<Model, Msg, Props>, never, AppServices>;

    const fiber = runtime.runFork(mountProgram);

    return () => {
      active = false;
      void runtime.runPromise(
        Fiber.interrupt(fiber).pipe(
          Effect.andThen(Scope.close(scope, Exit.void)),
        ),
      );
    };
  }, [component, props, runtime]);

  if (!treeState.root) {
    return null;
  }
  const prevTheme = getTheme(getPreviousThemeId());
  return (
    <>
      {treeState.root.children.map((child) =>
        renderBridgeNode(child, activeTheme, prevTheme),
      )}
    </>
  );
}
