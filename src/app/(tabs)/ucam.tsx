import { useRouter } from "expo-router";
import React, { useCallback } from "react";
import { EffectNativeMount } from "../../core/EffectUiRuntime";
import type { UCamEventsType } from "../../features/ucam/UCam.schema";
import { UCamComponent } from "../../features/ucam/UCam.view";

const EMPTY_PROPS = {} as const;

export default function UCamTabScreen() {
  const router = useRouter();
  const handleEmit = useCallback(
    (event: UCamEventsType) => {
      if (event._tag === "RequestedOpenWorkspace") {
        router.navigate("/");
      }
    },
    [router],
  );

  return (
    <EffectNativeMount
      component={UCamComponent}
      props={EMPTY_PROPS}
      onEmit={handleEmit}
    />
  );
}
