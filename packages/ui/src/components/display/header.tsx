import { cn } from '@moc/utils/cn';

function HeaderRoot({ children, className }: { children?: React.ReactNode; className?: string}) {
    return (
        <div className={cn("flex items-center w-full", className)}>
                {children}
        </div>
    );
}


function HeaderLead({ children, className }: { children?: React.ReactNode; className?: string }) {
    return (
        <div className={cn("flex min-w-0 flex-col items-start flex-1", className)}>
            {children}
        </div>
    )
}

function HeaderTrail({ children, className }: { children?: React.ReactNode; className?: string }) {
    return (
        <div className={cn("flex", className)}>
            {children}
        </div>
    )
}

export const Header = Object.assign(HeaderRoot, {
    Lead: HeaderLead,
    Trail: HeaderTrail,
})
