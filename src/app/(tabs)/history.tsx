import { useFocusEffect } from "expo-router";
import { useCallback } from "react";
import { EffectNativeMount } from "../../core/EffectUiRuntime";
import { refreshTempCacheMetrics } from "../../core/storage/cacheMetrics";
import { HistoryComponent } from "../../features/history/History.view";

const EMPTY_PROPS = {} as const;

export default function HistoryTabScreen() {
  useFocusEffect(
    useCallback(() => {
      refreshTempCacheMetrics();
    }, []),
  );

  return (
    <EffectNativeMount component={HistoryComponent} props={EMPTY_PROPS} />
  );
}
