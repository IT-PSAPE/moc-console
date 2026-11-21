import { Button } from "@moc/ui/components/controls/button";
import { EmptyState } from "@moc/ui/components/feedback/empty-state";
import type { ReactNode } from "react";

type CollectionEmptyStateProps = {
  icon: ReactNode;
  title: string;
  description: string;
  filteredTitle: string;
  isFiltered: boolean;
  onReset?: () => void;
};

export function CollectionEmptyState({ icon, title, description, filteredTitle, isFiltered, onReset }: CollectionEmptyStateProps) {
  return (
    <EmptyState
      icon={icon}
      title={isFiltered ? filteredTitle : title}
      description={isFiltered ? "Change your filters to see more results." : description}
      action={isFiltered && onReset && <Button variant="secondary" onClick={onReset}>Reset filters</Button>}
    />
  );
}
