export function workspaceResourceKey(workspaceId: string | null, resource: string) {
  return ['workspace', workspaceId, resource] as const
}
