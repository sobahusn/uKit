import { describe, expect, it, vi } from "vitest";

let storedOnboardingRaw: string | null = null;

vi.mock("expo-file-system", () => ({
  File: class {
    readonly exists: boolean;
    constructor() {
      this.exists = storedOnboardingRaw !== null;
    }
    textSync() {
      return storedOnboardingRaw ?? "";
    }
    write(content: string) {
      storedOnboardingRaw = content;
    }
  },
  Paths: {
    document: "file:///docs",
  },
}));

import {
  completeOnboarding,
  getOnboardingState,
  markBootHydrated,
  readOnboardingFlagSync,
  replayOnboarding,
  resolveLoadingPhrase,
  setOnboardingSlide,
} from "../src/core/OnboardingStore";

describe("OnboardingStore", () => {
  it("transitions from loading to welcome on first launch, persists completion, and supports replay", () => {
    storedOnboardingRaw = null;
    expect(readOnboardingFlagSync()).toBe(false);

    markBootHydrated(false);
    expect(getOnboardingState().bootPhase).toBe("welcome");
    expect(getOnboardingState().hasCompletedOnboarding).toBe(false);

    setOnboardingSlide(2);
    expect(getOnboardingState().activeSlide).toBe(2);

    completeOnboarding();
    expect(getOnboardingState().bootPhase).toBe("ready");
    expect(getOnboardingState().hasCompletedOnboarding).toBe(true);
    expect(readOnboardingFlagSync()).toBe(true);

    replayOnboarding();
    expect(getOnboardingState().bootPhase).toBe("welcome");
    expect(getOnboardingState().activeSlide).toBe(0);

    expect(resolveLoadingPhrase(0)).toBe("Welcome to uKit");
    expect(resolveLoadingPhrase(0.44)).toBe("Welcome to uKit");
    expect(resolveLoadingPhrase(0.45)).toBe("100% Offline Workspace");
    expect(resolveLoadingPhrase(0.84)).toBe("100% Offline Workspace");
    expect(resolveLoadingPhrase(0.85)).toBe("Preparing Tools...");
    expect(resolveLoadingPhrase(1)).toBe("Preparing Tools...");
  });
});
