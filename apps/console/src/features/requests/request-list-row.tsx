import { memo } from 'react'
import type { Request } from '@moc/types/requests'
import { ResponsiveDetailAction } from '@/features/responsive-detail-action'
import { routes } from '@/screens/console-routes'
import { RequestItemContent } from './request-item-content'

type RequestListRowProps = { request: Request; onSelect: (value: Request) => void }

/** A list row that only re-renders when its own record changes, not when another record is selected. */
export const RequestListRow = memo(function RequestListRow({ request, onSelect }: RequestListRowProps) {
    function handleSelect() {
        onSelect(request)
    }

    return (
        <ResponsiveDetailAction.Card mobileHref={`/${routes.requests}/${request.id}`} onActivate={handleSelect}>
            <RequestItemContent request={request} />
        </ResponsiveDetailAction.Card>
    )
})
