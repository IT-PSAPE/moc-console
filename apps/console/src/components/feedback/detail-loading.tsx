import { ReturnLink } from '@/components/routing/return-link'
import { Page } from '@moc/ui/components/layout/page'
import { DetailPage } from '@moc/ui/components/layout/detail-page'
import { useDetailReturn } from '@/hooks/use-detail-return'

type DetailLoadingProps = { fallbackHref: string; fallbackLabel: string }

/** Detail page frame while the record loads: the back link is usable straight away and the loader sits in the content region. */
export function DetailLoading({ fallbackHref, fallbackLabel }: DetailLoadingProps) {
  const back = useDetailReturn(fallbackHref, fallbackLabel)

  return (
    <DetailPage>
      <DetailPage.Back render={<ReturnLink to={back.href} />}>{back.label}</DetailPage.Back>
      <Page.ContentLoading />
    </DetailPage>
  )
}
