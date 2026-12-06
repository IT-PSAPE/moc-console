import { Autocomplete } from '@base-ui/react/autocomplete'
import type { ComponentProps } from 'react'
import { MagnifyingGlass as Search } from '../../icons'
import { useCommandMenu } from './command-menu-context'

type CommandMenuInputProps = Pick<ComponentProps<'input'>, 'ref' | 'onKeyDown'> & {
    placeholder: string
}

export function CommandMenuInput({ placeholder, ref, onKeyDown }: CommandMenuInputProps) {
    const { meta } = useCommandMenu()

    return (
        <div className="flex h-14 shrink-0 items-center gap-3 border-b border-secondary px-4 text-quaternary focus-within:border-border-brand">
            <Search className="size-4 shrink-0" aria-hidden="true" />
            <Autocomplete.Input
                ref={ref}
                onKeyDown={onKeyDown}
                aria-label={meta.label}
                placeholder={placeholder}
                autoComplete="off"
                autoCorrect="off"
                spellCheck={false}
                className="h-full min-w-0 flex-1 bg-transparent text-primary field-text outline-none! placeholder:text-quaternary"
            />
        </div>
    )
}
