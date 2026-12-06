import { InlineEditableText } from "@moc/ui/components/form/inline-editable-text";
import { cn } from "@moc/utils/cn";

type RequestTitleProps = {
  value: string;
  onChange: (value: string) => void;
  className?: string;
  disabled?: boolean;
};

export function RequestTitle({ value, onChange, className, disabled }: RequestTitleProps) {
  return <InlineEditableText wrap aria-label="Request title" disabled={disabled} value={value} onSave={onChange} className={cn(className, disabled && "disabled:cursor-default disabled:text-tertiary disabled:opacity-80")} />;
}
