import { updateRequest } from "@/data/mutate-requests";
import { useEditableStore } from "@/hooks/use-editable-store";
import type { Request } from "@moc/types/requests";

type UseRequestStoreOptions = {
  scope?: string;
  syncRequest?: (request: Request) => void;
};

export function useRequestStore(initialRequest: Request, options?: UseRequestStoreOptions) {
  return useEditableStore(initialRequest, {
    persist: updateRequest,
    errorMessage: "Request could not be saved. Please review the request details and try again.",
    sync: options?.syncRequest,
    scope: options?.scope,
  });
}
