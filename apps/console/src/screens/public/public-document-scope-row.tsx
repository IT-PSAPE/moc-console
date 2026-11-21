import { Card } from "@moc/ui/components/display/card";
import { Paragraph } from "@moc/ui/components/display/text";

export function PublicDocumentScopeRow({ scope, reason }: { scope: string; reason: string }) {
  return (
    <Card.Content className="grid grid-cols-[10rem_minmax(0,1fr)] gap-4 px-4 py-2 [overflow-wrap:anywhere] portrait:grid-cols-1 portrait:gap-1">
      <code className="paragraph-sm font-mono text-primary">{scope}</code>
      <Paragraph.sm className="text-tertiary">{reason}</Paragraph.sm>
    </Card.Content>
  )
}
