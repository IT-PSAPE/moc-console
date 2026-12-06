import type { UserWithRole } from "@/data/fetch-users"
import { DividedList } from "@moc/ui/components/display/divided-list"
import { ListColumnHeaders } from "@moc/ui/components/display/list-column-headers"
import { EmptyState } from "@moc/ui/components/feedback/empty-state"
import type { Role } from "@moc/types/requests/assignee"
import { UsersThree as Group } from '@moc/ui/icons'
import { memberTypeColumnClass, roleColumnClass } from "./member-columns"
import { UserCard } from "./user-card"

type UsersListProps = {
  users: UserWithRole[]
  isFiltered: boolean
  roles: Role[]
  canManage: boolean
  onRoleChange: (userId: string, roleId: string) => void
}

export function UsersList({ users, isFiltered, roles, canManage, onRoleChange }: UsersListProps) {
  function renderUser(user: UserWithRole) {
    return <UserCard key={user.id} user={user} roles={roles} canManage={canManage} onRoleChange={onRoleChange} />
  }

  if (users.length === 0) {
    return <EmptyState icon={<Group />} title={isFiltered ? "No members match your search" : "No members yet"} />
  }

  return (
    <DividedList>
      <ListColumnHeaders>
        <ListColumnHeaders.Column className="flex-1 pl-11">Name</ListColumnHeaders.Column>
        <ListColumnHeaders.Column className={roleColumnClass}>Role</ListColumnHeaders.Column>
        <ListColumnHeaders.Column className={memberTypeColumnClass}>Member type</ListColumnHeaders.Column>
      </ListColumnHeaders>
      {users.map(renderUser)}
    </DividedList>
  )
}
