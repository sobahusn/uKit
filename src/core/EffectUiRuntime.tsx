import { type Component, Renderer, type View as EffectView } from "@effect/ui";
import { Native } from "@effect/ui-native";
import { Effect, Exit, Fiber, Layer, ManagedRuntime, Scope } from "effect";
import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  Camera,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Crop,
  Download,
  FileArchive,
  FileCode2,
  FileImage,
  FilePlus2,
  FolderOpen,
  FolderUp,
  GripVertical,
  HardDrive,
  History,
  ImagePlus,
  Images,
  LayoutGrid,
  LogOut,
  Minimize2,
  Palette,
  Plus,
  QrCode,
  RefreshCw,
  RotateCw,
  ScanLine,
  Scissors,
  Settings,
  Share2,
  ShieldAlert,
  Stamp,
  Trash2,
  User,
  Wand2,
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
  Image as RNImage,
  Modal as RNModal,
  Pressable,
  ScrollView,
  Switch as RNSwitch,
  Text as RNText,
  TextInput as RNTextInput,
  View as RNView,
} from "react-native";
import Animated, {
  cancelAnimation,
  interpolateColor,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSequence,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import { SafeAreaView } from "react-native-safe-area-context";
import { BottomDrawerHost } from "../components/ui/BottomDrawer";
import { DraggableFileQueueHost } from "../components/ui/DraggableFileQueue";
import type { UkitIconName } from "../components/ui/Icon";
import { InteractiveImageCropperHost } from "../components/ui/InteractiveImageCropper";
import { PreviewViewerModalHost } from "../components/ui/PreviewViewerModal";
import type { SortableFileItem } from "../components/ui/SortableList";
import type { CropAspectOption, ImageCropRect } from "./EnginesLayer";
import {
  ClearCacheCommand,
  DeleteHistoryEntryCommand,
  LoadHistoryCommand,
  ShareHistoryEntryCommand,
} from "../features/history/History.commands";
import {
  LoadHomeDefaultsCommand,
  PickDropzoneDocumentsCommand,
  PickDropzoneGalleryCommand,
  PickForToolCommand,
} from "../features/home/Home.commands";
import {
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
  PickDocumentsCommand,
  PickImagesCommand,
  PickWorkspaceSaveDirectoryCommand,
  ProcessFilesCommand,
  ResetWorkspaceSaveDirectoryCommand,
  SaveOutputCommand,
  ShareOutputCommand,
} from "../features/workspace/Workspace.commands";
import { type AppTheme, getTheme, type ThemeId } from "../theme/themes";
import { AuthLive } from "./AuthLayer";
import { EnginesLive } from "./EnginesLayer";
import { FileSystemLive } from "./FileSystemLayer";
import { HistoryLive } from "./HistoryLayer";
import { PickerLive } from "./PickerLayer";
import {
  getCurrentThemeId,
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
  handlers: Readonly<Record<string, EffectView.Handler<unknown, any>>>;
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
    createElement: (tag) => ({
      id: nextId++,
      _tag: "Element",
      tag,
      text: "",
      props: {},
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

const ICON_MAP: Readonly<Record<UkitIconName, React.ComponentType<any>>> = {
  LayoutGrid,
  ScanLine,
  Camera,
  Wand2,
  ChevronLeft,
  ChevronRight,
  ArrowRight,
  History,
  Settings,
  WifiOff,
  FilePlus2,
  Scissors,
  RotateCw,
  Stamp,
  FileImage,
  Images,
  Minimize2,
  RefreshCw,
  Crop,
  ShieldAlert,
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
  X,
  Check,
  CheckCircle2,
  ArrowUp,
  ArrowDown,
  Plus,
  HardDrive,
  ZoomIn,
};

function AnimatedSavedPillView({
  savedRevision,
  isSaving,
  label,
  backgroundColor,
  foregroundColor,
}: {
  readonly savedRevision: number;
  readonly isSaving: boolean;
  readonly label: string;
  readonly backgroundColor: string;
  readonly foregroundColor: string;
}) {
  const opacity = useSharedValue(0);
  const translateY = useSharedValue(-6);

  useEffect(() => {
    cancelAnimation(opacity);
    cancelAnimation(translateY);

    if (isSaving) {
      opacity.value = withTiming(1, { duration: 140 });
      translateY.value = withSpring(0, { damping: 18, stiffness: 240 });
      return;
    }

    if (savedRevision > 0) {
      opacity.value = withSequence(
        withTiming(1, { duration: 180 }),
        withDelay(1500, withTiming(0, { duration: 280 })),
      );
      translateY.value = withSequence(
        withSpring(0, { damping: 16, stiffness: 220 }),
        withDelay(1500, withTiming(-6, { duration: 280 })),
      );
    } else {
      opacity.value = 0;
      translateY.value = -6;
    }
  }, [savedRevision, isSaving, opacity, translateY]);

  const animatedStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [{ translateY: translateY.value }],
  }));

  return (
    <Animated.View
      pointerEvents="none"
      style={[
        {
          flexDirection: "row",
          alignItems: "center",
          gap: 5,
          paddingHorizontal: 10,
          paddingVertical: 5,
          borderRadius: 999,
          backgroundColor,
        },
        animatedStyle,
      ]}
    >
      <Check size={13} color={foregroundColor} strokeWidth={2.5} />
      <RNText
        style={{
          fontSize: 12,
          fontWeight: "600",
          color: foregroundColor,
        }}
      >
        {label}
      </RNText>
    </Animated.View>
  );
}

function AnimatedThemeCardView({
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
  const scale = useSharedValue(selected ? 1.02 : 1);

  useEffect(() => {
    scale.value = withSpring(selected ? 1.02 : 1, {
      damping: 16,
      stiffness: 240,
    });
  }, [selected, scale]);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  return (
    <Animated.View style={animatedStyle}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel}
        accessibilityState={{ selected }}
        onPress={onPress}
        style={({ pressed }) => [
          style as any,
          pressed ? { opacity: 0.85 } : null,
        ]}
      >
        {children}
      </Pressable>
    </Animated.View>
  );
}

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
    progress.value = withSpring(checked ? 1 : 0, {
      damping: 17,
      stiffness: 260,
    });
  }, [checked, progress]);

  const trackStyle = useAnimatedStyle(() => ({
    backgroundColor: interpolateColor(
      progress.value,
      [0, 1],
      [inactiveColor, activeColor],
    ),
    borderColor: interpolateColor(
      progress.value,
      [0, 1],
      [borderColor, activeColor],
    ),
  }));

  const thumbStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: 2 + progress.value * 20 }],
    backgroundColor: interpolateColor(
      progress.value,
      [0, 1],
      [thumbColor, thumbActiveColor],
    ),
  }));

  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ checked }}
      onPress={() => onToggle?.(!checked)}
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

function renderBridgeNode(node: BridgeNode): React.ReactNode {
  if (node._tag === "Text") {
    return node.text;
  }

  const { style, rest } = splitNativeProps(node.props);
  const children = node.children.map(renderBridgeNode);
  const dispatch = node.dispatch;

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
          style={style as any}
        />
      );
    }

    case "ukit-bottom-drawer": {
      const dismissHandler = node.handlers.dismiss;
      const toggleFullscreenHandler = node.handlers.toggleFullscreen;
      return (
        <BottomDrawerHost
          key={node.id}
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

    case "ukit-draggable-queue": {
      const reorderHandler = node.handlers.reorder;
      const removeHandler = node.handlers.remove;
      const items = Array.isArray(rest.items)
        ? (rest.items as readonly SortableFileItem[])
        : [];
      const queueTheme = getTheme(
        typeof rest.themeId === "string"
          ? (rest.themeId as ThemeId)
          : getCurrentThemeId(),
      );
      return (
        <DraggableFileQueueHost
          key={node.id}
          items={items}
          theme={queueTheme}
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

    case "ukit-saved-pill": {
      return (
        <AnimatedSavedPillView
          key={node.id}
          savedRevision={
            typeof rest.savedRevision === "number" ? rest.savedRevision : 0
          }
          isSaving={Boolean(rest.isSaving)}
          label={typeof rest.label === "string" ? rest.label : "Saved"}
          backgroundColor={
            typeof rest.backgroundColor === "string"
              ? rest.backgroundColor
              : "rgba(74, 222, 128, 0.14)"
          }
          foregroundColor={
            typeof rest.foregroundColor === "string"
              ? rest.foregroundColor
              : "#4ADE80"
          }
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

    case "text":
      return (
        <RNText
          key={node.id}
          style={style as any}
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
        </RNText>
      );

    case "input": {
      const inputHandler = node.handlers.input;
      const submitHandler = node.handlers.submit;
      return (
        <RNTextInput
          key={node.id}
          style={style as any}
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
          keyboardType={rest.keyboardType as any}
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
          trackColor={rest.trackColor as any}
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
      return (
        <ScrollView
          key={node.id}
          style={style as any}
          horizontal={Boolean(rest.horizontal)}
          contentContainerStyle={rest.contentContainerStyle as any}
          keyboardShouldPersistTaps="handled"
        >
          {children}
        </ScrollView>
      );

    case "safeArea":
      return (
        <SafeAreaView key={node.id} style={style as any}>
          {children}
        </SafeAreaView>
      );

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
      if (pressHandler && dispatch) {
        const hasHardShadow =
          typeof style.shadowOffset === "object" && style.shadowOffset !== null;
        return (
          <Pressable
            key={node.id}
            accessibilityRole={rest.role as any}
            accessibilityLabel={rest.accessibilityLabel as string | undefined}
            accessibilityState={rest.accessibilityState as any}
            onPress={() => dispatch("press", pressHandler, {})}
            style={({ pressed }) => [
              style as any,
              pressed &&
                (hasHardShadow
                  ? { transform: [{ translateX: 2 }, { translateY: 2 }], opacity: 0.92 }
                  : { opacity: 0.8 }),
            ]}
          >
            {children}
          </Pressable>
        );
      }
      return (
        <RNView
          key={node.id}
          style={style as any}
          accessibilityRole={rest.role as any}
          accessibilityLabel={rest.accessibilityLabel as string | undefined}
        >
          {children}
        </RNView>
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
  PickWorkspaceSaveDirectoryCommand.layer,
  ResetWorkspaceSaveDirectoryCommand.layer,
  InspectPdfPagesCommand.layer,
  InspectExifCommand.layer,
  InspectZipCommand.layer,
  ProcessFilesCommand.layer,
  ShareOutputCommand.layer,
  SaveOutputCommand.layer,
  LoadHistoryCommand.layer,
  DeleteHistoryEntryCommand.layer,
  ShareHistoryEntryCommand.layer,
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
>({
  component,
  props,
  onEmit,
}: {
  readonly component: Component.Members<Name, Props, Model, Msg, Events, R, any, any>;
  readonly props: Props;
  readonly onEmit?: ((event: Events) => void) | undefined;
}) {
  const runtime = useAppRuntime();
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
    const container = host.createElement("root");
    rootNode = container;

    const scope = Effect.runSync(Scope.make());
    const mountProgram = Renderer.mount(
      component as any,
      props as any,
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
  return <>{treeState.root.children.map(renderBridgeNode)}</>;
}
