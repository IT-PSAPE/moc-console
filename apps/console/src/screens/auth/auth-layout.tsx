import type { ReactNode } from "react"
import { BrandMark } from "@moc/ui/components/display/brand-mark"
import { Card } from "@moc/ui/components/display/card"
import { SkipLink } from "@moc/ui/components/navigation/skip-link"
import { Paragraph } from "@moc/ui/components/display/text"
import landscape from "@/features/overview/daily-quote-landscape.webp"

type AuthLayoutProps = {
    children: ReactNode
}

export function AuthLayout({ children }: AuthLayoutProps) {
    return (
        <div className="grid min-h-dvh grid-cols-[minmax(0,1fr)_minmax(0,34rem)] bg-secondary landscape:grid-cols-1 landscape:grid-rows-[auto_1fr]">
            <SkipLink />
            <aside aria-hidden="true" className="relative isolate flex items-start overflow-hidden bg-quote-art p-8 landscape:h-36 landscape:items-center landscape:justify-center landscape:p-0">
                <img src={landscape} alt="" className="pointer-events-none absolute inset-0 -z-10 size-full object-cover object-[76%_center] motion-safe:animate-fade-in dark:opacity-50 landscape:object-[84%_center]" />
                <BrandMark className="size-12 rounded-xl shadow-xs" />
            </aside>
            <div className="relative flex items-center justify-center px-page-gutter py-8 landscape:-mt-10 landscape:items-start landscape:pt-0">
                <Card className="w-full max-w-sm gap-5 p-6">
                    <div className="flex flex-col items-center gap-1 text-center">
                        <h1 className="title-h5">MOC Console</h1>
                        <Paragraph.sm className="text-tertiary">
                            Church media production console
                        </Paragraph.sm>
                    </div>
                    <main id="main-content" tabIndex={-1} className="outline-none">
                        {children}
                    </main>
                </Card>
            </div>
        </div>
    )
}
