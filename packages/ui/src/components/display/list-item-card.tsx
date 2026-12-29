import { cn } from "@moc/utils/cn";
import type { HTMLAttributes, ReactNode } from "react";
import { Warning, WarningCircle } from "../../icons";
import { Tooltip } from "../overlays/tooltip";

/**
 * Composition: Root > Leading? + Content(TitleRow(Title + Issue?) | Title, Subtitle?, Meta?) + Trailing?.
 *
 * A list row is one title, one meta line and at most one action. Status the
 * surrounding group, column or tab already shows is not repeated on the row;
 * a problem is marked with `Issue` next to the title, whose tooltip carries
 * the exact reason.
 *
 * Leading sits on the left, Content holds the title and properties, and
 * Trailing pins additional content to the right. For a clickable row with
 * an independent action, compose ActionRow outside the row trigger and
 * place the action in its own sibling slot.
 *
 * Root is a container (`@container/row`). When the row itself is narrower than
 * 36rem — a kanban card, a drawer, a phone — Trailing drops onto its own line
 * under Content and left-aligns, so Content never gets squeezed. This is a
 * container query, not a viewport tier, so it works inside narrow columns on
 * desktop too. Accessory is the slot for one icon-sized control or a chevron,
 * which always fits beside Content and never drops.
 */
function ListItemCardRoot({ children, className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={cn("@container/row flex w-full min-w-0 flex-wrap items-center gap-x-3 gap-y-2 px-4 py-2 min-h-14 landscape:px-3", className)} {...props}>
      {children}
    </div>
  );
}

// `*:size-4` only targets a bare icon — many rows instead put a sized
// `UserAvatar`/`Avatar` (or a control like `Toggle`) in Leading, so it is not
// forced on every child; icon-tile consumers get it via `[&_svg]:size-4`.
function ListItemCardLeading({ children, className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={cn("flex size-8 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-secondary text-tertiary [&_svg]:size-4", className)} {...props}>
      {children}
    </div>
  );
}

function ListItemCardContent({ children, className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={cn("flex min-w-0 flex-1 basis-40 flex-col justify-center gap-0.5", className)} {...props}>
      {children}
    </div>
  );
}

function ListItemCardTitle({ children, className, wrap, ...props }: HTMLAttributes<HTMLSpanElement> & { wrap?: boolean }) {
  return <span className={cn("min-w-0 label-sm", wrap ? "line-clamp-2 wrap-anywhere whitespace-normal" : "block truncate", className)} {...props}>{children}</span>;
}

// Title plus an optional Issue marker, kept on one line.
function ListItemCardTitleRow({ children, className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("flex min-w-0 items-center gap-1.5", className)} {...props}>{children}</div>;
}

type ListItemCardIssueTone = "error" | "warning";

const issueTones: Record<ListItemCardIssueTone, { icon: typeof WarningCircle; className: string }> = {
  error: { icon: WarningCircle, className: "text-error" },
  warning: { icon: Warning, className: "text-warning" },
};

type ListItemCardIssueProps = { label: string; tone?: ListItemCardIssueTone };

// Marks a row that needs attention. The reason shows on hover (desktop) and is
// part of the row's text for assistive tech; the row itself opens the record.
function ListItemCardIssue({ label, tone = "error" }: ListItemCardIssueProps) {
  const { icon: Icon, className } = issueTones[tone];
  return (
    <Tooltip.Root>
      <Tooltip.Trigger>
        <span className={cn("inline-flex shrink-0 *:size-4", className)}>
          <Icon aria-hidden="true" />
          <span className="sr-only">{label}</span>
        </span>
      </Tooltip.Trigger>
      <Tooltip.Content>{label}</Tooltip.Content>
    </Tooltip.Root>
  );
}

function ListItemCardSubtitle({ children, className, ...props }: HTMLAttributes<HTMLParagraphElement>) {
  return <p className={cn("paragraph-sm truncate text-tertiary", className)} {...props}>{children}</p>;
}

function ListItemCardMeta({ children, className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={cn("flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 paragraph-xs text-tertiary", className)} {...props}>
      {children}
    </div>
  );
}

type ListItemCardMetaItemProps = HTMLAttributes<HTMLSpanElement> & {
  icon?: ReactNode;
  wrap?: boolean;
};

function ListItemCardMetaItem({ children, className, icon, wrap, ...props }: ListItemCardMetaItemProps) {
  return (
    <span className={cn("flex min-w-0 gap-1", wrap ? "items-start" : "items-center", className)} {...props}>
      {icon && <span className="shrink-0 *:size-3.5">{icon}</span>}
      <span className={wrap ? "min-w-0 wrap-anywhere whitespace-normal" : "truncate"}>{children}</span>
    </span>
  );
}

function ListItemCardTrailing({ children, className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={cn("flex shrink-0 flex-wrap items-center justify-end gap-3 @max-[36rem]/row:basis-full @max-[36rem]/row:justify-start", className)} {...props}>
      {children}
    </div>
  );
}

function ListItemCardAccessory({ children, className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("flex shrink-0 items-center gap-2", className)} {...props}>{children}</div>;
}

export const ListItemCard = Object.assign(ListItemCardRoot, {
  Accessory: ListItemCardAccessory,
  Content: ListItemCardContent,
  Issue: ListItemCardIssue,
  Leading: ListItemCardLeading,
  Meta: ListItemCardMeta,
  MetaItem: ListItemCardMetaItem,
  Root: ListItemCardRoot,
  Subtitle: ListItemCardSubtitle,
  Title: ListItemCardTitle,
  TitleRow: ListItemCardTitleRow,
  Trailing: ListItemCardTrailing,
});
