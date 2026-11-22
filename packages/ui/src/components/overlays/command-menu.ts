import { CommandMenuBody } from './command-menu-body'
import { CommandMenuInput } from './command-menu-input'
import { CommandMenuItem } from './command-menu-item'
import { CommandMenuList } from './command-menu-list'
import { CommandMenuRoot } from './command-menu-root'

export type { CommandMenuGroup } from './command-menu-body'

export const CommandMenu = {
    Root: CommandMenuRoot,
    Body: CommandMenuBody,
    Input: CommandMenuInput,
    List: CommandMenuList,
    Item: CommandMenuItem,
}
