import { cn } from "@moc/utils/cn"
import { MusicNote } from '@moc/ui/icons'

type BroadcastCoverProps = {
  alt?: string
  className?: string
  coverUrl: string | null
  iconClassName?: string
  title: string
}

/** Embedded cover art when the file carries some, a neutral placeholder when not. */
export function BroadcastCover({ alt, className, coverUrl, iconClassName, title }: BroadcastCoverProps) {
  return (
    <div className={cn("flex shrink-0 items-center justify-center overflow-hidden bg-tertiary", className)}>
      {coverUrl ? (
        <img key={coverUrl} src={coverUrl} alt={alt ?? `Cover art for ${title}`} className="size-full animate-fade-in object-cover" />
      ) : (
        <MusicNote className={cn("text-quaternary", iconClassName)} aria-hidden="true" />
      )}
    </div>
  )
}
