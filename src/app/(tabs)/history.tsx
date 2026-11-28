import React from "react";
import { EffectNativeMount } from "../../core/EffectUiRuntime";
import { HistoryComponent } from "../../features/history/History.view";

const EMPTY_PROPS = {} as const;

export default function HistoryTabScreen() {
  return (
    <EffectNativeMount component={HistoryComponent} props={EMPTY_PROPS} />
  );
}
