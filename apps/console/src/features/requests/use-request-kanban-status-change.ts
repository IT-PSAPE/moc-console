import type { Request, Status } from "@moc/types/requests";
import { statusGroups } from "@moc/types/requests";
import { updateRequestStatus } from "@/data/mutate-requests";
import { useKanbanStatusChange } from "@/hooks/use-kanban-status-change";
import { useRequests } from "./request-provider";
import { fetchRequestById } from "@/data/fetch-requests";

function getRequestStatus(request: Request) { return request.status; }
function setRequestStatus(request: Request, status: Status) { return { ...request, status }; }
function getRequestStatusLabel(status: Status) { return statusGroups.find((group) => group.key === status)?.label ?? status; }

export function useRequestKanbanStatusChange() {
    const { actions: { syncRequest, removeRequest } } = useRequests();

    return useKanbanStatusChange<Request, Status>({
        dataKey: "request",
        resources: ["requests", "requests:active", "requests:archived"],
        getStatus: getRequestStatus,
        setStatus: setRequestStatus,
        sync: syncRequest,
        requiresVersion: true,
        persist: updateRequestStatus,
        read: fetchRequestById,
        remove: removeRequest,
        statusLabel: getRequestStatusLabel,
        errorMessage: "The request status could not be updated.",
    });
}
