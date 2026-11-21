import { Button } from "@moc/ui/components/controls/button";
import { EmptyState } from "@moc/ui/components/feedback/empty-state";
import type { ReactNode } from "react";

type ResourceLoadErrorProps = {
  error: Error | string;
  icon?: ReactNode;
  isRetrying?: boolean;
  onRetry: () => void;
  title: string;
};

export function ResourceLoadError({ error, icon, isRetrying = false, onRetry, title }: ResourceLoadErrorProps) {
  const description = typeof error === 'string' ? error : error.message;
  return <EmptyState role="alert" icon={icon} title={title} description={description} action={<Button variant="secondary" onClick={onRetry} disabled={isRetrying} aria-busy={isRetrying || undefined}>{isRetrying ? 'Retrying…' : 'Retry'}</Button>} />;
}
