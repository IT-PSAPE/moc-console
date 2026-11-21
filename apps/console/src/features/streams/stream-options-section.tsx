import type { ChangeEvent, KeyboardEvent, MouseEvent } from "react"
import { SelectField } from "@moc/ui/components/form/select-field"
import { RetryNotification } from "@moc/ui/components/feedback/retry-notification"
import type { useStreamOptions } from "./use-stream-options"
import { Input } from "@moc/ui/components/form/input"
import { FormField } from "@moc/ui/components/form/form-label"
import { Button } from "@moc/ui/components/controls/button"
import { Label, Paragraph } from "@moc/ui/components/display/text"
import { Accordion } from "@moc/ui/components/display/accordion"
import { CaretDown as NavArrowDown, X as Xmark } from '@phosphor-icons/react'

type StreamOptionsSectionProps = {
  categoryId: string | null
  tags: string[]
  tagInput: string
  playlistId: string | null
  options: ReturnType<typeof useStreamOptions>
  onCategoryChange: (categoryId: string | null) => void
  onTagInputChange: (value: string) => void
  onTagKeyDown: (e: KeyboardEvent<HTMLInputElement>) => void
  onTagBlur: () => void
  onRemoveTag: (tag: string) => void
  onPlaylistChange: (playlistId: string | null) => void
}

export function StreamOptionsSection({ categoryId, tags, tagInput, playlistId, options, onCategoryChange, onTagInputChange, onTagKeyDown, onTagBlur, onRemoveTag, onPlaylistChange }: StreamOptionsSectionProps) {
  function handleCategoryChange(value: string | null) {
    onCategoryChange(value || null)
  }

  function handlePlaylistChange(value: string | null) {
    onPlaylistChange(value || null)
  }

  function handleTagInputChange(event: ChangeEvent<HTMLInputElement>) {
    onTagInputChange(event.target.value)
  }

  function handleRemoveTag(event: MouseEvent<HTMLButtonElement>) {
    const tag = event.currentTarget.dataset.tag
    if (tag) onRemoveTag(tag)
  }

  function renderTag(tag: string) {
    return (
      <span key={tag} className="inline-flex items-center gap-1 rounded-md bg-secondary px-2 py-0.5 text-xs text-secondary">
        {tag}
        <Button.Icon aria-label={`Remove ${tag}`} variant="ghost" icon={<Xmark weight="regular" className="size-3" />} data-tag={tag} onClick={handleRemoveTag} />
      </span>
    )
  }

  return (
    <Accordion.Item value="optionals">
      <Accordion.Trigger className="flex items-center gap-2 py-2 text-left">
        <Label.sm className="flex-1">Options</Label.sm>
        <NavArrowDown className="size-4 text-tertiary transition-transform group-data-[panel-open]:rotate-180" />
      </Accordion.Trigger>
      <Accordion.Content>
        <div className="flex flex-col gap-4 pb-2 pt-1">
          {/* ─── Category ─── */}
          <FormField label="Category" optional>
            <SelectField name="stream-category" label="Category" items={options.categories.items} value={categoryId ?? ""} onValueChange={handleCategoryChange} disabled={options.categories.disabled} />
            {options.categories.error && <RetryNotification title="Categories unavailable" description={options.categories.error} onRetry={options.categories.retry} isRetrying={options.categories.isFetching} />}
          </FormField>

          {/* ─── Tags ─── */}
          <FormField label="Tags" optional>
            <div className="flex flex-wrap items-center gap-1.5 rounded-lg border border-secondary bg-primary px-3 py-2 focus-within:border-brand focus-within:ring-1 focus-within:ring-border-brand">
              {tags.map(renderTag)}
              <Input
                aria-label="Add stream tag"
                name="stream-tag"
                autoComplete="off"
                style="ghost"
                value={tagInput}
                onChange={handleTagInputChange}
                onKeyDown={onTagKeyDown}
                onBlur={onTagBlur}
                placeholder={tags.length === 0 ? "Add tags…" : ""}
                className="min-w-[80px] flex-1 bg-transparent text-sm text-primary placeholder:text-quaternary outline-none"
              />
            </div>
            <Paragraph.xs className="text-quaternary">
              Press Enter or comma to add. Max 500 characters total.
            </Paragraph.xs>
          </FormField>

          {/* Playlist */}
          <FormField label="Add to Playlist" optional>
            <SelectField name="stream-playlist" label="Playlist" items={options.playlists.items} value={playlistId ?? ""} onValueChange={handlePlaylistChange} disabled={options.playlists.disabled} />
            {options.playlists.error && <RetryNotification title="Playlists unavailable" description={options.playlists.error} onRetry={options.playlists.retry} isRetrying={options.playlists.isFetching} />}
          </FormField>
        </div>
      </Accordion.Content>
    </Accordion.Item>
  )
}
