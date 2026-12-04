import { Atom, AtomRegistry } from "effect/reactivity";
import { File, Paths } from "expo-file-system";

export type AppBootPhase = "loading" | "welcome" | "ready";

export interface OnboardingState {
  readonly bootPhase: AppBootPhase;
  readonly bootProgress: number;
  readonly hasCompletedOnboarding: boolean;
  readonly activeSlide: number;
}

const ONBOARDING_FILE_NAME = "ukit-onboarding.json";

export const hasCompletedOnboardingAtom = Atom.make<boolean>(false);
export const bootProgressAtom = Atom.make<number>(0);
const onboardingRegistry = AtomRegistry.make();

let currentState: OnboardingState = {
  bootPhase: "loading",
  bootProgress: 0.15,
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

/**
 * Maps startup progress (0..1) to the sequential TextMorph phrase.
 */
export function resolveLoadingPhrase(progress: number): string {
  const clamped = Math.max(0, Math.min(1, progress));
  if (clamped < 0.45) {
    return "Welcome to uKit";
  }
  if (clamped < 0.85) {
    return "100% Offline Workspace";
  }
  return "Preparing Tools...";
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

export function setBootProgress(progress: number): void {
  const clamped = Math.max(0, Math.min(1, progress));
  onboardingRegistry.set(bootProgressAtom, clamped);
  currentState = {
    ...currentState,
    bootProgress: clamped,
  };
  notify();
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
    bootProgress: 1,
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
  onboardingRegistry.set(bootProgressAtom, 1);
  currentState = {
    bootPhase: hasCompleted ? "ready" : "welcome",
    bootProgress: 1,
    hasCompletedOnboarding: hasCompleted,
    activeSlide: 0,
  };
  notify();
}

function waitMs(ms: number): Promise<void> {
  return new Promise<void>((resolve) => setTimeout(resolve, ms));
}

export function ensureAppBootHydrated(
  loadInitialSettings: () => Promise<void>,
  hideSplash: () => Promise<void>,
): void {
  if (hydrationStarted) {
    return;
  }
  hydrationStarted = true;

  const completed = readOnboardingFlagSync();
  onboardingRegistry.set(hasCompletedOnboardingAtom, completed);
  setBootProgress(0.2);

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

    await waitMs(420);
    setBootProgress(0.6);

    await waitMs(420);
    setBootProgress(0.92);

    await waitMs(280);
    setBootProgress(1);

    await waitMs(120);
    markBootHydrated(completed);
  })();
}
