import { createElement, forwardRef } from 'react'
import {
    ArrowCounterClockwise as PhosphorArrowCounterClockwise,
    ArrowLeft as PhosphorArrowLeft,
    ArrowRight as PhosphorArrowRight,
    ArrowsClockwise as PhosphorArrowsClockwise,
    ArrowsIn as PhosphorArrowsIn,
    ArrowsOut as PhosphorArrowsOut,
    ArrowUpRight as PhosphorArrowUpRight,
    ArrowUUpRight as PhosphorArrowUUpRight,
    CaretDown as PhosphorCaretDown,
    CaretLeft as PhosphorCaretLeft,
    CaretRight as PhosphorCaretRight,
    Check as PhosphorCheck,
    Code as PhosphorCode,
    DotsSix as PhosphorDotsSix,
    DotsThree as PhosphorDotsThree,
    DotsThreeVertical as PhosphorDotsThreeVertical,
    FunnelSimple as PhosphorFunnelSimple,
    Hash as PhosphorHash,
    LinkBreak as PhosphorLinkBreak,
    List as PhosphorList,
    ListBullets as PhosphorListBullets,
    ListChecks as PhosphorListChecks,
    Minus as PhosphorMinus,
    Playlist as PhosphorPlaylist,
    Plus as PhosphorPlus,
    Pulse as PhosphorPulse,
    Repeat as PhosphorRepeat,
    SignOut as PhosphorSignOut,
    TextB as PhosphorTextB,
    TextItalic as PhosphorTextItalic,
    TextStrikethrough as PhosphorTextStrikethrough,
    TextUnderline as PhosphorTextUnderline,
    UploadSimple as PhosphorUploadSimple,
    X as PhosphorX,
    type Icon,
    type IconProps,
} from '@phosphor-icons/react'

export * from '@phosphor-icons/react'

// Single-stroke glyphs have no enclosed shape, so the duotone weight paints an
// unintended backing panel behind them. They default to the regular weight;
// every other icon inherits the app's duotone IconContext.
function regular(Glyph: Icon, name: string): Icon {
    const RegularGlyph = forwardRef<SVGSVGElement, IconProps>(function RegularGlyph(props, ref) {
        return createElement(Glyph, { weight: 'regular', ...props, ref })
    })
    RegularGlyph.displayName = name
    return RegularGlyph
}

export const ArrowCounterClockwise = regular(PhosphorArrowCounterClockwise, 'ArrowCounterClockwise')
export const ArrowLeft = regular(PhosphorArrowLeft, 'ArrowLeft')
export const ArrowRight = regular(PhosphorArrowRight, 'ArrowRight')
export const ArrowsClockwise = regular(PhosphorArrowsClockwise, 'ArrowsClockwise')
export const ArrowsIn = regular(PhosphorArrowsIn, 'ArrowsIn')
export const ArrowsOut = regular(PhosphorArrowsOut, 'ArrowsOut')
export const ArrowUpRight = regular(PhosphorArrowUpRight, 'ArrowUpRight')
export const ArrowUUpRight = regular(PhosphorArrowUUpRight, 'ArrowUUpRight')
export const CaretDown = regular(PhosphorCaretDown, 'CaretDown')
export const CaretLeft = regular(PhosphorCaretLeft, 'CaretLeft')
export const CaretRight = regular(PhosphorCaretRight, 'CaretRight')
export const Check = regular(PhosphorCheck, 'Check')
export const Code = regular(PhosphorCode, 'Code')
export const DotsSix = regular(PhosphorDotsSix, 'DotsSix')
export const DotsThree = regular(PhosphorDotsThree, 'DotsThree')
export const DotsThreeVertical = regular(PhosphorDotsThreeVertical, 'DotsThreeVertical')
export const FunnelSimple = regular(PhosphorFunnelSimple, 'FunnelSimple')
export const Hash = regular(PhosphorHash, 'Hash')
export const LinkBreak = regular(PhosphorLinkBreak, 'LinkBreak')
export const List = regular(PhosphorList, 'List')
export const ListBullets = regular(PhosphorListBullets, 'ListBullets')
export const ListChecks = regular(PhosphorListChecks, 'ListChecks')
export const Minus = regular(PhosphorMinus, 'Minus')
export const Playlist = regular(PhosphorPlaylist, 'Playlist')
export const Plus = regular(PhosphorPlus, 'Plus')
export const Pulse = regular(PhosphorPulse, 'Pulse')
export const Repeat = regular(PhosphorRepeat, 'Repeat')
export const SignOut = regular(PhosphorSignOut, 'SignOut')
export const TextB = regular(PhosphorTextB, 'TextB')
export const TextItalic = regular(PhosphorTextItalic, 'TextItalic')
export const TextStrikethrough = regular(PhosphorTextStrikethrough, 'TextStrikethrough')
export const TextUnderline = regular(PhosphorTextUnderline, 'TextUnderline')
export const UploadSimple = regular(PhosphorUploadSimple, 'UploadSimple')
export const X = regular(PhosphorX, 'X')
