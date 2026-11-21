import { Section } from "@moc/ui/components/display/section";
import { Paragraph } from "@moc/ui/components/display/text";
import type { Request } from "@moc/types/requests";

export function RequestFlow({ request }: { request: Request }) {
  if (!request.flow) return null;
  return (
    <div>
      <Section.Header size="sm" headingLevel="h2" title="Flow of events" />
      <Paragraph.sm className="whitespace-pre-wrap text-tertiary [overflow-wrap:anywhere]">{request.flow}</Paragraph.sm>
    </div>
  );
}
