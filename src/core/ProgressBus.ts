import { Effect, Queue, Stream } from "effect";
import { Atom, AtomRegistry } from "effect/reactivity";

export interface WorkspaceProgressEvent {
  readonly progress: number; // 0..1
}

export const workspaceProcessProgressAtom = Atom.make<number>(0);
export const workspaceProgressRegistry = AtomRegistry.make();

const progressListeners = new Set<(event: WorkspaceProgressEvent) => void>();

export const workspaceProgressUpdatesStream: Stream.Stream<WorkspaceProgressEvent> =
  Stream.callback<WorkspaceProgressEvent>((queue) =>
    Effect.sync(() => {
      const listener = (event: WorkspaceProgressEvent) => {
        Queue.offerUnsafe(queue, event);
      };
      progressListeners.add(listener);
      return Effect.sync(() => {
        progressListeners.delete(listener);
      });
    }),
  );

export function resetWorkspaceProgress(): void {
  workspaceProgressRegistry.set(workspaceProcessProgressAtom, 0);
  for (const listener of progressListeners) {
    listener({ progress: 0 });
  }
}

export function publishWorkspaceProgress(progress: number): void {
  const clamped = Math.max(0, Math.min(1, progress));
  const current = workspaceProgressRegistry.get(workspaceProcessProgressAtom);
  const monotonic = Math.max(current, clamped);
  workspaceProgressRegistry.set(workspaceProcessProgressAtom, monotonic);
  for (const listener of progressListeners) {
    listener({ progress: monotonic });
  }
}
