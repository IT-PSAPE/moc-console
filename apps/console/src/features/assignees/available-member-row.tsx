import { Button } from "@moc/ui/components/controls/button";
import { UserAvatar } from "@moc/ui/components/display/user-avatar";
import { Label } from "@moc/ui/components/display/text";
import type { User } from "@moc/types/requests";

export function AvailableMemberRow({ user, disabled, onSelect }: { user: User; disabled?: boolean; onSelect: (user: User) => void }) {
  function handleSelect() {
    onSelect(user);
  }

  return (
    <Button variant="ghost" onClick={handleSelect} disabled={disabled} aria-label={`${user.name} ${user.surname}`} className="h-auto min-h-control w-full justify-start whitespace-normal py-2 landscape:h-auto landscape:min-h-control-lg">
      <UserAvatar size="sm" user={user} />
      <Label.sm className="min-w-0 flex-1 wrap-anywhere text-left">{user.name} {user.surname}</Label.sm>
    </Button>
  );
}
