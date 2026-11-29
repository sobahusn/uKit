import React from "react";
import { EffectNativeMount } from "../../core/EffectUiRuntime";
import { UShareComponent } from "../../features/ushare/UShare.view";

const EMPTY_PROPS = {} as const;

export default function UShareTabScreen() {
  return <EffectNativeMount component={UShareComponent} props={EMPTY_PROPS} />;
}
