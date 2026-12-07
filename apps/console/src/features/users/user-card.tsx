import type { UserWithRole } from "@/data/fetch-users"
import { ListItemCard } from "@moc/ui/components/display/list-item-card"
import { UserAvatar } from "@moc/ui/components/display/user-avatar"
import type { Role } from "@moc/types/requests/assignee"
import { Paragraph } from "@moc/ui/components/display/text"
import { Briefcase, Envelope } from '@moc/ui/icons'
import { UserRoleSelect } from "./user-role-select"
import { MemberColumn } from "./member-column"
import { useUserMemberType } from '@/features/users/use-user-member-type'
import { ManagedOptionPicker } from '@moc/ui/components/form/managed-option-picker'
import { memberTypeColumnClass, roleColumnClass } from './member-columns'

type UserCardProps = {
  user: UserWithRole
  roles: Role[]
  canManage: boolean
  onRoleChange: (userId: string, roleId: string) => void
}

export function UserCard({ user, roles, canManage, onRoleChange }: UserCardProps) {
  const memberType = useUserMemberType(user)

  function handleMemberTypeChange(type: typeof memberType.meta.types[number] | null): void {
    if (type) void memberType.actions.change(type.id)
  }

  function getMemberTypeKey(type: typeof memberType.meta.types[number]): string {
    return type.id
  }

  function getMemberTypeLabel(type: typeof memberType.meta.types[number]): string {
    return type.name
  }

  return (
    <ListItemCard.Root>
      <ListItemCard.Leading className="bg-transparent">
        <UserAvatar user={user} size="sm" />
      </ListItemCard.Leading>
      <ListItemCard.Content>
        <ListItemCard.Title>{user.name} {user.surname}</ListItemCard.Title>
        <ListItemCard.Meta>
          <ListItemCard.MetaItem icon={<Envelope />}>{user.email}</ListItemCard.MetaItem>
          {!memberType.meta.canEdit && <ListItemCard.MetaItem icon={<Briefcase />}>{memberType.meta.name}</ListItemCard.MetaItem>}
        </ListItemCard.Meta>
      </ListItemCard.Content>
      <ListItemCard.Trailing className="items-center">
        <MemberColumn label="Role" className={roleColumnClass}>
          {canManage
            ? <UserRoleSelect userId={user.id} userName={user.name} role={user.role} roles={roles} onChange={onRoleChange} />
            : <Paragraph.sm className="capitalize">{user.role?.name ?? "No role"}</Paragraph.sm>
          }
        </MemberColumn>
        {memberType.meta.canEdit
          ? <MemberColumn label="Member type" className={memberTypeColumnClass}>
              <ManagedOptionPicker.Root key={memberType.meta.workspaceId} options={memberType.meta.types} value={memberType.meta.selected?.id ?? null} onValueChange={handleMemberTypeChange} getOptionKey={getMemberTypeKey} getOptionLabel={getMemberTypeLabel} onCreate={memberType.actions.create} onRename={memberType.actions.rename} label={`Member type for ${user.name}`} placeholder="Choose member type">
                <ManagedOptionPicker.Field size="sm" className="w-full capitalize" />
                <ManagedOptionPicker.Content />
              </ManagedOptionPicker.Root>
            </MemberColumn>
          : <div aria-hidden="true" className={`${memberTypeColumnClass} landscape:hidden`} />
        }
      </ListItemCard.Trailing>
    </ListItemCard.Root>
  )
}
