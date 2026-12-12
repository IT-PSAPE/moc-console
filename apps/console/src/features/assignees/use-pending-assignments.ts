import { useCallback, useRef, useState } from "react";
import type { ResolvedAssignee } from "@/data/fetch-assignees";

export type AssignmentEdit = { kind: "add"; member: ResolvedAssignee } | { kind: "remove"; userId: string };
type PendingAssignment = { version: number; entityId: string; userId: string; edit: AssignmentEdit };

export function assignmentUserId(edit: AssignmentEdit): string {
  return edit.kind === "add" ? edit.member.id : edit.userId;
}

export function applyAssignment(assignees: ResolvedAssignee[], edit: AssignmentEdit): ResolvedAssignee[] {
  if (edit.kind === "remove") return assignees.filter(member => member.id !== edit.userId);
  return assignees.some(member => member.id === edit.member.id) ? assignees : [...assignees, edit.member];
}

// Layer in-flight edits over the latest confirmed members. Dropping one failed
// edit must not restore an old snapshot over another member's successful save.
export function usePendingAssignments(version: number) {
  const active = useRef(new Set<PendingAssignment>());
  const [pending, setPending] = useState<PendingAssignment[]>([]);

  const begin = useCallback((entityId: string, edit: AssignmentEdit): PendingAssignment | null => {
    const userId = assignmentUserId(edit);
    for (const entry of active.current) {
      if (entry.version === version && entry.entityId === entityId && entry.userId === userId) return null;
    }
    const entry = { version, entityId, userId, edit };
    active.current.add(entry);
    setPending([...active.current]);
    return entry;
  }, [version]);

  const finish = useCallback((entry: PendingAssignment): void => {
    active.current.delete(entry);
    setPending([...active.current]);
  }, []);

  return { pending: pending.filter(entry => entry.version === version), begin, finish };
}
