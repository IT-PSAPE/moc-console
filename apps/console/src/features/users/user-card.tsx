import type { UserWithRole } from "@/data/fetch-users"
import { Badge } from "@moc/ui/components/display/badge"
import { ListItemCard } from "@moc/ui/components/display/list-item-card"
import { UserAvatar } from "@moc/ui/components/display/user-avatar"
import type { Role } from "@moc/types/requests/assignee"
import { Shield } from '@moc/ui/icons'
import { UserRoleSelect } from "./user-role-select"
import { useUserMemberType } from '@/features/users/use-user-member-type'
import { ManagedOptionPicker } from '@moc/ui/components/form/managed-option-picker'
import { TelegramLinkedBadge } from './telegram-linked-badge'
import { memberTypeColumnClass, roleColumnClass } from './member-columns'

const roleColor: Record<string, "blue" | "purple" | "green" | "gray"> = {
  admin: "purple",
  editor: "blue",
  viewer: "green",
}

function getRoleColor(name: string | undefined) {
  return name ? roleColor[name.toLowerCase()] ?? "gray" : "gray"
}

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
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <ListItemCard.Title>{user.name} {user.surname}</ListItemCard.Title>
          {user.telegramChatId ? <TelegramLinkedBadge /> : null}
        </div>
        <ListItemCard.Subtitle>{user.email}</ListItemCard.Subtitle>
      </ListItemCard.Content>
      <ListItemCard.Trailing className="flex-nowrap items-center">
        <div className={roleColumnClass}>
          {canManage
            ? <UserRoleSelect userId={user.id} userName={user.name} role={user.role} roles={roles} onChange={onRoleChange} />
            : <Badge label={user.role?.name ?? "No role"} color={getRoleColor(user.role?.name)} icon={<Shield />} />
          }
        </div>
        <div className={memberTypeColumnClass}>
          {memberType.meta.canEdit
            ? <ManagedOptionPicker.Root key={memberType.meta.workspaceId} options={memberType.meta.types} value={memberType.meta.selected?.id ?? null} onValueChange={handleMemberTypeChange} getOptionKey={getMemberTypeKey} getOptionLabel={getMemberTypeLabel} onCreate={memberType.actions.create} onRename={memberType.actions.rename} label={`Member type for ${user.name}`} placeholder="Choose member type">
                <ManagedOptionPicker.Field size="sm" className="w-full capitalize" />
                <ManagedOptionPicker.Content />
              </ManagedOptionPicker.Root>
            : <Badge label={memberType.meta.name} color="gray" />
          }
        </div>
      </ListItemCard.Trailing>
    </ListItemCard.Root>
  )
}
