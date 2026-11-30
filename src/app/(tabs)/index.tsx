import { useRouter } from "expo-router";
import React, { useCallback } from "react";
import { EffectNativeMount } from "../../core/EffectUiRuntime";
import type { HomeEventsType } from "../../features/home/Home.schema";
import { HomeComponent } from "../../features/home/Home.view";

const EMPTY_PROPS = {} as const;

export default function HomeTabScreen() {
  const router = useRouter();
  const handleEmit = useCallback(
    (event: HomeEventsType) => {
      if (event._tag === "RequestedOpenSettings") {
        router.navigate("/settings");
      } else if (event._tag === "RequestedOpenUShare") {
        router.push("/(tabs)/ushare");
      }
    },
    [router],
  );

  return (
    <EffectNativeMount
      component={HomeComponent}
      props={EMPTY_PROPS}
      onEmit={handleEmit}
    />
  );
}
