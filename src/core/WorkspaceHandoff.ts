import { Effect, Queue, Stream } from "effect";
import type { WorkspaceFile } from "../features/workspace/Workspace.schema";
import type { UkitActionId } from "../utils/mimeDetector";

export interface WorkspaceHandoffPayload {
  readonly id: string;
  readonly files: readonly WorkspaceFile[];
  readonly preselectedAction: UkitActionId | null;
}

let pendingHandoff: WorkspaceHandoffPayload | null = null;
const handoffListeners = new Set<(payload: WorkspaceHandoffPayload) => void>();

export function publishWorkspaceHandoff(
  payload: WorkspaceHandoffPayload,
): void {
  pendingHandoff = payload;
  for (const listener of handoffListeners) {
    listener(payload);
  }
}

export function consumePendingWorkspaceHandoff(): WorkspaceHandoffPayload | null {
  const current = pendingHandoff;
  pendingHandoff = null;
  return current;
}

export const workspaceHandoffStream: Stream.Stream<WorkspaceHandoffPayload> =
  Stream.callback<WorkspaceHandoffPayload>((queue) =>
    Effect.sync(() => {
      const listener = (payload: WorkspaceHandoffPayload) => {
        Queue.offerUnsafe(queue, payload);
      };
      handoffListeners.add(listener);
      return Effect.sync(() => {
        handoffListeners.delete(listener);
      });
    }),
  );
