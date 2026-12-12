import { useState, type ChangeEvent } from "react";
import type { ResolvedAssignee } from "@/data/fetch-assignees";
import type { User } from "@moc/types/requests";
import { useMembers } from "./use-members";

export type PreferredMembers = { label: string; members: ResolvedAssignee[] };
type MemberGroup = { label: string; members: User[] };

type UseMemberPickerOptions = {
  preferred?: PreferredMembers;
  assignees: ResolvedAssignee[];
  onAdd?: (member: ResolvedAssignee) => void;
};

function memberMatchesSearch(member: Pick<User, "name" | "surname">, search: string) {
  return `${member.name} ${member.surname}`.toLowerCase().includes(search.toLowerCase());
}

export function useMemberPicker({ assignees, onAdd, preferred }: UseMemberPickerOptions) {
  const { members, isLoading, isFetching, error, retry } = useMembers(Boolean(onAdd));
  const [search, setSearch] = useState("");
  const assignedIds = new Set(assignees.map((assignee) => assignee.id));
  const assignedFiltered = onAdd ? assignees.filter((assignee) => memberMatchesSearch(assignee, search)) : assignees;
  const available = onAdd ? members.filter((member) => !assignedIds.has(member.id) && memberMatchesSearch(member, search)) : [];
  const preferredIds = new Set(preferred?.members.map(member => member.id));
  const first = available.filter(member => preferredIds.has(member.id));
  const others = available.filter(member => !preferredIds.has(member.id));
  const groups: MemberGroup[] = [];
  if (preferred && first.length) groups.push({ label: preferred.label, members: first });
  const otherLabel = preferredIds.size ? "Other members" : assignedFiltered.length ? "Available" : "Members";
  if (others.length) groups.push({ label: otherLabel, members: others });
  const isEmpty = assignedFiltered.length === 0 && available.length === 0 && (!onAdd || (!isLoading && !error));

  function selectMember(user: User) {
    if (!onAdd) return;
    onAdd(user);
    setSearch("");
  }

  function changeSearch(event: ChangeEvent<HTMLInputElement>) {
    setSearch(event.target.value);
  }

  return {
    state: { assignedFiltered, groups, isLoading, isFetching, error, isEmpty, search },
    actions: { changeSearch, selectMember, retry },
  };
}
