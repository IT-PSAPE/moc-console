import { describe, expect, it, vi } from "vitest";
import { groupScheduleFailures } from "../../../../../apps/console/src/features/schedule/schedule-failure-groups";

function failure(label: string, error: Error, retry: () => Promise<void> = async () => undefined) {
  return { key: label, label, description: error.message, error, isRetrying: false, retry };
}

describe("schedule source failure groups", () => {
  it("deduplicates concurrent authentication failures and retries every affected source", async () => {
    const retryRequests = vi.fn(async () => undefined);
    const retryEquipment = vi.fn(async () => undefined);
    const retryVenues = vi.fn(async () => undefined);
    const authError = (message: string) => Object.assign(new Error(message), { status: 401, code: "unauthenticated" });

    const groups = groupScheduleFailures([
      failure("requests", authError("Sign in expired"), retryRequests),
      failure("equipment", authError("Sign in expired"), retryEquipment),
      failure("venues", authError("Session required"), retryVenues),
    ]);

    expect(groups).toHaveLength(1);
    expect(groups[0]).toMatchObject({
      title: "Some work data couldn't load",
      description: "requests, equipment, venues: Sign in expired; Session required",
    });
    await groups[0].retry();
    expect(retryRequests).toHaveBeenCalledOnce();
    expect(retryEquipment).toHaveBeenCalledOnce();
    expect(retryVenues).toHaveBeenCalledOnce();
  });

  it("keeps unrelated source errors in separate retry groups", () => {
    const groups = groupScheduleFailures([
      failure("requests", Object.assign(new Error("Offline"), { status: 0, code: "network_error" })),
      failure("equipment", Object.assign(new Error("Forbidden"), { status: 403, code: "forbidden" })),
    ]);

    expect(groups.map(group => group.key)).toEqual([
      "error:0:network_error:offline",
      "auth:403:forbidden",
    ]);
  });
});
