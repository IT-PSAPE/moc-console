import { Separator } from "@base-ui/react/separator";
import { cn } from "@moc/utils/cn";
import type { HTMLAttributes } from "react";

export function Divider({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
    return (
        <Separator className={cn("h-px w-full shrink-0 bg-border-secondary", className)} {...props} />
    )
}
