import { Atom, AtomRegistry } from "effect/reactivity";
import { File, Paths } from "expo-file-system";

export const TRAKTEER_SUPPORT_URL = "https://trakteer.id/sobahusn";
export const SOCIABUZZ_SUPPORT_URL = "https://sociabuzz.com/sobahusn/tribe";
export const SUPPORT_MILESTONE_INTERVAL = 5;

const MILESTONE_FILE_NAME = "ukit-support-milestones.json";

export interface SupportMilestoneState {
  readonly successfulConversionsCount: number;
  readonly lastPromptedMilestone: number;
  readonly modalVisible: boolean;
  readonly modalCount: number;
}

export const successfulConversionsCountAtom = Atom.make<number>(0);
export const lastPromptedMilestoneAtom = Atom.make<number>(0);
export const supportModalVisibleAtom = Atom.make<boolean>(false);
const milestoneRegistry = AtomRegistry.make();

let currentMilestoneState: SupportMilestoneState = {
  successfulConversionsCount: 0,
  lastPromptedMilestone: 0,
  modalVisible: false,
  modalCount: 0,
};

let hydrated = false;
const listeners = new Set<() => void>();

function notify(): void {
  for (const listener of listeners) {
    listener();
  }
}

function getMilestoneFile(): File {
  return new File(Paths.document, MILESTONE_FILE_NAME);
}

/**
 * Pure predicate checking whether a conversion count hits a new multiple-of-5 milestone.
 */
export function shouldTriggerSupportMilestone(
  count: number,
  lastPromptedMilestone: number,
): boolean {
  return (
    count > 0 &&
    count % SUPPORT_MILESTONE_INTERVAL === 0 &&
    count > lastPromptedMilestone
  );
}

function readPersistedMilestone(): {
  readonly count: number;
  readonly lastPrompted: number;
} {
  try {
    const file = getMilestoneFile();
    if (!file.exists) {
      return { count: 0, lastPrompted: 0 };
    }
    const raw = file.textSync();
    const parsed = JSON.parse(raw) as {
      readonly count?: unknown;
      readonly lastPrompted?: unknown;
    };
    const count =
      typeof parsed.count === "number" && Number.isFinite(parsed.count)
        ? Math.max(0, Math.floor(parsed.count))
        : 0;
    const lastPrompted =
      typeof parsed.lastPrompted === "number" &&
      Number.isFinite(parsed.lastPrompted)
        ? Math.max(0, Math.floor(parsed.lastPrompted))
        : 0;
    return { count, lastPrompted };
  } catch {
    return { count: 0, lastPrompted: 0 };
  }
}

function writePersistedMilestone(count: number, lastPrompted: number): void {
  try {
    getMilestoneFile().write(JSON.stringify({ count, lastPrompted }));
  } catch {
    // Ignore persistence errors in restricted test/web environments
  }
}

export function hydrateSupportMilestones(): void {
  if (hydrated) {
    return;
  }
  hydrated = true;
  const persisted = readPersistedMilestone();
  milestoneRegistry.set(successfulConversionsCountAtom, persisted.count);
  milestoneRegistry.set(lastPromptedMilestoneAtom, persisted.lastPrompted);
  currentMilestoneState = {
    ...currentMilestoneState,
    successfulConversionsCount: persisted.count,
    lastPromptedMilestone: persisted.lastPrompted,
  };
  notify();
}

export function getSupportMilestoneState(): SupportMilestoneState {
  return currentMilestoneState;
}

export function subscribeSupportMilestoneState(
  listener: () => void,
): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/**
 * Increments the persisted offline conversion counter and triggers the
 * polite support modal every 5th successful conversion.
 */
export function recordSuccessfulConversion(): SupportMilestoneState {
  if (!hydrated) {
    hydrateSupportMilestones();
  }
  const nextCount = currentMilestoneState.successfulConversionsCount + 1;
  const shouldPrompt = shouldTriggerSupportMilestone(
    nextCount,
    currentMilestoneState.lastPromptedMilestone,
  );
  const nextLastPrompted = shouldPrompt
    ? nextCount
    : currentMilestoneState.lastPromptedMilestone;

  milestoneRegistry.set(successfulConversionsCountAtom, nextCount);
  milestoneRegistry.set(lastPromptedMilestoneAtom, nextLastPrompted);
  if (shouldPrompt) {
    milestoneRegistry.set(supportModalVisibleAtom, true);
  }
  writePersistedMilestone(nextCount, nextLastPrompted);

  currentMilestoneState = {
    successfulConversionsCount: nextCount,
    lastPromptedMilestone: nextLastPrompted,
    modalVisible: shouldPrompt ? true : currentMilestoneState.modalVisible,
    modalCount: shouldPrompt ? nextCount : currentMilestoneState.modalCount,
  };
  notify();
  return currentMilestoneState;
}

export function dismissSupportMilestoneModal(): void {
  milestoneRegistry.set(supportModalVisibleAtom, false);
  currentMilestoneState = {
    ...currentMilestoneState,
    modalVisible: false,
  };
  notify();
}

export function resetSupportMilestonesForTest(): void {
  hydrated = true;
  milestoneRegistry.set(successfulConversionsCountAtom, 0);
  milestoneRegistry.set(lastPromptedMilestoneAtom, 0);
  milestoneRegistry.set(supportModalVisibleAtom, false);
  currentMilestoneState = {
    successfulConversionsCount: 0,
    lastPromptedMilestone: 0,
    modalVisible: false,
    modalCount: 0,
  };
}
