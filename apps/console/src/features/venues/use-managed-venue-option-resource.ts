import { useEffect } from "react"
import type { Venue, VenueEvent } from "@moc/types/venues"
import { fetchVenues } from "@/data/fetch-venues"
import { fetchVenueEvents } from "@/data/fetch-venue-events"
import { createVenue, setVenueActive, updateVenue } from "@/data/mutate-venues"
import { createVenueEvent, setVenueEventActive, updateVenueEvent } from "@/data/mutate-venue-events"
import { useWorkspace } from "@/lib/workspace-context"
import { useWorkspaceResource } from "@/hooks/use-workspace-resource"
import { isCurrentWorkspaceCacheScope } from '@/data/workspace-cache-scope'
import { loadWorkspaceResource } from '@/data/workspace-resource-cache'
import { queueWorkspaceMutation } from '@/data/workspace-mutation-queue'

type ManagedVenueOption = Venue | VenueEvent

type VenueOptionApi<Option extends ManagedVenueOption> = {
    resource: string
    fetch: (workspaceId: string) => Promise<Option[]>
    create: (name: string, workspaceId: string) => Promise<Option>
    rename: (option: Option, name: string, workspaceId: string) => Promise<Option>
    setActive: (option: Option, active: boolean, workspaceId: string) => Promise<Option>
}

const venueApi: VenueOptionApi<Venue> = {
    resource: "venues",
    fetch: fetchVenues,
    create: (name, workspaceId) => createVenue({ name, description: null }, workspaceId),
    rename: (venue, name, workspaceId) => updateVenue(venue.id, { name, description: venue.description }, workspaceId),
    setActive: async (venue, active, workspaceId) => {
        await setVenueActive(venue.id, active, workspaceId)
        return { ...venue, active }
    },
}

const eventApi: VenueOptionApi<VenueEvent> = {
    resource: "venue-events",
    fetch: fetchVenueEvents,
    create: (name, workspaceId) => createVenueEvent({ name, description: null }, workspaceId),
    rename: (event, name, workspaceId) => updateVenueEvent(event.id, { name, description: event.description }, workspaceId),
    setActive: async (event, active, workspaceId) => {
        await setVenueEventActive(event.id, active, workspaceId)
        return { ...event, active }
    },
}

function useManagedVenueOptionResource<Option extends ManagedVenueOption>(api: VenueOptionApi<Option>) {
    const { currentWorkspaceId } = useWorkspace()
    const { data: options, error, isLoading, isInitialLoading, load, cacheScope, invalidate } = useWorkspaceResource({ emptyValue: [] as Option[], fetcher: api.fetch, resource: api.resource, workspaceId: currentWorkspaceId })

    useEffect(() => { void load() }, [load])

    async function mutate(key: string, operation: (workspaceId: string) => Promise<Option>): Promise<Option> {
        if (!cacheScope) throw new Error('Choose a workspace before changing an option.')
        const scope = cacheScope
        return queueWorkspaceMutation(scope, `${api.resource}:${key}`, async () => {
            const saved = await operation(scope.workspaceId)
            if (!isCurrentWorkspaceCacheScope(scope)) return saved
            invalidate()
            const canonical = await loadWorkspaceResource(scope.workspaceId, api.resource, api.fetch, true).catch(() => undefined)
            return canonical?.find(item => item.id === saved.id) ?? saved
        })
    }

    function create(name: string): Promise<Option> { return mutate('create', workspaceId => api.create(name, workspaceId)) }
    function rename(option: Option, name: string): Promise<Option> { return mutate(option.id, workspaceId => api.rename(option, name, workspaceId)) }
    function changeActive(option: Option, active: boolean): Promise<Option> { return mutate(option.id, workspaceId => api.setActive(option, active, workspaceId)) }

    return { workspaceId: currentWorkspaceId, options, error, isLoading, isInitialLoading, load, create, rename, changeActive }
}

export function useManagedVenueOptions() {
    return useManagedVenueOptionResource(venueApi)
}

export function useManagedVenueEventOptions() {
    return useManagedVenueOptionResource(eventApi)
}
