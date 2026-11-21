import type { BroadcastKind } from "@moc/types/broadcast/broadcast"
import { Button } from "@moc/ui/components/controls/button"
import { ListItemCard } from "@moc/ui/components/display/list-item-card"
import { Input } from "@moc/ui/components/form/input"
import { ClosedCaptioning, MusicNote, Trash, Video as MediaVideo, X as Xmark } from '@phosphor-icons/react'
import { useRef, type ChangeEvent } from "react"
import type { BroadcastEditorItem } from "./broadcast-editor-types"
import { getBroadcastPlaylistCaptions, getBroadcastPlaylistItemSize, getBroadcastPlaylistItemStatus, getBroadcastPlaylistItemTitle } from "./broadcast-playlist-item-data"

type BroadcastPlaylistItemProps = {
  isLocked: boolean
  item: BroadcastEditorItem
  kind: BroadcastKind
  canRemove?: boolean
  onCaptionsChange?: (key: string, file: File | null) => void
  onRemove?: (key: string) => void
}

export function BroadcastPlaylistItem({ isLocked, item, kind, canRemove = true, onCaptionsChange, onRemove }: BroadcastPlaylistItemProps) {
  const captionInput = useRef<HTMLInputElement>(null)
  const title = getBroadcastPlaylistItemTitle(item)
  const status = getBroadcastPlaylistItemStatus(item)
  const size = getBroadcastPlaylistItemSize(item)
  const hasFailed = item.source === "upload" && item.status === "error"
  const captions = getBroadcastPlaylistCaptions(item)
  const captionsLabel = `${captions ? "Replace" : "Add"} WebVTT captions for ${title}`
  const canEditCaptions = kind === "video" && Boolean(onCaptionsChange)

  function openCaptionPicker(): void {
    captionInput.current?.click()
  }

  function selectCaptions(event: ChangeEvent<HTMLInputElement>): void {
    const file = event.currentTarget.files?.[0]
    if (file) onCaptionsChange?.(item.key, file)
    event.currentTarget.value = ""
  }

  function removeCaptions(): void {
    onCaptionsChange?.(item.key, null)
  }

  function handleRemove() {
    onRemove?.(item.key)
  }

  return (
    <ListItemCard.Root className="group/playlist-item flex-nowrap px-2 py-2">
      <ListItemCard.Leading>{kind === "audio" ? <MusicNote /> : <MediaVideo />}</ListItemCard.Leading>
      <ListItemCard.Content>
        <ListItemCard.Title>{title}</ListItemCard.Title>
        <ListItemCard.Meta>
          <ListItemCard.MetaItem>{size}</ListItemCard.MetaItem>
          {captions ? <ListItemCard.MetaItem icon={<ClosedCaptioning />}>{captions}</ListItemCard.MetaItem> : null}
          {status ? (
            <ListItemCard.MetaItem
              aria-live={hasFailed ? "assertive" : "polite"}
              className={hasFailed ? "text-error" : undefined}
              role={hasFailed ? "alert" : "status"}
            >
              {status}
            </ListItemCard.MetaItem>
          ) : null}
        </ListItemCard.Meta>
      </ListItemCard.Content>
      {onRemove || canEditCaptions ? <ListItemCard.Trailing className="gap-0.5 @max-[36rem]/row:basis-auto @max-[36rem]/row:justify-end">
        {canEditCaptions ? (
          <>
            <Input aria-label={`Caption file for ${title}`} ref={captionInput} type="file" accept=".vtt,text/vtt" className="hidden" disabled={isLocked} onChange={selectCaptions} />
            <Button.Icon aria-label={captionsLabel} title={captionsLabel} variant="ghost" icon={<ClosedCaptioning />} disabled={isLocked} onClick={openCaptionPicker} />
            {captions ? <Button.Icon aria-label={`Remove captions for ${title}`} title="Remove captions" variant="ghost" icon={<Trash />} disabled={isLocked} onClick={removeCaptions} /> : null}
          </>
        ) : null}
        {onRemove ? <Button.Icon aria-label={`Remove ${title}`} variant="ghost" icon={<Xmark weight="regular" />} disabled={isLocked || !canRemove} onClick={handleRemove} className="opacity-0 transition-opacity group-hover/playlist-item:opacity-100 group-focus-within/playlist-item:opacity-100 [@media(hover:none)]:opacity-100" /> : null}
      </ListItemCard.Trailing> : null}
    </ListItemCard.Root>
  )
}
