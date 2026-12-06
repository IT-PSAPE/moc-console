import { Button } from "@moc/ui/components/controls/button";
import { EmptyState } from "@moc/ui/components/feedback/empty-state";
import type { ReactNode } from "react";

type CollectionEmptyStateProps = {
  icon: ReactNode;
  title: string;
  filteredTitle: string;
  isFiltered: boolean;
  onReset?: () => void;
  /** Set when the list is empty only because a default filter hides records; offers to lift it. */
  hidden?: { title: string; onShowAll: () => void };
};

export function CollectionEmptyState({ icon, title, filteredTitle, isFiltered, onReset, hidden }: CollectionEmptyStateProps) {
  if (hidden) {
    return <EmptyState icon={icon} title={hidden.title} action={<Button variant="secondary" onClick={hidden.onShowAll}>Show all</Button>} />;
  }

  return (
    <EmptyState
      icon={icon}
      title={isFiltered ? filteredTitle : title}
      action={isFiltered && onReset && <Button variant="secondary" onClick={onReset}>Reset filters</Button>}
    />
  );
}
