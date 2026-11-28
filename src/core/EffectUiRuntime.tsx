import { type Component, Renderer } from "@effect/ui";
import { Effect, Exit, Fiber, Layer, ManagedRuntime, Scope } from "effect";
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { EnginesLive } from "./EnginesLayer";
import { FileSystemLive } from "./FileSystemLayer";
import { HistoryLive } from "./HistoryLayer";
import { PickerLive } from "./PickerLayer";
import {
  ClearCacheCommand,
  DeleteHistoryEntryCommand,
  LoadHistoryCommand,
  ShareHistoryEntryCommand,
} from "../features/history/History.commands";
import {
  PickDocumentsCommand,
  PickImagesCommand,
  ProcessFilesCommand,
  SaveOutputCommand,
  ShareOutputCommand,
} from "../features/workspace/Workspace.commands";

interface StateNode {
  readonly _tag: "Element" | "Text";
  parent?: StateNode | undefined;
  readonly children: StateNode[];
}

function createStateHost(onCommit: () => void): Renderer.Host<StateNode> {
  return {
    createElement: () => ({ _tag: "Element", children: [] }),
    createText: () => ({ _tag: "Text", children: [] }),
    setText: () => {},
    setAttr: () => {},
    setProp: () => {},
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
    setEvents: () => {},
    elements: "any",
    controlled: new Set<string>(),
    runsMounts: false,
    commit: onCommit,
  };
}

const ServicesLayer = Layer.mergeAll(
  FileSystemLive,
  PickerLive,
  EnginesLive.pipe(Layer.provide(FileSystemLive)),
  HistoryLive.pipe(Layer.provide(FileSystemLive)),
);

const CommandsLayer = Layer.mergeAll(
  PickDocumentsCommand.layer,
  PickImagesCommand.layer,
  ProcessFilesCommand.layer,
  ShareOutputCommand.layer,
  SaveOutputCommand.layer,
  LoadHistoryCommand.layer,
  DeleteHistoryEntryCommand.layer,
  ShareHistoryEntryCommand.layer,
  ClearCacheCommand.layer,
).pipe(Layer.provide(ServicesLayer));

export const AppLayer = Layer.mergeAll(ServicesLayer, CommandsLayer);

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

export function useEffectComponent<
  Name extends string,
  Props,
  Model,
  Msg,
  Events,
  R extends AppServices,
>(
  component: Component.Members<Name, Props, Model, Msg, Events, R, any, any>,
  props: Props,
): {
  readonly model: Model;
  readonly send: (message: Msg) => void;
} {
  const runtime = useAppRuntime();
  const rootRef = useRef<Renderer.Root<Model, Msg, Props> | null>(null);

  const [model, setModel] = useState<Model>(
    () => component.init(props).model,
  );

  useEffect(() => {
    let active = true;
    const container: StateNode = { _tag: "Element", children: [] };
    const host = createStateHost(() => {
      if (!active) return;
      const current = rootRef.current?.model();
      if (current !== undefined) {
        setModel(current);
      }
    });

    const scope = Effect.runSync(Scope.make());
    const mountProgram = Renderer.mount(component as any, props as any, container).pipe(
      Effect.provide(Renderer.layer(host)),
      Scope.provide(scope),
    ) as Effect.Effect<Renderer.Root<Model, Msg, Props>, never, AppServices>;

    const fiber = runtime.runFork(
      mountProgram.pipe(
        Effect.tap((mounted) =>
          Effect.sync(() => {
            if (!active) return;
            rootRef.current = mounted;
            const current = mounted.model();
            if (current !== undefined) {
              setModel(current);
            }
          }),
        ),
      ),
    );

    return () => {
      active = false;
      rootRef.current = null;
      void runtime.runPromise(
        Fiber.interrupt(fiber).pipe(
          Effect.andThen(Scope.close(scope, Exit.void)),
        ),
      );
    };
  }, [component, runtime, props]);

  const send = useCallback((message: Msg) => {
    rootRef.current?.send(message);
  }, []);

  return { model, send };
}
