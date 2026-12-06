export function formatAssigneeCount(count: number): string {
  return count === 1 ? "1 assignee" : `${count} assignees`;
}
