import { createElement, forwardRef } from 'react'
import {
    ArrowClockwise as PhosphorArrowClockwise,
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

export const ArrowClockwise = /*#__PURE__*/ regular(PhosphorArrowClockwise, 'ArrowClockwise')
export const ArrowCounterClockwise = /*#__PURE__*/ regular(PhosphorArrowCounterClockwise, 'ArrowCounterClockwise')
export const ArrowLeft = /*#__PURE__*/ regular(PhosphorArrowLeft, 'ArrowLeft')
export const ArrowRight = /*#__PURE__*/ regular(PhosphorArrowRight, 'ArrowRight')
export const ArrowsClockwise = /*#__PURE__*/ regular(PhosphorArrowsClockwise, 'ArrowsClockwise')
export const ArrowsIn = /*#__PURE__*/ regular(PhosphorArrowsIn, 'ArrowsIn')
export const ArrowsOut = /*#__PURE__*/ regular(PhosphorArrowsOut, 'ArrowsOut')
export const ArrowUpRight = /*#__PURE__*/ regular(PhosphorArrowUpRight, 'ArrowUpRight')
export const ArrowUUpRight = /*#__PURE__*/ regular(PhosphorArrowUUpRight, 'ArrowUUpRight')
export const CaretDown = /*#__PURE__*/ regular(PhosphorCaretDown, 'CaretDown')
export const CaretLeft = /*#__PURE__*/ regular(PhosphorCaretLeft, 'CaretLeft')
export const CaretRight = /*#__PURE__*/ regular(PhosphorCaretRight, 'CaretRight')
export const Check = /*#__PURE__*/ regular(PhosphorCheck, 'Check')
export const Code = /*#__PURE__*/ regular(PhosphorCode, 'Code')
export const DotsSix = /*#__PURE__*/ regular(PhosphorDotsSix, 'DotsSix')
export const DotsThree = /*#__PURE__*/ regular(PhosphorDotsThree, 'DotsThree')
export const DotsThreeVertical = /*#__PURE__*/ regular(PhosphorDotsThreeVertical, 'DotsThreeVertical')
export const FunnelSimple = /*#__PURE__*/ regular(PhosphorFunnelSimple, 'FunnelSimple')
export const Hash = /*#__PURE__*/ regular(PhosphorHash, 'Hash')
export const LinkBreak = /*#__PURE__*/ regular(PhosphorLinkBreak, 'LinkBreak')
export const List = /*#__PURE__*/ regular(PhosphorList, 'List')
export const ListBullets = /*#__PURE__*/ regular(PhosphorListBullets, 'ListBullets')
export const ListChecks = /*#__PURE__*/ regular(PhosphorListChecks, 'ListChecks')
export const Minus = /*#__PURE__*/ regular(PhosphorMinus, 'Minus')
export const Playlist = /*#__PURE__*/ regular(PhosphorPlaylist, 'Playlist')
export const Plus = /*#__PURE__*/ regular(PhosphorPlus, 'Plus')
export const Pulse = /*#__PURE__*/ regular(PhosphorPulse, 'Pulse')
export const Repeat = /*#__PURE__*/ regular(PhosphorRepeat, 'Repeat')
export const SignOut = /*#__PURE__*/ regular(PhosphorSignOut, 'SignOut')
export const TextB = /*#__PURE__*/ regular(PhosphorTextB, 'TextB')
export const TextItalic = /*#__PURE__*/ regular(PhosphorTextItalic, 'TextItalic')
export const TextStrikethrough = /*#__PURE__*/ regular(PhosphorTextStrikethrough, 'TextStrikethrough')
export const TextUnderline = /*#__PURE__*/ regular(PhosphorTextUnderline, 'TextUnderline')
export const UploadSimple = /*#__PURE__*/ regular(PhosphorUploadSimple, 'UploadSimple')
export const X = /*#__PURE__*/ regular(PhosphorX, 'X')
