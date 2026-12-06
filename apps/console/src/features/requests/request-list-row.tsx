import { memo } from 'react'
import type { Request } from '@moc/types/requests'
import { ActionRow } from '@moc/ui/components/display/action-row'
import { ResponsiveDetailAction } from '@/features/responsive-detail-action'
import { routes } from '@/screens/console-routes'
import { RequestItemContent } from './request-item-content'
import { RequestRowActions } from './request-row-actions'

type RequestListRowProps = { request: Request; onSelect: (value: Request) => void }

/** A list row that only re-renders when its own record changes, not when another record is selected. */
export const RequestListRow = memo(function RequestListRow({ request, onSelect }: RequestListRowProps) {
    function handleSelect() {
        onSelect(request)
    }

    return (
        <ActionRow.Root>
            <ActionRow.Main>
                <ResponsiveDetailAction.Card mobileHref={`/${routes.requests}/${request.id}`} onActivate={handleSelect}>
                    <RequestItemContent request={request} />
                </ResponsiveDetailAction.Card>
            </ActionRow.Main>
            <RequestRowActions request={request} />
        </ActionRow.Root>
    )
})
