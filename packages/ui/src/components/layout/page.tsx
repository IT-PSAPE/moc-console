import { cn } from '@moc/utils/cn'
import type { HTMLAttributes, ReactNode, Ref } from 'react'
import { ListSkeleton } from '../display/list-skeleton'
import { DelayedVisibility } from '../feedback/delayed-visibility'
import { Spinner } from '../feedback/spinner'

type PageWidth = 'wide' | 'standard' | 'readable'

const widthClassName: Record<PageWidth, string> = {
    wide: 'max-w-content',
    standard: 'max-w-content-md',
    readable: 'max-w-content-sm',
}

type PageContainerProps = HTMLAttributes<HTMLDivElement> & {
    width?: PageWidth
}

type PageMainProps = Omit<HTMLAttributes<HTMLElement>, 'width'> & { width?: PageWidth | 'full'; ref?: Ref<HTMLElement> }

function PageRoot({ children, className, ...props }: HTMLAttributes<HTMLElement>) {
    return (
        <section className={cn('min-w-0 sequence', className)} {...props}>
            {children}
        </section>
    )
}

function PageContainer({ children, className, width = 'wide', ...props }: PageContainerProps) {
    return (
        <div className={cn('mx-auto w-full pr-[max(var(--spacing-page-gutter),env(safe-area-inset-right))] pl-[max(var(--spacing-page-gutter),env(safe-area-inset-left))]', widthClassName[width], className)} {...props}>
            {children}
        </div>
    )
}

type PageHeaderProps = HTMLAttributes<HTMLElement> & {
    /** Match the width passed to `Page.Content` so title and content share a left edge. */
    width?: PageWidth
}

function PageHeader({ children, className, width = 'wide', ...props }: PageHeaderProps) {
    return (
        <header className={cn('@container/page-header mx-auto flex w-full min-h-control flex-wrap items-center gap-3 pt-page-top pr-[max(var(--spacing-page-gutter),env(safe-area-inset-right))] pb-4 pl-[max(var(--spacing-page-gutter),env(safe-area-inset-left))]', widthClassName[width], className)} {...props}>
            {children}
        </header>
    )
}

function PageHeading({ children, className, ...props }: HTMLAttributes<HTMLDivElement>) {
    return (
        <div className={cn('flex min-w-0 max-w-full flex-[1_0_auto] flex-col gap-1', className)} {...props}>
            {children}
        </div>
    )
}

function PageTitle({ children, className, ...props }: HTMLAttributes<HTMLHeadingElement>) {
    return (
        <h1 tabIndex={-1} className={cn('title-h6 text-pretty outline-none', className)} {...props}>
            {children}
        </h1>
    )
}

function PageDescription({ children, className, ...props }: HTMLAttributes<HTMLParagraphElement>) {
    return (
        <p className={cn('paragraph-sm max-w-2xl text-pretty text-tertiary', className)} {...props}>
            {children}
        </p>
    )
}

function PageActions({ children, className, ...props }: HTMLAttributes<HTMLDivElement>) {
    return (
        <div className={cn('flex shrink-0 items-center gap-2', className)} {...props}>
            {children}
        </div>
    )
}

function PageControls({ children, className, ...props }: HTMLAttributes<HTMLDivElement>) {
    return (
        <div className={cn('flex min-w-0 flex-wrap items-center justify-end gap-2 landscape:w-full [&>[data-ui-control]]:w-64 [&>[data-ui-control]]:max-w-64 [&>[data-ui-control]]:grow [&>[data-ui-control]]:basis-32 landscape:[&>[data-ui-control]]:w-auto landscape:[&>[data-ui-control]]:max-w-full landscape:[&>[data-ui-control]]:min-w-0 landscape:[&>[data-ui-control]]:flex-1', className)} {...props}>
            {children}
        </div>
    )
}

function PageToolbar({ children, className, ...props }: PageContainerProps) {
    return (
        <PageContainer className={cn('flex items-center gap-2 pb-4', className)} {...props}>
            {children}
        </PageContainer>
    )
}

function PageContent({ children, className, ...props }: PageContainerProps) {
    return (
        <PageContainer className={cn('pb-[max(1.5rem,env(safe-area-inset-bottom))]', className)} {...props}>
            {children}
        </PageContainer>
    )
}

function PageMain({ children, className, width = 'full', ref, ...props }: PageMainProps) {
    const widthClass = width === 'full' ? 'max-w-none' : widthClassName[width]
    return <main ref={ref} className={cn('min-w-0', widthClass, className)} {...props}>{children}</main>
}

function PageLoading({ className, ...props }: HTMLAttributes<HTMLElement>) {
    return <section className={cn('flex min-h-[calc(100dvh-var(--spacing-header)-1rem)] items-center justify-center landscape:min-h-[calc(100dvh-var(--spacing-header))]', className)} {...props}><DelayedVisibility><Spinner size="lg" /></DelayedVisibility></section>
}

/** Inline loader for a content region of unknown shape, so the header and toolbar stay visible while data arrives. */
function PageContentLoading({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
    return <div className={cn('flex min-h-[40dvh] items-center justify-center', className)} {...props}><DelayedVisibility><Spinner size="lg" /></DelayedVisibility></div>
}

/** The same for a collection: rows hold their place, so the page does not jump when the records arrive. */
function PageCollectionLoading({ label = 'Loading' }: { label?: string }) {
    return <div className="min-h-[40dvh]"><DelayedVisibility delay={120}><ListSkeleton label={label} /></DelayedVisibility></div>
}

/** A whole page that only says one thing: not found, no access, couldn't load. */
function PageMessage({ children }: { children: ReactNode }) {
    return <PageRoot><PageContent width="standard" className="py-16">{children}</PageContent></PageRoot>
}

function PageCollectionContent({ children, className, ...props }: Omit<PageContainerProps, 'width'>) {
    return (
        <PageContainer className={cn('max-w-none pb-[max(1.5rem,env(safe-area-inset-bottom))]', className)} {...props}>
            {children}
        </PageContainer>
    )
}

export const Page = Object.assign(PageRoot, {
    Actions: PageActions,
    Container: PageContainer,
    CollectionContent: PageCollectionContent,
    CollectionLoading: PageCollectionLoading,
    Content: PageContent,
    ContentLoading: PageContentLoading,
    Controls: PageControls,
    Description: PageDescription,
    Header: PageHeader,
    Loading: PageLoading,
    Main: PageMain,
    Message: PageMessage,
    Heading: PageHeading,
    Title: PageTitle,
    Toolbar: PageToolbar,
})
