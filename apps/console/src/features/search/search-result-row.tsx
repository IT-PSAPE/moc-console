import { Label, Paragraph } from '@moc/ui/components/display/text'
import { CommandMenu } from '@moc/ui/components/overlays/command-menu'
import type { SearchResult } from './search-types'

type SearchResultRowProps = {
    result: SearchResult
}

export function SearchResultRow({ result }: SearchResultRowProps) {
    const Icon = result.icon

    return (
        <CommandMenu.Item item={result}>
            <Icon className="size-4 shrink-0 text-quaternary" aria-hidden="true" />
            <Label.sm title={result.label} className="min-w-0 flex-1 truncate text-primary">{result.label}</Label.sm>
            {result.detail ? <Paragraph.xs title={result.detail} className="min-w-0 flex-1 truncate text-tertiary">{result.detail}</Paragraph.xs> : null}
        </CommandMenu.Item>
    )
}
