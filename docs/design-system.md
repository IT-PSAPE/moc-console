# MOC Console design system — density and spacing rules

This is the single rule set for how every component, overlay and page in MOC
Console is sized and spaced. It follows the Untitled UI React library
(https://www.untitledui.com/react/components, source at
github.com/untitleduico/react) at its **"sm" density**, translated onto the
`@moc/ui` tokens in `packages/ui/src/index.css`. When a component here and
Untitled UI disagree, this document wins; when this document is silent, copy
Untitled UI's `sm` size.

Design intent in one line: **slim, quiet, one height for every control, one
radius per role, 4px spacing grid, nothing bigger than it needs to be.**

## 1. Responsive vocabulary

The custom variants are *width tiers*, not device orientation:

| Variant      | Width       | Meaning                                  |
| ------------ | ----------- | ---------------------------------------- |
| (none)       | any         | Desktop values. Write these first.       |
| `tablet:`    | `< 62rem`   | Narrow desktop / tablet.                 |
| `landscape:` | `< 48rem`   | **Phone.** Controls grow to touch size.  |
| `portrait:`  | `< 30rem`   | Small phone. Stack columns.              |

One further variant is a *viewport shape*, not a width tier: `short:` matches
`(orientation: landscape) and (width >= 30rem) and (height < 30rem)`, a phone held
sideways. It is defined in `index.css` like the tiers above (`@custom-variant short`)
and exists for the fullscreen Broadcast player, which sits its controls beside the
video there. Use it instead of an arbitrary `[@media_(…)]` variant.

Rule: desktop is the default; add `landscape:` only to raise touch targets
(controls to 44px), stack footers, or go full width. Never change type size or
radius per tier, with one exception: **text-entry controls** (Input, TextArea,
Select trigger, Combobox, date/time fields, the rich and variable text editors)
go from 14px to 16px on phones, because iOS Safari zooms the page when a focused
field is smaller than 16px. Control heights do not change. The type scale lives in
one utility, `field-text` (`index.css`), and the rich-text editor's `.tiptap`
rule mirrors it; use these instead of `paragraph-sm` on any new text-entry control.

## 2. Spacing grid

Everything sits on a 4px grid (`--spacing: 0.25rem`). Allowed step values:
`0.5, 1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10, 12`. Do not use `3.5`, `7`, `9`,
`11` or arbitrary pixel values for padding, gaps or margins.

| Token / class                           | Value | Use                                             |
| --------------------------------------- | ----- | ----------------------------------------------- |
| `gap-1` / `gap-1.5`                     | 4/6   | Icon ↔ label inside a control; badge internals  |
| `gap-2`                                 | 8     | Between sibling controls; between avatar + text |
| `gap-3`                                 | 12    | Between a section heading and its body          |
| `gap-4`                                 | 16    | Between form fields; card padding               |
| `gap-6`                                 | 24    | Between groups in a list, sections in a form    |
| `gap-8`                                 | 32    | Between titled sections of a Settings-style page |
| `px-page-gutter` (24 desktop, 12 phone) | –     | Page horizontal gutter                          |
| `pt-page-top` (24)                      | –     | Page top padding                                |

Two bordered or filled surfaces never touch: a message, field, card or button always
has at least `gap-2` to its neighbour. Give the parent a `gap`; do not rely on a margin
that only one of several conditional children carries. `Divider` has no margin of its own,
so the space above and below it is always the parent's gap.

Named control heights (tokens, so `h-control`, `min-h-control`, `size-control` work):

| Token                   | Px | Use                                                        |
| ----------------------- | -- | ---------------------------------------------------------- |
| `--spacing-control-sm`  | 32 | Compact controls inside rows, cards, kanban, table cells   |
| `--spacing-control`     | 36 | **Default** button, input, select, tab, nav item, menu item |
| `--spacing-control-lg`  | 44 | Phone touch target: `landscape:h-control-lg`               |

Fixed-height controls are **exactly** one of these heights. Use `h-control`
(fixed) for single-line controls. Text buttons, multi-select toggle choices,
and check/radio rows use `min-h` with vertical padding so long labels can wrap
and the control can grow; one-line labels still match the named height.

## 3. Radius

| Role                                                   | Class         | Px |
| ------------------------------------------------------ | ------------- | -- |
| Controls: button, input, select, textarea, tab, nav item, segmented container, toggle thumb area | `rounded-lg`  | 8  |
| Nested item inside a control container: menu item, select option, segmented item | `rounded-md`  | 6  |
| Badge, tag, kbd, calendar event chip                   | `rounded-md`  | 6  |
| Checkbox                                               | `rounded`     | 4  |
| Card, table card, grouped list, kanban card            | `rounded-xl`  | 12 |
| Modal panel, drawer panel, toast                       | `rounded-xl`  | 12 |
| Dropdown / popover / select popup                      | `rounded-lg`  | 8  |
| Avatar                                                 | square sizes keep `rounded-lg`; `2xs`/`2xl` keep `rounded-full` |
| Pill (toggle track, status dot, pill badge)            | `rounded-full`| –  |

## 4. Borders and shadows

Two border tokens, two jobs:

- `border-primary` (#8C8C8C light / #707070 dark) — **control edges**: input, select, textarea,
  checkbox, secondary button, segmented item when pressed.
- `border-secondary` (#E8E8E8) — **structure**: card, table, divider, overlay
  header/footer rule, popover edge, sidebar edge.

Shadows (Tailwind defaults):

- `shadow-xs` — controls (input, select, secondary button, checkbox), cards,
  kanban cards.
- `shadow-lg` — dropdowns, popovers, select popups.
- `shadow-xl` — modal and drawer panels.
- Nothing else carries a shadow. No `shadow-sm`/`shadow-md`.

Dividers that can be dragged (sidebar edge, list/detail split) are the shared
`ResizeHandle`: always a 1px `border-secondary` line that turns `border-brand`
on hover, focus and drag, with an invisible 12px pointer target. It is the
*only* divider between the two panes (no extra `border-l`/`border-r`), and the
chosen width/ratio is remembered in localStorage.

Focus: buttons/links/tabs use `focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-border-brand`.
Text controls use `focus-within:border-brand focus-within:ring-3 focus-within:ring-border-brand/20`.

## 5. Typography

Font stays DM Sans. The role classes (`title-*`, `label-*`, `paragraph-*`) are
the only way to set type. Line heights now follow Untitled UI
(xs 12/16, sm 14/20, md 16/24, lg 18/28, h6 20/28, h5 24/32); labels have no
letter-spacing.

| Role                                        | Class                                   | Spec            |
| ------------------------------------------- | --------------------------------------- | --------------- |
| Page title (`Page.Title`, detail title)     | `title-h6`                              | 20 / 600 / 28   |
| Auth / public hero title                    | `title-h5`                              | 24 / 600 / 32   |
| Page-level section title (Settings "General", Members "Directory") | `Label.md`           | 16 / 600 / 24   |
| Section inside a card, drawer, modal, detail page ("Assignees") | `Label.sm` `text-primary` | 14 / 600 / 20 |
| Overlay title (modal / drawer header)       | `Label.md`                              | 16 / 600        |
| Row title (list row, kanban card, table name cell) | `Label.sm`                       | 14 / 600        |
| Button label, tab, nav item, menu item      | `Label.sm` (buttons inherit colour)     | 14 / 600        |
| Form label                                  | `Label.sm font-medium text-secondary`   | 14 / 500        |
| Body / description / row subtitle           | `Paragraph.sm` (`text-tertiary` when secondary) | 14 / 400 |
| Hint, meta, timestamp, table header, group label | `Paragraph.xs text-tertiary` or `Label.xs text-quaternary` | 12 |
| Badge text                                  | `text-xs font-medium` (inside Badge)    | 12 / 500        |
| Body copy on public/legal pages only        | `Paragraph.md`                          | 16 / 400 / 24   |

`Title.h1` is the one page title outside the shell (24px); there are no larger sizes.
Never use `Label.bg` inside the app shell. Never use raw `text-base`, `text-lg`, `text-xl`, `font-bold`.

**12px is the smallest text anywhere.** Do not write `text-[9px]`, `text-[10px]` or
`text-[11px]`; use `text-xs` (or `Label.xs` / `Paragraph.xs`) and enlarge the
container instead. Counts on badges, avatar initials and calendar time labels all
follow this (a filter-count badge is `h-5 min-w-5`, the `2xs` avatar is 24px).

Colour roles: `text-primary` titles and values, `text-secondary` labels and
button text, `text-tertiary` descriptions/meta, `text-quaternary` placeholders,
disabled, table headers, icons in inputs and menus.

### Contrast contracts

Normal text and status labels must meet 4.5:1 against their paired surfaces.
Control edges, selected-control boundaries and focus indicators must meet 3:1
against adjacent neutral surfaces; structural dividers keep the quieter
`border-secondary` token.
Disabled controls are exempt. The contract is checked against the actual CSS
tokens in `test/packages/ui/src/semantic-color-contrast.test.ts`.

| Role | Light | Dark |
| --- | --- | --- |
| Solid brand / on-brand text | #C90061 / #FFFFFF | #C90061 / #F6F6F6 |
| Solid error / on-brand text | #C8242E / #FFFFFF | #C8242E / #F6F6F6 |
| Brand text / tint | #D00068 / #FFF0F9 | #FF8DCC / #42112B |
| Warning text / tint | #B74A15 / #FFF1E8 | #FF9960 / #652D10 |
| Success text / tint | #1F7D45 / #DDF9E9 | #7EE6AD / #123D24 |
| Yellow text / tint | #94661C / #FFF9E8 | #FFDA8F / #58421A |

Muted text is checked on every neutral surface **and** on `background-quaternary`
(toggle tracks, chips): light `text-quaternary` is #686868 (4.5:1 on #E8E8E8) and dark
`text-tertiary` is #ADADAD so dark `text-quaternary` (#999999) stays a visibly quieter
step than tertiary while keeping 4.5:1.

The solid tokens also cover white/light text at the button's 90% hover opacity.
Use these semantic pairs instead of making a status legible through color alone.

### Theme

`data-theme` on `<html>` is set by a synchronous same-origin script,
`public/theme-init.js`, loaded first in `<head>` of the console and request apps (a
same-origin file keeps `script-src 'self'` valid; no inline script). It reads
`prefers-color-scheme` before CSS and JS, so dark-OS users never see a light flash.
`useSystemTheme` (`@moc/ui/hooks`) then keeps the attribute in sync with later OS
changes and Telegram's override. The broadcast app is dark-only and ships
`data-theme="dark"` in its HTML. Tailwind's `dark:` variant is bound to that
attribute (`@custom-variant dark` in `index.css`), not to the OS media query, so
`dark:` always agrees with the tokens.

## 6. Icons

- Import interface icons from `@moc/ui/icons` (inside `@moc/ui`, the relative
  `icons` module), never from `@phosphor-icons/react` directly; lint enforces this.
  App roots use `IconContext` to set the duotone weight, 24px fallback, and hide
  decorative icons from assistive technology; size classes below set the size.
- Single-stroke glyphs with no enclosed shape (`X`, `Check`, `Plus`, `Minus`,
  dots, `FunnelSimple`, list glyphs, carets, plain arrows, text-format marks,
  `SignOut`) default to the regular weight in `icons.ts`, because their duotone
  variant paints an unintended backing panel. Add a glyph to that module's
  regular list instead of passing `weight="regular"` at the call site. Enclosed
  icons keep duotone.
- `size-4` (16px) everywhere inside controls, badges, menus, meta rows, alerts,
  row leading icons.
- `size-5` (20px) only in: navigation rail/sidebar items, empty-state featured
  icon, toast icon.
- Icon colour inside controls and menus: `text-quaternary` (or inherit on
  primary buttons). Keep the official Google and Telegram brand marks.

## 7. Components (atoms)

### Button (`controls/button.tsx`)
- Text buttons wrap long labels and grow from `min-h-control` (`min-h-control-sm` for `size="sm"`); on phones they grow from `min-h-control-lg`. One-line labels stay 36px (32px small) on desktop and 44px on phones. Icon-only buttons stay square at their named control height.
- Icon-only buttons (`Button.Icon`, `Button.IconLink`) require `aria-label` and show it as a Tooltip on hover and keyboard focus. Do not also set `title`.
- Controls revealed on row hover (`opacity-0 group-hover:opacity-100`) must also reveal on keyboard focus and touch: add `focus-visible:opacity-100 group-focus-within/<group>:opacity-100 [@media(hover:none)]:opacity-100`.
- `size="sm"`: `min-h-control-sm px-2.5 py-1`. Icon-only: `size-control` / `size-control-sm` / `landscape:size-control-lg`, `px-0`.
- Toggle-style buttons should expose `aria-pressed`; the shared button adds a 2px inset ring so the pressed state has a shape cue.
- Variants (Untitled `sm`):
  - `primary`: `bg-brand_solid text-on-brand hover:bg-brand_solid/90`.
  - `secondary`: `bg-primary text-secondary border border-primary shadow-xs hover:bg-secondary`.
  - `ghost` (= Untitled tertiary): `text-tertiary hover:bg-secondary hover:text-secondary`.
  - `danger`: `bg-error_solid text-on-brand hover:bg-error_solid/90`.
  - `danger-secondary`: `bg-primary text-error border border-primary shadow-xs hover:bg-error hover:border-border-error`.
  - `success`: `bg-success text-success hover:bg-success/80`.
  - `link`: `h-auto px-0 gap-1 text-brand hover:underline` (inline text actions).
- Disabled: `disabled:opacity-50 disabled:cursor-not-allowed` on all variants (no colour swaps).
- Button icon slot: `*:size-4 shrink-0`.

### Input / TextArea / Select trigger (`form/*`)
- `h-control landscape:h-control-lg px-3 rounded-lg bg-primary border border-primary shadow-xs text-primary field-text placeholder:text-quaternary gap-2` (`field-text` = 14px, 16px on phones; see §1).
- Leading icon `size-4 text-quaternary`. Trailing chevron (select) `size-4 text-quaternary`.
- `style="ghost"` (detail-page meta fields, inline edits): `bg-transparent border-transparent shadow-none hover:bg-secondary focus-within:bg-primary focus-within:border-brand`. Same height.
- Textarea: `px-3 py-2 min-h-[4.5rem]` (3 rows), auto-grow stays.
- Disabled: `bg-tertiary text-quaternary cursor-not-allowed`.
- Invalid: `border-error focus-within:ring-border-error/20`.
- Field wrapper (`FormField`): `flex flex-col gap-1.5`; label above; hint/error below as `Paragraph.xs text-tertiary` / `text-error`. Long labels wrap. The required `*` is `aria-hidden`; the control carries `required`.
- `FormField.Hint` and `FormField.Error` are the only way to put hint/error text under a field. They register with the field, so the control gets `aria-describedby` automatically; mounting an Error marks the field invalid (`aria-invalid`, error border). The Error is `role="alert"` and nothing else announces it (no `aria-live`). Do not hand-roll `<Paragraph role="alert">` under a field.
- `aria-label` on `Input`/`TextArea` is optional when a visible `FormField` label names the control; a control with no visible label must still pass it.
- Forms validate on submit, not by disabling the primary button: the submit handler sets the error and `FormField.Error` shows it. Disable the primary action only while a request is in flight or when nothing has changed.

### Select popup / Dropdown menu / Combobox list
- Popup: `min-w-[var(--anchor-width)] rounded-lg border border-secondary bg-primary shadow-lg p-1`.
- Item: `h-control landscape:h-control-lg px-2.5 rounded-md gap-2 Label.sm font-medium text-secondary` → highlighted `bg-secondary text-primary`. Selected indicator: trailing `Check` icon `size-4 text-brand` (no radio dot).
- Item description: `Paragraph.xs text-tertiary`.
- Separator: `my-1 -mx-1 h-px bg-border-secondary`.
- Destructive item: `text-error` text + icon.

### Checkbox / Radio
- Box `size-4 rounded border border-primary bg-primary shadow-xs`; checked `bg-brand_solid border-brand_solid text-on-brand`, icon `size-3`.
- Radio same with `rounded-full`, dot `size-1.5`.
- Label `Label.sm font-medium text-secondary`, hint `Paragraph.xs text-tertiary`, `gap-2`, row `min-h-control-sm` (phone `min-h-control-lg`). Long labels wrap and grow the row; the box stays on the first line.

### Toggle
- `sm`: track `h-4 w-7` thumb `size-3`; `md` (default): track `h-5 w-9` thumb `size-4`. Off track `bg-quaternary` with an inset `ring-1 ring-border-primary` (3:1 against white and dark surfaces), on `bg-brand_solid` with a transparent ring. Label `Label.sm font-medium text-secondary gap-2`.
- Focus: `focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-border-brand`. Pointer target is at least 24x24 on desktop and 44x44 on phones (an `after:` pseudo-element widens it without changing the track).

### ToggleGroup (multi-select)
- `controls/toggle-group.tsx`: `ToggleGroup` / `ToggleGroup.Item` over Base UI, for several independent on/off choices (weekdays). Item `min-h-control min-w-control max-w-full px-2.5 rounded-lg border border-primary Label.sm`; pressed adds a 2px `border-brand` and `bg-brand text-brand` so selection has a shape cue as well as color. Long labels wrap; phone targets start at 44px. Give abbreviated items a full `aria-label`. Use `SegmentedControl` when exactly one option must stay selected.

### SaveStatus (autosave)
- `feedback/save-status.tsx`: compact `Paragraph.xs` status for an autosaving section, `Saving…` then `Saved`, or `Couldn't save` with a `link` Retry. It lives in `Section.Header` `actions`. `useSaveStatus(isSaving, hasError)` (console hooks) derives it and keeps `Saved` visible for two seconds.

### Badge
- `inline-flex items-center gap-1 h-[22px] px-1.5 rounded-md border text-xs font-medium leading-4 whitespace-nowrap`.
- Filled colours: `bg-{tone} text-{tone} border-{tone}/15` using existing tone tokens (gray, green/success, red/error, blue, yellow, purple, orange/warning). Outline: `bg-primary border-secondary text-tertiary`.
- Icon slot `*:size-3.5`. Optional leading dot `size-1.5 rounded-full bg-current`.
- Badge is the **only** status/tag chip. Kbd/serial monospaced chips use the same metrics with `font-mono`.

### Avatar
- Default in rows: `sm` (32). `md` (40) only in detail headers / account menu. `xs` (24) in dense meta, `2xs` (24, round) in avatar groups. Initials are `text-xs`; the `+N` tail of an avatar group matches its avatar size.

### SegmentedControl (view switcher)
- Container `inline-flex h-control max-w-full p-0.5 gap-0.5 rounded-lg bg-secondary`; long labels remain on one line and the group scrolls horizontally. Item `h-full px-3 rounded-md Label.sm text-tertiary hover:text-primary`; pressed uses a visible 2px `border-primary`, `bg-primary text-primary` and `shadow-xs`. The edge separates the selected tile from the track with at least 3:1 contrast in both themes. Icon `size-4`.
- This is the only control for list/kanban/calendar and scope switching. On collection pages it sits inside the options panel, filling its width (`fill`); only the Work type switch stays in a toolbar.

### Tabs
- `default` (underline): list `flex gap-4 border-b border-secondary`; tab `h-control px-1 -mb-px border-b-2 border-transparent Label.sm text-tertiary hover:text-primary data-[active]:border-b-4 data-[active]:border-brand data-[active]:text-primary`.
- `pill` (Untitled button-gray): tab `h-control px-3 rounded-lg border border-transparent Label.sm text-tertiary hover:bg-secondary data-[active]:border-2 data-[active]:border-primary data-[active]:bg-secondary data-[active]:text-primary`.
- Long labels remain on one line and the tab list scrolls horizontally. The 4px active underline or 2px active edge makes selection visible without relying on text or background color alone.
- Tabs are for content sections (settings, detail). Not for view switching.

## 8. Composites

### Card / GroupedList / DividedList
- Root `rounded-xl border border-secondary bg-primary shadow-xs overflow-hidden`.
- `Card.Header`: `flex items-center gap-2 min-h-12 px-4 py-3 border-b border-secondary`; title `Label.sm`, description `Paragraph.xs text-tertiary`, actions right with `size="sm"` controls.
- Rows: `px-4 py-3 divide-y divide-border-secondary` (`border-t` on siblings). No vertical borders anywhere.
- Group label above a card (status group "Not Started"): `flex items-center gap-2 px-1 pb-2 Label.xs text-quaternary` + status dot `size-2`.

### ListItemCard (list rows)
- Root `flex items-center gap-3 px-4 py-3 min-h-14` (56px for two lines).
- Leading: avatar `sm` or icon tile `size-8 rounded-lg bg-secondary text-tertiary *:size-4`.
- Content: `Title` `Label.sm truncate`, `Subtitle` `Paragraph.sm text-tertiary truncate`. Two lines maximum.
- Meta items (`Paragraph.xs text-tertiary`, icon `size-3.5`, `gap-1`) live in `Trailing` on desktop (`flex items-center gap-3`), and wrap under the title only on phones (`landscape:`).
- Trailing controls use `size="sm"` (32px). Row hover `hover:bg-secondary` when clickable.
- A row with a one-tap action (Check out, Mark returned, Approve) composes `ActionRow` (`display/action-row.tsx`): `Main` holds the row's card, `Action` holds a `secondary` `size="sm"` button beside it (the record's own page has the primary one), because a button cannot nest in the card button. The row highlights as one unit, and the button shows its own pending label while it saves.

### Agenda row (Overview "Coming up", Work agenda, month day preview)
- A `ListItemCard` row, not a tinted card: neutral `bg-primary` inside a `GroupedList` card (hover `bg-secondary`), a day label above each group (`Label.xs text-quaternary`, `Today` in `text-brand`).
- Leading `size-8 rounded-lg` icon tile coloured by kind (`features/schedule/schedule-item-tones.ts`): request blue, equipment orange, venue purple, stream brand, meeting green, message yellow. Titles stay `text-primary`; time (`Label.xs`) and detail line (`Paragraph.sm text-tertiary`, two lines at most) are quiet.
- Needs attention uses the error tone on the **icon tile** and on the reason text only (`bg-error text-error` tile, `text-error` reason); the row itself stays neutral.
- Overview aligns its greeting, quote banner and agenda on one `standard` (64rem) column.

### ListColumnHeaders
- `display/list-column-headers.tsx`: a `h-9 bg-secondary` header row (`Label.xs text-quaternary`) placed first inside a `DividedList` when rows align trailing controls in fixed-width columns (Members: Name, Role, Member type). Rows then carry no per-control labels. It is decorative (`aria-hidden`) and hidden on phones, so controls keep their own accessible names.

### Table
- Wrap in Card. `thead` `h-9 bg-secondary`; `th` `px-4 Label.xs text-quaternary text-left font-semibold whitespace-nowrap`.
- `td` `px-4 py-3 Paragraph.sm text-tertiary align-middle`; first/name column `text-primary Label.sm`.
- Row `border-b border-secondary last:border-b-0 hover:bg-secondary`. **No `border-r` cell borders.**

### Kanban
- Column header `flex items-center gap-2 px-1 pb-2 Label.xs text-quaternary` with `Indicator.Label` (dot and status name, also used by `GroupedList.Header`) and a count badge.
- On touch a card is picked up by press and hold, so a swipe always scrolls the board.
- Column body `flex flex-col gap-2 rounded-xl bg-secondary p-2`.
- Card `rounded-lg border border-secondary bg-primary shadow-xs p-3 flex flex-col gap-1.5`; title `Label.sm`, meta `Paragraph.xs text-tertiary`.

### Loading indicators

- Use `Spinner` inline and `LoadingSpinner` for a centered loader. Both accept `size` (`sm`/`md`/`lg`, 16/20/32px) and `duration` (1600ms by default).
- Customize the color with `--gather-color` and the interior opacity with `--gather-fill-opacity` (20% by default). Both CSS properties can be set on the loader or a parent.
- Four outlined blocks expand, rotate together, then gather. The cluster stays inside the loader footprint during its turn. Reduced motion freezes the blocks in their gathered pose.
- Use the custom animation when a whole screen or large section is pending. `Page.Loading`, `Page.ContentLoading`, `SplitPanel.Pending` and the Console boot screen delay it by about 250ms to avoid a flash. A busy button shows its spinner immediately.
- For an individual list, field or card that loads independently, compose `Skeleton` in the shape of its content. Expose one loading announcement for the region. Keep existing content visible while it refreshes, and wait for the initial read to finish before showing an empty state.

### SettingsRow
- Inside a Card. `grid grid-cols-[minmax(10rem,14rem)_minmax(0,1fr)] items-center gap-6 px-4 py-3 portrait:grid-cols-1 portrait:gap-2`.
- Label `Label.sm text-primary`, description `Paragraph.xs text-tertiary`. Control column `flex justify-end` with `max-w-sm` controls.

### MetaRow (detail label/value)
- Use a fluid label column capped at `9rem`. Icon, label and the first line of the value share a 20px line, so they sit level. Align the start of plain text and ghost control values on the same axis, and let multiline values determine row height.
- In the value column, direct ghost Select and Combobox controls share a desktop width of up to `16rem` measured from the text axis. They fill the available width below `768px`. Ghost date and time pairs (`DateTimeFields style="ghost"`) sit on one line at `10rem` (date) and `6.5rem` (time) with a 16px gap, the pair no wider than its content; below `768px` the date fills the remaining width beside the `6.5rem` time, and below `480px` they stack. Separate Due date / Due time rows cap their inputs at `max-w-40` and `max-w-26` to match.

### EmptyState
- `flex flex-col items-center text-center gap-2 py-12 max-w-sm mx-auto`.
- Featured icon tile `size-10 rounded-lg border border-secondary bg-primary shadow-xs text-tertiary *:size-5 mb-2`.
- Title `Label.sm text-primary`; description `Paragraph.sm text-tertiary`; actions `mt-4 flex gap-2`, buttons `secondary` unless it is the page's single primary action.

### Alert / RetryAlert / Toast

- `flex items-start gap-3 rounded-lg border p-3`; icon `size-4 mt-0.5`; title `Label.sm`, description `Paragraph.sm` (`opacity-80`); action button `size="sm"`; dismiss icon button `size="sm" variant="ghost"`.
- Operational notices appear in a dismissible, scrollable stack at the bottom right on desktop and above navigation on phones. Phone forms and confirmation dialogs move the stack to the top so their footer actions stay reachable. The full-screen account and navigation menus keep notices at the bottom. Offer Retry or Undo when the operation can be recovered.
- Keep field validation beside the input. Keep instructions for a blocking conflict or an unconfirmed save with the editor so the user can resolve it without losing their draft.
- Error titles and error toasts read "Couldn't <verb> <thing>" ("Couldn't load requests", "Couldn't save booking") with a straight apostrophe. Not "Could not…", "Failed to…", "<Thing> couldn't be loaded" or "<Thing> not saved".

## 9. Overlays

### Tooltip (`overlays/tooltip.ts`)
- Compound `Tooltip.Provider` / `Root` / `Trigger` / `Content` over Base UI Tooltip. Popup: `rounded-md px-2 py-1 paragraph-xs`, inverse neutral surface (`bg-text-primary text-background-primary`), `shadow-lg`, `max-w-64`, a short fade. Opens after 400ms hover or on keyboard focus; hidden on touch-only devices (`[@media(hover:none)]:hidden`).
- `TooltipLabel` echoes a control's accessible name as its tooltip; `Button.Icon`, `Button.IconLink` and the sidebar rail items use it. Each app root wraps the tree in `Tooltip.Provider` so neighbouring tips open instantly.

### Modal
- Backdrop `bg-overlay/50 backdrop-blur-[2px]`; behind a phone sheet it has no blur, which phones repaint every frame.
- Panel `w-full max-w-md rounded-xl border border-secondary bg-primary shadow-xl` (`max-w-lg` for forms, `max-w-2xl` for editors; pick via className). Phone: bottom sheet, `rounded-t-xl`.
- `Modal.Header`: `flex items-center gap-3 min-h-14 px-5 py-3 border-b border-secondary`; the title is a real `<h2>` (children keep their `Label.md text-primary` style) with an optional `description` slot (`Paragraph.xs text-tertiary`); a close `Button.Icon size="sm" variant="ghost"` (`aria-label="Close"`) is **always** rendered, pinned right, as a sibling of the title. Never add a second close button inside a header.
- Every close request (Escape, backdrop press, swipe, header close, `Modal.Close`) goes through `actions.close`. A modal whose Cancel button asks for confirmation registers that same handler with `useModalCloseGuard(requestClose)` (or passes it as `onOpenChange(false)`), so Escape and the header close ask too; do not disable Escape (`closeOnEscape={false}`) to avoid losing a draft. `closeOnEscape` is only for suspending dismissal while a save is in flight.
- `Modal.Content`: `px-5 py-4 flex flex-col gap-4`.
- `Modal.Footer`: `flex items-center justify-end gap-2 px-5 py-3 border-t border-secondary landscape:flex-col-reverse landscape:*:w-full`. Primary action last (right-most). Cancel is `secondary`.
- `Modal.Form onSubmit={handler}` wraps `Modal.Content` + `Modal.Footer` of every create/edit modal so Enter submits. The primary footer button is `type="submit"` (no `onClick`); Cancel and other buttons stay `type="button"`. The form calls `preventDefault` and `stopPropagation` and turns browser validation off; the handler validates and reports through `FormField.Error`. Do not also bind Enter on a field.
- Confirmation dialogs use the same metrics; destructive confirm is `danger`.

### Drawer
- Panel `max-w-md` (filters, detail peeks) or `max-w-xl` (editors) with 8px inset, `rounded-xl border border-secondary shadow-xl`. Top and bottom panels cap at `max-h-[80dvh]` (dynamic viewport units, so a phone's collapsing address bar never pushes the panel off screen).
- Header/Content/Footer paddings identical to Modal (`px-5`). Header `min-h-14`. Use `Drawer.Title` (a real `<h2>`, `Label.md`) for the heading beside a `Drawer.Close` button.

### Phone sheets (`overlays/mobile-sheet.tsx`)
- Every dialog, menu, select, drawer and detail pane becomes a bottom sheet on phones. Only account and navigation fill the screen.
- A sheet is as tall as its content, up to the screen less 1rem. It has one resting height: no half-open stop. Sheets whose content changes while open (search results, a record still loading) hold `mobileSheetSearchPanelClassName` or `mobileSheetRecordPanelClassName`; any other change of height is animated (`useSheetResizeMotion`).
- The sheet stays under the finger from where it is, never from where it started. A short flick (`useSheetFlick`, judged by the speed as the finger lifts) or a long drag closes it; anything else returns it. The backdrop clears as the sheet goes down, and never when it is pulled up. No snap points: with them Base UI drops the distance a moving sheet was caught at, and it jumps.
- A menu, select or combobox stays inside its sheet until the sheet has slid away (`useSheetListActions`).
- Side margins are 1.25rem. List rows line up with them.
- Opening a sheet from a sheet moves the first one back. Closing the pane that opened a dialog, or turning the phone, takes the dialog along and keeps it in front.

### CollectionOptions (`overlays/collection-options*.tsx`)
- One collection has **one** options button, and everything that changes how it is shown lives behind it: view, scope, filters, sort. Nothing else sits beside the search field except the page's own actions, and there is no second toolbar row.
- `CollectionOptions.Root` / `Button` (or `Trigger` around your own button) / `Panel` / `Group` / `Grid`. The panel is a `w-88` menu under its button on desktop, where the list updates beside it, and a bottom sheet on phones with Done and Reset.
- Group order: View, Show (scope), then filters from most to least used, then Sort. No tabs; the panel scrolls when it has to. Sort is one Select whose options read as sentences ("Due date, soonest first").
- Spacing: `gap-4` between groups (`gap-5` in the sheet), label `Label.xs text-tertiary pb-2`. `Grid` lays out checkboxes in two columns and takes back the padding inside each row, so the gap above and below a checkbox group equals the gap around any other control.
- The button's badge counts applied filters, the scope included. `AppliedFilters` lists each one under the header as a removable chip, named in plain words ("Overdue", "Due from 20 Nov"), and renders nothing when everything is shown. View and sort never count as filters.
- Streams puts a YouTube and a Zoom section (`StreamProviderSection`) in one panel for the connected providers; Reset clears both.

### Command menu (`overlays/command-menu*.tsx`)
- Compound `CommandMenu.Root` / `Body` / `Input` / `List` / `Item` over Base UI Dialog and an inline Autocomplete. `Root` is the dialog (labelled by `label`, focus returns to whatever opened it); its children mount only while open, so a `Body` that reads data costs nothing when closed. `Body` takes already-filtered `groups` (`{ value, items }`), the `query`, and `onSelect`; it filters nothing itself. The highlighted result follows arrow keys, Enter activates it, Escape closes.
- Panel `max-w-xl rounded-xl shadow-xl`, anchored `12vh` from the top (top of the screen on phones). Input row `h-14` with a leading `Search` icon and `field-text`; items `min-h-control rounded-md px-2.5` highlighted `bg-secondary`; group label `Label.xs text-quaternary`.
- Console wires it as `Search` (`features/search`): Cmd/Ctrl+K from anywhere (not behind another dialog), "/" focuses the page's search field, "?" opens the shortcuts dialog; the last two ignore typing in fields and editors. Results are grouped (Requests, Equipment bookings, Venue bookings, Equipment, Checklists, Streams, Meetings, Go to, Create), match on every word of the query including tracking codes and serial numbers, and open the way a collection row does (`?selected=` split pane on desktop, detail route on phones, detail route for streams and meetings).

### Kbd (`display/kbd.tsx`)
- A key or shortcut hint: Badge metrics (`h-[22px] min-w-[22px] px-1.5 rounded-md border border-secondary bg-primary`) in `font-mono text-xs font-medium text-tertiary`. Use it for shortcut hints in buttons and the shortcuts dialog.

### Dropdown / Popover
- An item that deletes, rejects or ends something takes `tone="danger"`; do not colour its icon or label by hand.
- See §7 item spec. Trigger is a `Button`/`Button.Icon` (`variant="secondary"` or `"ghost"`), never a bare div.

## 10. Pages

### Page header (`Page.Header`)
- `flex flex-wrap items-center gap-3 pt-page-top pb-4 px-page-gutter min-h-control`.
- Left: `Page.Title` (`title-h6`) + optional `Page.Description` (`Paragraph.sm text-tertiary`) stacked with `gap-1`.
- Right (`Page.Actions`/`Page.Controls`): search `Input` (`w-64`, giving way to 8rem before the controls wrap), `CollectionOptions.Button`, primary action `Button` — all `h-control`, `gap-2`.
- The page's create action is a `CollapsingActionButton` (`layout/collapsing-action-button.tsx`): a primary button with a verb-and-noun label ("New stream", "New checklist", "New broadcast", "New venue", "Add quote") that collapses to an icon button with a tooltip when the header container is narrower than 36rem or on phones. Never an unlabelled `+` icon button. A create menu (Checklists) wraps it in `Dropdown.Trigger`.
- A page with a create dialog also opens it from `?create=<intent>` (`useCreateIntent`, `hooks/use-create-intent.ts`), which runs once and removes the parameter. The command menu's create actions link to these. Leave a handler undefined when the member may not create.
- `Page.Toolbar`: `flex items-center gap-2 pb-4` holding `AppliedFilters`, or a page's single `SegmentedControl` when it is the page's main navigation (Messages: Upcoming, History).
- Search always sits in `Page.Controls`, never on a row of its own under the title.
- Content starts immediately below; no extra top margin.
- A page that only says one thing (not found, no access, couldn't load) is `Page.Message` around an `EmptyState` or `ResourceLoadError`.

### Work (calendar page)
- Header (title, search), then **one** toolbar row: item-type `SegmentedControl` (the `leading` slot of `Calendar.Toolbar`), date navigation (`Previous`, `Today`, `Next`) with the period title, then `ScheduleOptions` (calendar view and filters) on the right. Phones replace the type switch and options with one wide button that says what is shown ("All work · Agenda") and opens the same panel (`ScheduleSummaryOptions`). Nothing else sits above the calendar.
- The toolbar has no date stamp tile: the period title (`Label.md`) and range (`Paragraph.sm text-tertiary`, hidden on small phones) share a baseline.
- **Month grid keyboard model** (`display/calendar-month.tsx`, `useCalendarGridFocus`). The month is `role="grid"`: a header row of `columnheader`s, then one `role="row"` per week of `gridcell`s. It has **one tab stop**: today when it is in the month, otherwise the 1st (roving tabindex; the day you last focused keeps it). Arrow keys move a day (left/right) or a week (up/down), Home/End go to the Monday/Sunday of the week, PageUp/PageDown move a month and clamp the day (31 Jan becomes 28 Feb). Moving past the visible weeks asks the parent for that month through `onDateSelect` and focuses the day once it renders. Enter/Space press the focused day, which opens the day preview listing every item. Event chips inside a day (any element a custom `renderEvent` returns that accepts `tabIndex`) are tab stops only in the active day; on other days they take `tabIndex={-1}` but stay clickable. Keys pressed while focus is on a chip are never intercepted. The key map is the pure `getCalendarGridTarget` in `@moc/utils/calendar-grid-navigation`.
- Week and day views draw an hour at `calendarHourHeight` = 56px (a day is 1344px); timed events shorter than an hour show title only. Collection month cells are `min-h-28`.
- On phones (`landscape:` and below) the page opens on the agenda view unless the URL names a view (`?view=`); the saved default applies to desktop.
- Work has its own secondary sidebar (Calendar, Requests, Equipment bookings, Venue bookings) like the other groups; there is no Collections menu. Page titles equal their nav labels in sentence case.

### Collection pages (Requests, Equipment, Bookings, Venues, Streams, Checklists, Members, Messages)
- Grouped list: group label (§8) → Card with `ListItemCard` rows → `gap-6` to the next group.
- Row height target 56px; never three text lines on desktop.
- Loading never blanks the page: render the header and toolbar immediately and put `Page.ContentLoading` (the Gather loader) in the content region. A deep-linked record opens its `SplitPanel` straight away with `SplitPanel.Pending`, then swaps in the record from the cached collection.
- Dates and times come from `@moc/utils/date-format` (and `date-format-range`): `09:00`, `Sat 22 Nov` (year only outside the current year), `27 Nov, 07:00–13:00`, `21 Nov 14:00 → 23 Nov 12:00`. Do not format dates with `Intl` or `toLocale*` in features.
- Everything in the header/toolbar is 36px tall and aligned on one baseline.

### Detail pages (`DetailPage`)
- Width `standard` (64rem). Back link row `pt-3 px-page-gutter` with `Button variant="ghost" size="sm"`.
- Header `px-page-gutter pt-2 pb-4`: title `title-h6` (inline editable), subtitle/meta `Paragraph.sm text-tertiary`.
- Sections `px-page-gutter py-5` separated by `Divider` with no extra margin. Section title `Label.sm text-primary` with `pb-3`; meta rows use `MetaRow`.
- Actions live in the top bar / header right (`Page.Actions`) as `secondary` and `ghost` icon buttons, overflow in a Dropdown.

### Editing on a detail page
- Save and Discard stay docked at the bottom on phones, so the form does not move when they appear.
- Delete is `danger-secondary` until the confirmation, where it is `danger`.

### Settings-style pages (Settings, Telegram, Members)
- `Page.Content width="standard"`; sections stacked with `gap-8`; each section: `Label.md` title (no description that restates it), then `pt-3` → Card of `SettingsRow`s or list rows. Settings has one save model: every setting autosaves (selects, checkboxes and toggles on change, text on blur or Enter) and the section shows `SaveStatus` in its header. Invalid text shows `FormField.Error` and stays in the field; it is never silently reverted. There are no section Save buttons.

### Auth and public pages
- Console auth (`AuthLayout`: sign-in, workspace access required, session errors) is one of only three warm surfaces (the others are the Overview quote banner and the Gather loader). On desktop it splits into the watercolour landscape (`daily-quote-landscape.webp` over the `quote-art` token, the `BrandMark` top left, art dimmed to 50% in dark mode) and a centred sign-in card; on phones a 144px art band sits above the card, which overlaps it by 40px.
- Card `max-w-sm w-full rounded-xl border border-secondary bg-primary shadow-xs p-6 flex flex-col gap-5`; title `title-h5`; fields `gap-4`; submit full width `h-control`. "Continue with Google" is the page's single `primary` action; while connecting it swaps the Google mark for the Gather loader.
- The boot screen (session and workspace check) shows the brand mark and Gather loader after the 250ms delay.
- Public documents: `max-w-content-sm`, `title-h5` page title, `Label.md` section titles, `Paragraph.md` body.
- MOC Request pages follow the same rules: `title-h5` page titles with `outline-none` (the heading takes programmatic focus but must not draw a box), default `rounded-lg` buttons (no pills), `gap-4` between fields, and `my-8`/`mt-6` around the progress bar and actions. The `Back` button is pulled out by its own padding (`-ml-3`) so its arrow lines up with the title and fields. Messages about the step sit in `PublicFlow.Actions`, above the button. The friendly home cards and illustrations stay. Each step opens at the top of the page. Time slots are a grid that shows every slot on phones; it never scrolls inside the page.

### Quote banner (Overview)
- `OverviewBanner`: `rounded-xl`, `min-h-[12.5rem]` (about 200px; 9.5rem on phones with a short art band above the quote card), no hard-coded colours. Surface `bg-quote-art`, attribution rule `border-quote-accent` (both tokens in `index.css` with dark values), quote card `bg-primary rounded-lg`. In dark mode the illustration and any uploaded image are dimmed (`dark:opacity-60/70`). It fades in once on load (`animate-fade-in`). The serif quote and the illustration are deliberate and stay.

### Navigation
- Rail: items `size-control rounded-lg` icon `size-5`, active `bg-brand text-brand`, `gap-1` between items, `p-2` rail padding.
- Secondary sidebar: width `16rem`; header `h-14 px-3 border-b`; group title `px-3 pt-4 pb-1 Label.xs text-quaternary`; items `h-control px-3 gap-2.5 rounded-lg Label.sm text-secondary hover:bg-tertiary` active `bg-brand text-brand`; icon `size-5 text-quaternary` (inherits on active).
- Attention counts: `NavigationBadge` (`navigation/navigation-badge.tsx`, exposed as `Sidebar.Badge` and `BottomNavigation.Badge`) is a 16px error-tone count on Work, Requests, Equipment bookings and Venue bookings. Rail and bottom items take it through their `badge` slot (overlaid on the icon corner), secondary items through `trailing`. It is `aria-hidden`; the item's `aria-label` states the count (`Requests, 3 need attention`), and nothing renders at zero.
- Top bar: `h-header (48px) px-3 gap-2 border-b`. Desktop shows it only when a page portals actions into it; phone always shows it with the workspace switcher at the start and the icon-only `Search.IconTrigger` at the end. Desktop search opens from `Search.RailTrigger` at the top of the rail (tooltip names ⌘K / Ctrl K). Detail pages portal their actions in before the trailing trigger (`TopBarActions`); actions are default `h-control` (36) centred in the 48px bar.
- Side panel (`SplitPanel`): collections open their record in a right-hand detail pane rather than a new page. Header `h-14 gap-2` with close/expand on the left and record actions on the right (all `size="sm"`); content `px-5 py-4 gap-4` with a title block, `MetaRow`s, then `Section.Header size="sm"` sections split by `Divider`. The pane is resizable via the hairline handle and remembers its width; on phones it becomes a bottom drawer.

- Going back restores the scroll position of that entry in the history (`useScrollMemory`): the element marked `data-page-scroller` nearest the content that scrolls. Opening a pane or a panel over the same page moves nothing. Opening a record and closing it returns through the history rather than adding to it. The current screen stays until the next one can be shown.
- A page stays mounted while only the panel at its own address changes (a new message over the message list), so the panel can slide in and out.

### Loading a page
- Each app's `index.html` paints a shell before any script runs, with the same surfaces as the app. `test/apps/boot-shell.test.tsx` keeps the two in step.
- DM Sans is self-hosted with weights 400–700 only; a new weight needs a new file. The fallback font is measured to match, so text does not jump.
- The Console asks for the session and the workspaces while its code is still loading. Screens not yet visited are fetched only after the first one has finished, and not on slow or data-saving connections.
- Shared code is packed into a few files (`vite.config.ts`). Load a heavy part (an editor, a scanner, the crop tool) with `lazy`.

### Caching and offline

Each app's `vercel.json` sets the policy; the browser preview server applies the same
rules, so the gates see what production serves.

| Path | Cache-Control |
| --- | --- |
| HTML and every other unhashed top-level file (`/`, `/sw.js`, `/manifest.webmanifest`) | `no-store, max-age=0, must-revalidate` |
| `/assets/<hashed-name>` (a single segment) | `public, max-age=31536000, immutable` |
| Console and Request `/icons/*`, `/logo.svg`, `/favicon.svg` and `/theme-init.js`, Console `/resources/*` (provider logos) and Request `/assets/light/*` and `/assets/dark/*` illustrations | `public, max-age=86400, stale-while-revalidate=604800` |

The security headers (CSP, HSTS, `X-Content-Type-Options`, `Referrer-Policy`,
`Permissions-Policy`, `X-Frame-Options`) ride on the HTML rule; asset rules repeat only
`nosniff` and HSTS. A new unhashed folder under `public/` needs its own rule, or it stays
`no-store`. The Broadcast player's CSP is the strictest: media, captions and cover art are
all same-origin (`/api/storage/...` through the rewrite), so `media-src` and `img-src` allow
only `'self'` (plus `blob:` for the decoded cover, `data:` for images) and `connect-src` is
`'self'`.

MOC Request is an installable PWA with a service worker (`apps/request/service-worker.js`,
emitted as `/sw.js` by `scripts/vite-service-worker.ts`, registered in production builds
only). Navigations are network first with a 4 second timeout and fall back to the cached
shell, so a saved draft reopens offline; hashed assets are cache first; `/api/*` and
cross-origin requests are never touched. The cache name carries a build id derived from the
asset list, activation deletes older builds' caches, and a new worker waits for open tabs to
close instead of replacing chunks under a page that is still using them.

## 11. Motion

Tokens and entrances live in `packages/ui/src/motion.css`; overlay recipes in
`overlays/overlay-motion.ts`. Components name a token, never a time or curve of their own.

| Token | Use |
| --- | --- |
| `duration-press` 100ms | A control going down under a finger |
| `duration-fast` 140ms | Colour, hover, anything leaving |
| `duration-base` 220ms | Menus, dialogs, fold-outs |
| `duration-slow` 320ms | Entrances, toasts |
| `duration-sheet` 420ms with `ease-sheet` | Sheets and drawers |
| `ease-enter` / `ease-exit` / `ease-standard` | Arriving / leaving / between two resting states |
| `ease-spring` | A small control confirming a tap. Never layout |

- **One after another.** Siblings that appear together use `sequence` (30ms apart, at most six steps). A list inside a page continues the page's sequence through `sequence-groups`.
- **Things leave faster than they arrive**, and nothing waits for something else to leave.
- **Motion says where something came from.** Menus grow from their button, sheets rise from the edge, calendars slide in the direction of travel (`usePeriodMotion`).
- **Going back does not re-enter.** Back shows the page at rest; a page seen before arrives as one piece.
- **An interrupted movement continues from where it is.** Transitions, not keyframes, for anything a person can reverse.
- **Nothing shoves the page.** An `Alert` that turns up later makes room for itself (`make-room`), so what is below slides down.
- **Reduced motion is one rule** in `motion.css` that sets the tokens to zero. Do not write `motion-reduce:` in components.
- In a transition list, name `scale`, `translate` and `rotate`: `transform` does not cover Tailwind's versions.
- Check a new movement frame by frame on a phone, opening, closing, and closing halfway through opening.

## 12. Layers

`z-overlay` (sheets, dialogs, command menu), `z-popup` (menus, selects, popovers),
`z-prompt` (confirmations, tooltips), `z-toast`. Inside a page stay within `z-0`–`z-30`.
`test/packages/ui/src/design-rules.test.ts` checks this and the other rules that a search can find.

## 13. Anti-patterns to remove on sight

- `min-h-11` / `py-2` height-by-padding on controls → `h-control`.
- Gray-filled inputs (`bg-secondary`) → white with `border-primary`.
- `rounded-md` buttons or `rounded` cards → per §3.
- Vertical cell borders in tables.
- 40px avatars in list rows → `sm`.
- `title-h5` page titles inside the shell → `title-h6`.
- Date + time ghost controls each stretched to half the value column → one compact pair (§8 MetaRow).
- Stacked toolbars above a calendar → one toolbar row (§10 Work).
- Fully tinted agenda cards or pill buttons in MOC Request → neutral rows with a coloured icon tile; `rounded-lg` buttons.
- Placeholders that repeat the field label.
- Three-line list rows on desktop.
- Pill `Tabs` used as a view switcher → `SegmentedControl`.
- Hard-coded colours (`text-neutral-500`, `bg-white`, hex) → tokens.
- Overlay footers with left-aligned or full-width desktop buttons.
- Section gaps other than 24/32px; card paddings other than 12/16px.
- Arbitrary text sizes below 12px (`text-[9px]`, `text-[10px]`, `text-[11px]`).
- A disabled primary action that only means "the form is not valid yet": keep it pressable and explain on press.
- Per-cell tab stops in a grid: one roving tab stop, arrow keys inside.
