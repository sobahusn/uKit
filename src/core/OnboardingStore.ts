import { Atom, AtomRegistry } from "effect/reactivity";
import { File, Paths } from "expo-file-system";

export type AppBootPhase = "loading" | "welcome" | "ready";

export interface OnboardingState {
  readonly bootPhase: AppBootPhase;
  readonly hasCompletedOnboarding: boolean;
  readonly activeSlide: number;
}

const ONBOARDING_FILE_NAME = "ukit-onboarding.json";

export const hasCompletedOnboardingAtom = Atom.make<boolean>(false);
const onboardingRegistry = AtomRegistry.make();

let currentState: OnboardingState = {
  bootPhase: "loading",
  hasCompletedOnboarding: false,
  activeSlide: 0,
};

let hydrationStarted = false;
const listeners = new Set<() => void>();

function notify(): void {
  for (const listener of listeners) {
    listener();
  }
}

function getOnboardingFile(): File {
  return new File(Paths.document, ONBOARDING_FILE_NAME);
}

export function getOnboardingState(): OnboardingState {
  return currentState;
}

export function subscribeOnboardingState(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function setOnboardingSlide(index: number): void {
  const clamped = Math.max(0, Math.min(2, index));
  if (currentState.activeSlide === clamped) {
    return;
  }
  currentState = {
    ...currentState,
    activeSlide: clamped,
  };
  notify();
}

export function readOnboardingFlagSync(): boolean {
  try {
    const file = getOnboardingFile();
    if (!file.exists) {
      return false;
    }
    const raw = file.textSync();
    const parsed = JSON.parse(raw) as { readonly completed?: unknown };
    return parsed.completed === true;
  } catch {
    return false;
  }
}

export function writeOnboardingFlagSync(completed: boolean): void {
  try {
    const file = getOnboardingFile();
    file.write(JSON.stringify({ completed }));
  } catch {
    // Ignore disk persistence errors on restricted test/web environments
  }
}

export function completeOnboarding(): void {
  onboardingRegistry.set(hasCompletedOnboardingAtom, true);
  writeOnboardingFlagSync(true);
  currentState = {
    bootPhase: "ready",
    hasCompletedOnboarding: true,
    activeSlide: 0,
  };
  notify();
}

export function replayOnboarding(): void {
  currentState = {
    ...currentState,
    bootPhase: "welcome",
    activeSlide: 0,
  };
  notify();
}

export function markBootHydrated(hasCompleted: boolean): void {
  onboardingRegistry.set(hasCompletedOnboardingAtom, hasCompleted);
  currentState = {
    bootPhase: hasCompleted ? "ready" : "welcome",
    hasCompletedOnboarding: hasCompleted,
    activeSlide: 0,
  };
  notify();
}

export function ensureAppBootHydrated(
  loadInitialSettings: () => Promise<void>,
  hideSplash: () => Promise<void>,
): void {
  if (hydrationStarted) {
    return;
  }
  hydrationStarted = true;

  const startedAt = Date.now();
  const completed = readOnboardingFlagSync();
  onboardingRegistry.set(hasCompletedOnboardingAtom, completed);

  void (async () => {
    try {
      await loadInitialSettings();
    } catch {
      // Fall back to default theme/settings if disk read fails
    }

    try {
      await hideSplash();
    } catch {
      // Ignore if splash screen was already hidden
    }

    const elapsed = Date.now() - startedAt;
    const minDisplayMs = 450;
    if (elapsed < minDisplayMs) {
      await new Promise<void>((resolve) =>
        setTimeout(resolve, minDisplayMs - elapsed),
      );
    }

    markBootHydrated(completed);
  })();
}
