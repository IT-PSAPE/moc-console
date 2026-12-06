import type { ComponentProps } from 'react'
import { FilterButton } from '../controls/filter-button'
import { Dropdown } from './dropdown'
import { useFilterMenu } from './filter-menu-context'

export function FilterMenuTrigger({ children, ...props }: Omit<ComponentProps<typeof FilterButton>, 'hasActiveFilters'>) {
    const { state } = useFilterMenu()
    return <Dropdown.Trigger><FilterButton hasActiveFilters={state.hasActiveFilters} {...props}>{children}</FilterButton></Dropdown.Trigger>
}
