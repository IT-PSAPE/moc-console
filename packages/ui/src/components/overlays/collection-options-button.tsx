import { SlidersHorizontal } from '../../icons'
import { Button } from '../controls/button'
import { Badge } from '../display/badge'
import { collapsingButtonClassName } from '../layout/collapsing-button-class-name'
import { CollectionOptionsTrigger } from './collection-options-trigger'

type CollectionOptionsButtonProps = {
    /** Accessible name; it says which collection the options belong to. */
    'aria-label': string
    /** How many filters narrow the collection; the badge appears above zero. */
    count?: number
}

/** The standard trigger: "Options" on wide layouts, only its icon in a narrow page header or on a phone. */
export function CollectionOptionsButton({ 'aria-label': label, count = 0 }: CollectionOptionsButtonProps) {
    return (
        <span className="relative inline-flex">
            <CollectionOptionsTrigger>
                <Button variant="secondary" icon={<SlidersHorizontal />} aria-label={label} aria-description={count > 0 ? `${count} active` : undefined} className={collapsingButtonClassName}>Options</Button>
            </CollectionOptionsTrigger>
            {count > 0 ? <span aria-hidden="true" className="pointer-events-none absolute -top-1.5 -right-1.5 animate-pop-in"><Badge label={String(count)} className="h-5 min-w-5 justify-center border-transparent bg-brand_solid px-1 text-xs leading-none text-on-brand" /></span> : null}
        </span>
    )
}
