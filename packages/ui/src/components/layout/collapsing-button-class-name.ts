/** Shrinks a labelled button to its icon in a narrow `Page.Header` or on a phone. */
export const collapsingButtonClassName = [
    'landscape:size-control-lg landscape:gap-0 landscape:px-0 landscape:[&>span:last-child]:sr-only',
    '@max-[36rem]/page-header:size-control @max-[36rem]/page-header:gap-0 @max-[36rem]/page-header:px-0 @max-[36rem]/page-header:[&>span:last-child]:sr-only',
].join(' ')
