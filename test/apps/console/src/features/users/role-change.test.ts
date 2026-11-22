import { expect, test } from 'vitest'
import type { Role } from '@moc/types/requests/assignee'
import { isRoleDemotion, leastPrivilegedRole } from '../../../../../../apps/console/src/features/users/role-change'

const full: Role = { id: 'a', name: 'Admin', can_read: true, can_create: true, can_update: true, can_delete: true, can_manage_roles: true }
const editor: Role = { ...full, id: 'e', name: 'Editor', can_manage_roles: false }
const viewer: Role = { id: 'v', name: 'Viewer', can_read: true, can_create: false, can_update: false, can_delete: false, can_manage_roles: false }

test('losing any permission is a demotion', () => {
  expect(isRoleDemotion(full, editor)).toBe(true)
  expect(isRoleDemotion(editor, viewer)).toBe(true)
  expect(isRoleDemotion(full, viewer)).toBe(true)
})

test('keeping or gaining permissions, or unknown roles, are not demotions', () => {
  expect(isRoleDemotion(editor, full)).toBe(false)
  expect(isRoleDemotion(full, { ...full, id: 'copy' })).toBe(false)
  expect(isRoleDemotion(null, viewer)).toBe(false)
  expect(isRoleDemotion(full, undefined)).toBe(false)
})

test('the least privileged role has the fewest permissions regardless of order', () => {
  expect(leastPrivilegedRole([full, editor, viewer])?.id).toBe('v')
  expect(leastPrivilegedRole([viewer, editor, full])?.id).toBe('v')
  expect(leastPrivilegedRole([editor, full])?.id).toBe('e')
  expect(leastPrivilegedRole([])).toBeNull()
})
