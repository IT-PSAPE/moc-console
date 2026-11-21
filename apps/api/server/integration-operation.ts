import { captureIntegrationGeneration, IntegrationConnectionChangedError, type IntegrationProvider } from "@moc/backend/integrations/connection-generation"
import { isUuid } from "./notifications/signed-ingest.js"

export async function resolveIntegrationGeneration(provider: IntegrationProvider, workspaceId: string, captured?: string): Promise<string> {
  if (captured !== undefined) {
    if (!isUuid(captured)) throw new IntegrationConnectionChangedError()
    return captured
  }
  return captureIntegrationGeneration(provider, workspaceId)
}

export async function checkIntegrationGeneration(provider: IntegrationProvider, workspaceId: string, captured: string): Promise<void> {
  if (await captureIntegrationGeneration(provider, workspaceId) !== captured) throw new IntegrationConnectionChangedError()
}
