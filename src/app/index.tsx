import { useRouter } from "expo-router";
import React from "react";
import { useEffectComponent } from "../core/EffectUiRuntime";
import { WorkspaceComponent } from "../features/workspace/Workspace.update";
import { WorkspaceView } from "../features/workspace/Workspace.view";

const EMPTY_PROPS = {} as const;

export default function WorkspaceScreen() {
  const router = useRouter();
  const { model, send } = useEffectComponent(WorkspaceComponent, EMPTY_PROPS);

  return (
    <WorkspaceView
      model={model}
      send={send}
      onOpenHistory={() => router.push("/history")}
    />
  );
}
