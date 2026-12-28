import { ArrowLeft } from '@moc/ui/icons'
import { Button } from '@moc/ui/components/controls/button'
import { Paragraph, Title } from '@moc/ui/components/display/text'
import { usePublicRouteHeading } from '@/features/hooks/use-public-route-heading'

type FlowHeaderProps = {
  title: string
  description?: string
  onBack: () => void
}

export function FlowHeader({ title, description, onBack }: FlowHeaderProps) {
  const headingRef = usePublicRouteHeading(title)

  return (
    <header className="grid grid-cols-[10rem_minmax(0,1fr)_10rem] items-start gap-4 landscape:grid-cols-1">
      <Button variant="ghost" icon={<ArrowLeft />} onClick={onBack} className="-ml-3 w-fit">Back</Button>
      <div className="flex min-w-0 flex-col gap-1 text-center landscape:text-left">
        <Title.h1 ref={headingRef} tabIndex={-1} className="title-h5 scroll-mt-20 outline-none">{title}</Title.h1>
        {description && <Paragraph.sm className="text-secondary">{description}</Paragraph.sm>}
      </div>
    </header>
  )
}
