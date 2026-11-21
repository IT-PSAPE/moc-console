import type { Role } from '@moc/types/requests/assignee'

const permissions = ['can_read', 'can_create', 'can_update', 'can_delete', 'can_manage_roles'] as const

/** True when the new role takes away anything the current role can do. */
export function isRoleDemotion(current: Role | null, next: Role | undefined): boolean {
  if (!current || !next) return false
  return permissions.some(permission => current[permission] && !next[permission])
}
