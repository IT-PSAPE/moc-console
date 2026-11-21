import { GroupedList } from "@moc/ui/components/display/grouped-list";
import { Indicator } from "@moc/ui/components/display/indicator";
import type { Request } from "@moc/types/requests";
import { statusColor, statusGroups, statusLabel } from "@moc/types/requests";
import { RequestListRow } from "./request-list-row";

const requestListGroups = [...statusGroups, { key: "archived", label: statusLabel.archived, color: statusColor.archived }] as const;

export function RequestListView({ onSelect, requests }: { onSelect: (request: Request) => void; requests: Request[] }) {
    function renderRequest(request: Request) {
        return <RequestListRow key={request.id} request={request} onSelect={onSelect} />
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
