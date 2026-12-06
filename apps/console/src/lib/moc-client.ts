import { createMocClient } from "@moc/sdk"
import { observePlatformRequest } from "./platform-session-failure"
import { observeWorkspaceRequest } from "./workspace-permission-failure"

export const moc = createMocClient("", { observePlatformRequest, observeWorkspaceRequest })
