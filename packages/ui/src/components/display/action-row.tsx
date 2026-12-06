import { cn } from "@moc/utils/cn";
import type { HTMLAttributes } from "react";

/**
 * Composition: Root > Main + Action?.
 *
 * Main holds the row's own interactive surface (a card button or link) and
 * Action holds a one-tap control beside it. They are siblings because a button
 * cannot nest inside another button or link. The row highlights as one unit.
 */
function ActionRowRoot({ children, className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("@container/action-row flex w-full min-w-0 items-center transition-colors hover:bg-secondary motion-reduce:transition-none", className)} {...props}>{children}</div>;
}

function ActionRowMain({ children, className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("min-w-0 flex-1 [&>*]:hover:!bg-transparent [&>*]:active:!bg-transparent [&>*]:focus-visible:-outline-offset-2", className)} {...props}>{children}</div>;
}

function ActionRowAction({ children, className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("flex shrink-0 items-center pr-3", className)} {...props}>{children}</div>;
}

export const ActionRow = {
  Root: ActionRowRoot,
  Main: ActionRowMain,
  Action: ActionRowAction,
};
