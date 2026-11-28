import React from "react";
import { EffectNativeMount } from "../../core/EffectUiRuntime";
import { SettingsComponent } from "../../features/settings/Settings.view";

const EMPTY_PROPS = {} as const;

export default function SettingsTabScreen() {
  return (
    <EffectNativeMount component={SettingsComponent} props={EMPTY_PROPS} />
  );
}
