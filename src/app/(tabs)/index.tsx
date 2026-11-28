import React from "react";
import { EffectNativeMount } from "../../core/EffectUiRuntime";
import { HomeComponent } from "../../features/home/Home.view";

const EMPTY_PROPS = {} as const;

export default function HomeTabScreen() {
  return <EffectNativeMount component={HomeComponent} props={EMPTY_PROPS} />;
}
