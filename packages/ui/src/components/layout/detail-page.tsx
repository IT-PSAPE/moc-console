import type { ComponentProps, HTMLAttributes } from "react";
import { cn } from "@moc/utils/cn";
import { ArrowLeft } from '../../icons';
import { Button } from "../controls/button";
import { Divider } from "../display/divider";
import { Header } from "../display/header";
import { Page } from "./page";

// On phones a record opens on its own page, one level deeper than the list, so it arrives from the side.
function DetailPageRoot({ children, className, ...props }: HTMLAttributes<HTMLElement>) {
    return (
        <Page className={cn("*:animate-none landscape:[--enter-x:1.5rem] landscape:[--enter-y:0]", className)} {...props}>
            <Page.Content width="standard" className="px-0 sequence">{children}</Page.Content>
        </Page>
    );
}

function DetailPageHeader({ children, className, ...props }: HTMLAttributes<HTMLDivElement>) {
    return <Header className={cn("px-page-gutter pt-2 pb-4", className)} {...props}>{children}</Header>;
}

function DetailPageBack({ children, className, ...props }: ComponentProps<typeof Button.Link>) {
    return (
        <div className="px-page-gutter pt-3">
            <Button.Link size="sm" className={cn("-ml-2 w-fit gap-1.5 px-2", className)} variant="ghost" icon={<ArrowLeft />} {...props}>{children}</Button.Link>
        </div>
    );
}

function DetailPageSection({ children, className, ...props }: HTMLAttributes<HTMLElement>) {
    return <section className={cn("px-page-gutter py-5", className)} {...props}>{children}</section>;
}

function DetailPageDivider({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
    return <Divider className={cn("my-0", className)} {...props} />;
}

// Docked at the bottom edge, so it appears without moving the field that was just changed.
function DetailPageEditBar({ children, className, ...props }: HTMLAttributes<HTMLDivElement>) {
    return (
        <div role="group" className={cn("sticky bottom-0 z-10 -mb-6 overflow-hidden [--sequence-animation:none]", className)} {...props}>
            <div className="flex animate-slide-in items-center gap-2 border-t border-secondary bg-primary px-page-gutter py-2 [--enter-x:0] [--enter-y:100%] *:flex-1">{children}</div>
        </div>
    );
}

export const DetailPage = Object.assign(DetailPageRoot, {
    Back: DetailPageBack,
    Divider: DetailPageDivider,
    EditBar: DetailPageEditBar,
    Header: DetailPageHeader,
    Section: DetailPageSection,
});
