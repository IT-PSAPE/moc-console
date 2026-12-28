import type { ComponentPropsWithRef, ComponentPropsWithoutRef } from "react"
import { cn } from "@moc/utils/cn"

type TitleH1Props = ComponentPropsWithRef<"h1">
type TitleH5Props = ComponentPropsWithoutRef<"h5">
type TitleH6Props = ComponentPropsWithoutRef<"h6">

type ParagraphProps = ComponentPropsWithoutRef<"p">
type LabelProps = ComponentPropsWithoutRef<"span">

// h1 is the heading of a page. Every page title is one size, `title-h5`.
function TitleH1({ children, className, ...props }: TitleH1Props) {
    return (
        <h1 className={cn("title-h5", className)} {...props}>{children}</h1>
    )
}

function TitleH5({ children, className, ...props }: TitleH5Props) {
    return (
        <h5 className={cn("title-h5", className)} {...props}>{children}</h5>
    )
}

function TitleH6({ children, className, ...props }: TitleH6Props) {
    return (
        <h6 className={cn("title-h6", className)} {...props}>{children}</h6>
    )
}

function ParagraphMd({ children, className, ...props }: ParagraphProps) {
    return (
        <p className={cn("paragraph-md", className)} {...props}>{children}</p>
    )
}

function ParagraphSm({ children, className, ...props }: ParagraphProps) {
    return (
        <p className={cn("paragraph-sm", className)} {...props}>{children}</p>
    )
}

function ParagraphXs({ children, className, ...props }: ParagraphProps) {
    return (
        <p className={cn("paragraph-xs", className)} {...props}>{children}</p>
    )
}

function LabelBg({ children, className, ...props }: LabelProps) {
    return (
        <span className={cn("label-bg", className)} {...props}>{children}</span>
    )
}

function LabelMd({ children, className, ...props }: LabelProps) {
    return (
        <span className={cn("label-md", className)} {...props}>{children}</span>
    )
}

function LabelSm({ children, className, ...props }: LabelProps) {
    return (
        <span className={cn("label-sm", className)} {...props}>{children}</span>
    )
}

function LabelXs({ children, className, ...props }: LabelProps) {
    return (
        <span className={cn("label-xs", className)} {...props}>{children}</span>
    )
}

export function TextBlock({ children, className, ...props }: LabelProps) {
    return (
        <span className={cn(className)} {...props}>{children}</span>
    )
}

export const Title = {
    h1: TitleH1,
    h5: TitleH5,
    h6: TitleH6,
}

export const Paragraph = {
    md: ParagraphMd,
    sm: ParagraphSm,
    xs: ParagraphXs,
}

export const Label = {
    bg: LabelBg,
    md: LabelMd,
    sm: LabelSm,
    xs: LabelXs,
}
