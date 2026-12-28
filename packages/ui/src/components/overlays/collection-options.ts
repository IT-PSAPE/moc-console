import { CollectionOptionsButton } from './collection-options-button'
import { CollectionOptionsGrid } from './collection-options-grid'
import { CollectionOptionsGroup } from './collection-options-group'
import { CollectionOptionsPanel } from './collection-options-panel'
import { CollectionOptionsRoot } from './collection-options-root'
import { CollectionOptionsTrigger } from './collection-options-trigger'

/** One button that holds a collection's view, scope, filters and sort. */
export const CollectionOptions = {
    Root: CollectionOptionsRoot,
    Trigger: CollectionOptionsTrigger,
    Button: CollectionOptionsButton,
    Panel: CollectionOptionsPanel,
    Group: CollectionOptionsGroup,
    Grid: CollectionOptionsGrid,
}
