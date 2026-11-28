import { useRouter } from "expo-router";
import React from "react";
import { useEffectComponent } from "../core/EffectUiRuntime";
import { HistoryComponent } from "../features/history/History.update";
import { HistoryView } from "../features/history/History.view";

const EMPTY_PROPS = {} as const;

export default function HistoryScreen() {
  const router = useRouter();
  const { model, send } = useEffectComponent(HistoryComponent, EMPTY_PROPS);

  return (
    <HistoryView
      model={model}
      send={send}
      onBack={() => router.back()}
    />
  );
}
