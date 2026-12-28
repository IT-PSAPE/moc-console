import type { ReactNode } from 'react'

type BootScreenProps = { label: string; children: ReactNode }

/**
 * The full-screen wait before an app can show anything of its own. Each
 * index.html carries the same markup inside `#root`, so it is on screen before
 * the script has loaded and React takes over without a visible change.
 */
export function BootScreen({ label, children }: BootScreenProps) {
    return (
        <main className="flex min-h-dvh items-center justify-center bg-primary">
            {children}
            <span role="status" className="sr-only">{label}</span>
        </main>
    )
}
