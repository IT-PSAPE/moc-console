import { Badge } from "@moc/ui/components/display/badge"
import { Shield } from '@moc/ui/icons'

const roleColor: Record<string, "blue" | "purple" | "green" | "gray"> = {
  admin: "purple",
  editor: "blue",
  viewer: "green",
}

type RoleBadgeProps = { name: string | undefined }

export function RoleBadge({ name }: RoleBadgeProps) {
  const color = name ? roleColor[name.toLowerCase()] ?? "gray" : "gray"
  return <Badge label={name ?? "No role"} color={color} icon={<Shield />} />
}
