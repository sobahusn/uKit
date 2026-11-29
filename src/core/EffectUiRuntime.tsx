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
import { SafeAreaView } from "react-native-safe-area-context";
import type { UkitIconName } from "../components/ui/Icon";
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
import { type AppTheme, getTheme } from "../theme/themes";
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
};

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
