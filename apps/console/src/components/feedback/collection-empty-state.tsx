import { Button } from "@moc/ui/components/controls/button";
import { EmptyState } from "@moc/ui/components/feedback/empty-state";
import type { ReactNode } from "react";

type CollectionEmptyStateProps = {
  icon: ReactNode;
  title: string;
  filteredTitle: string;
  isFiltered: boolean;
  onReset?: () => void;
};

export function CollectionEmptyState({ icon, title, filteredTitle, isFiltered, onReset }: CollectionEmptyStateProps) {
  return (
    <EmptyState
      icon={icon}
      title={isFiltered ? filteredTitle : title}
      action={isFiltered && onReset && <Button variant="secondary" onClick={onReset}>Reset filters</Button>}
    />
  );
}
