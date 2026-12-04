import { describe, expect, it, vi } from "vitest";

const fileStore = new Map<string, string>();

vi.mock("expo-file-system", () => ({
  Directory: class {
    readonly uri: string;
    exists = true;
    constructor(...parts: unknown[]) {
      this.uri = parts.map((p) => String(p)).join("/");
    }
    create() {
      this.exists = true;
    }
    list() {
      return [];
    }
  },
  File: class {
    readonly uri: string;
    constructor(...parts: unknown[]) {
      this.uri = parts
        .map((p) =>
          typeof p === "string"
            ? p
            : typeof p === "object" && p !== null && "uri" in p
              ? String((p as { uri: string }).uri)
              : "",
        )
        .filter((s) => s.length > 0)
        .join("/");
    }
    get exists() {
      return fileStore.has(this.uri);
    }
    textSync() {
      return fileStore.get(this.uri) ?? "";
    }
    write(content: string) {
      fileStore.set(this.uri, content);
    }
    copy(target: { uri: string }) {
      fileStore.set(target.uri, fileStore.get(this.uri) ?? "");
    }
    delete() {
      fileStore.delete(this.uri);
    }
  },
  Paths: {
    document: "file:///docs",
  },
}));

vi.mock("expo-image-picker", () => ({
  launchImageLibraryAsync: vi.fn(async () => ({ canceled: true, assets: [] })),
}));

import {
  closeAvatarPicker,
  getGuestProfileState,
  normalizeGuestDisplayName,
  openAvatarPicker,
  resetGuestProfileForTest,
  setGuestDisplayName,
  setGuestPresetAvatar,
} from "../src/core/storage/guestProfile";
import {
  dismissSupportMilestoneModal,
  getSupportMilestoneState,
  recordSuccessfulConversion,
  resetSupportMilestonesForTest,
  shouldTriggerSupportMilestone,
} from "../src/core/storage/supportMilestone";

describe("supportMilestone (every 5 conversions)", () => {
  it("evaluates milestone predicate with deduplication", () => {
    expect(shouldTriggerSupportMilestone(0, 0)).toBe(false);
    expect(shouldTriggerSupportMilestone(4, 0)).toBe(false);
    expect(shouldTriggerSupportMilestone(5, 0)).toBe(true);
    expect(shouldTriggerSupportMilestone(5, 5)).toBe(false);
    expect(shouldTriggerSupportMilestone(10, 5)).toBe(true);
    expect(shouldTriggerSupportMilestone(15, 10)).toBe(true);
  });

  it("opens support modal on 5th and 10th conversions without re-triggering in between", () => {
    fileStore.clear();
    resetSupportMilestonesForTest();

    for (let i = 1; i <= 4; i += 1) {
      const s = recordSuccessfulConversion();
      expect(s.successfulConversionsCount).toBe(i);
      expect(s.modalVisible).toBe(false);
    }

    const fifth = recordSuccessfulConversion();
    expect(fifth.successfulConversionsCount).toBe(5);
    expect(fifth.lastPromptedMilestone).toBe(5);
    expect(fifth.modalVisible).toBe(true);
    expect(fifth.modalCount).toBe(5);

    dismissSupportMilestoneModal();
    expect(getSupportMilestoneState().modalVisible).toBe(false);

    for (let i = 6; i <= 9; i += 1) {
      const s = recordSuccessfulConversion();
      expect(s.modalVisible).toBe(false);
    }

    const tenth = recordSuccessfulConversion();
    expect(tenth.successfulConversionsCount).toBe(10);
    expect(tenth.lastPromptedMilestone).toBe(10);
    expect(tenth.modalVisible).toBe(true);
    expect(tenth.modalCount).toBe(10);
  });
});

describe("guestProfile & avatar selection", () => {
  it("normalizes display name, switches preset avatars, and toggles picker", () => {
    fileStore.clear();
    resetGuestProfileForTest();

    expect(normalizeGuestDisplayName("   ")).toBe("Guest");
    expect(normalizeGuestDisplayName("  Alex  ")).toBe("Alex");

    setGuestDisplayName("Niam");
    expect(getGuestProfileState().displayName).toBe("Niam");

    setGuestPresetAvatar("cyber-shield");
    expect(getGuestProfileState().avatar).toEqual({
      kind: "preset",
      presetId: "cyber-shield",
    });

    openAvatarPicker();
    expect(getGuestProfileState().pickerVisible).toBe(true);
    closeAvatarPicker();
    expect(getGuestProfileState().pickerVisible).toBe(false);
  });
});
