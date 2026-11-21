import { GroupedList } from "@moc/ui/components/display/grouped-list";
import { Indicator } from "@moc/ui/components/display/indicator";
import type { Request } from "@moc/types/requests";
import { statusColor, statusGroups, statusLabel } from "@moc/types/requests";
import { ResponsiveDetailAction } from "@/features/responsive-detail-action";
import { routes } from "@/screens/console-routes";
import { RequestItemContent } from "./request-item-content";

const requestListGroups = [...statusGroups, { key: "archived", label: statusLabel.archived, color: statusColor.archived }] as const;

export function RequestListView({ onSelect, requests }: { onSelect: (request: Request) => void; requests: Request[] }) {
    function renderRequest(request: Request) {
        function handleSelect() {
            onSelect(request)
        }

        return (
            <ResponsiveDetailAction.Card key={request.id} mobileHref={`/${routes.requests}/${request.id}`} onActivate={handleSelect}>
                <RequestItemContent request={request} />
            </ResponsiveDetailAction.Card>
        )
    }

    function renderGroup(group: (typeof requestListGroups)[number]) {
        const items = requests.filter((request) => request.status === group.key);
        if (items.length === 0) return null;
        return (
            <GroupedList.Group key={group.key}>
                <GroupedList.Header>
                    <Indicator.Dot color={group.color} className="size-2" />
                    <span>{group.label}</span>
                </GroupedList.Header>
                <GroupedList.Content>
                    {items.map(renderRequest)}
                </GroupedList.Content>
            </GroupedList.Group>
        );
    }

    return <GroupedList>{requestListGroups.map(renderGroup)}</GroupedList>;
}
