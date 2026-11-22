import { useParams } from "react-router-dom"
import { useRequestDetailLoader } from "@/features/requests/use-request-detail-loader"
import { useBreadcrumbOverride } from "@moc/ui/components/navigation/breadcrumb"
import { EmptyState } from "@moc/ui/components/feedback/empty-state"
import { Page } from "@moc/ui/components/layout/page"
import { Archive as Drawer } from '@moc/ui/icons'
import { RequestDetailContent } from "./request-detail-content"
import { ResourceLoadError } from "@/components/feedback/resource-load-error"
import { routes } from "@/screens/console-routes"
import { DetailLoading } from "@/components/feedback/detail-loading"

export function RequestDetailScreen() {
  const { id } = useParams<{ id: string }>()
  const detail = useRequestDetailLoader(id)
  useBreadcrumbOverride(id ?? "", detail.state.request?.title)

  if (detail.state.isLoading) return <DetailLoading fallbackHref={`/${routes.requests}`} fallbackLabel="Back to requests" />;

  if (detail.state.error) {
    return <Page><Page.Content width="standard" className="py-16"><ResourceLoadError title="Couldn't load request" error={detail.state.error} onRetry={detail.actions.retry} /></Page.Content></Page>
  }

  if (!detail.state.request) {
    return (
      <Page><Page.Content width="standard" className="py-16">
        <EmptyState headingLevel="h1" icon={<Drawer />} title="Request not found" description="This request may have been deleted, or the link is no longer valid." />
      </Page.Content></Page>
    )
  }

  return <RequestDetailContent request={detail.state.request} syncRequest={detail.actions.syncRequest} />
}
