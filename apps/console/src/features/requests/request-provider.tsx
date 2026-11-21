import { fetchArchivedRequests, fetchRequests } from '@/data/fetch-requests'
import { fetchRequestCategories } from '@/data/fetch-request-categories'
import { createRequestCategory, setRequestCategoryActive, updateRequestCategory } from '@/data/mutate-request-categories'
import { queryClient } from "@/lib/query-client"
import { loadWorkspaceResource, reconcileWorkspaceEntityData, setWorkspaceDetailData, workspaceResourceKey } from "@/data/workspace-resource-cache"
import { isCurrentWorkspaceCacheScope } from '@/data/workspace-cache-scope'
import { queueWorkspaceMutation } from '@/data/workspace-mutation-queue'
import { useWorkspaceResource } from '@/hooks/use-workspace-resource'
import { useWorkspace } from '@/lib/workspace-context'
import type { Request, RequestCategoryDefinition } from '@moc/types/requests'
import { createContext, useCallback, useContext, useMemo, type ReactNode } from 'react'
import { useMatch } from 'react-router-dom'
import { routes } from '@/screens/console-routes'
import { useRequestRecords } from './use-request-records'

type RequestsContextValue = {
    state: {
        allRequests: Request[]
        activeRequests: Request[]
        archivedRequests: Request[]
        requestsById: Record<string, Request>
        requestCategories: RequestCategoryDefinition[]
        isLoadingActive: boolean
        isInitialLoadingActive: boolean
        isLoadingArchived: boolean
        isInitialLoadingArchived: boolean
        isLoadingCategories: boolean
        isInitialLoadingCategories: boolean
        activeError: Error | null
        archivedError: Error | null
        categoriesError: Error | null
    }
    actions: {
        loadActiveRequests: () => Promise<void>
        loadArchivedRequests: () => Promise<void>
        loadCategories: () => Promise<void>
        retryActiveRequests: () => Promise<void>
        retryArchivedRequests: () => Promise<void>
        retryCategories: () => Promise<void>
        syncRequest: (request: Request) => void
        removeRequest: (id: string) => void
        createRequestType: (name: string) => Promise<RequestCategoryDefinition>
        renameRequestType: (category: RequestCategoryDefinition, name: string) => Promise<RequestCategoryDefinition>
        setRequestTypeActive: (category: RequestCategoryDefinition, active: boolean) => Promise<RequestCategoryDefinition>
    }
}

const RequestsContext = createContext<RequestsContextValue | null>(null)
const emptyRequests: Request[] = []
const emptyCategories: RequestCategoryDefinition[] = []

function removeFromRequests(requests: Request[], id: string) {
    return requests.filter((request) => request.id !== id)
}

function syncIntoRequests(requests: Request[], request: Request, include: boolean) {
    const exists = requests.some((entry) => entry.id === request.id)
    if (!include) return removeFromRequests(requests, request.id)
    if (!exists) return [request, ...requests]
    return requests.map((entry) => entry.id === request.id ? request : entry)
}

function renameRequestCategoryLabels(requests: Request[], key: string, name: string) {
    return requests.map((request) => request.category === key ? { ...request, categoryName: name } : request)
}

export function RequestsProvider({ children }: { children: ReactNode }) {
    const { currentWorkspaceId } = useWorkspace()
    const refreshWhileVisible = Boolean(useMatch(routes.requests))
    const { data: activeData, error: activeError, isLoading: isLoadingActive, isInitialLoading: isInitialLoadingActive, load: loadActiveResource, updateData: updateActive, cacheScope } = useWorkspaceResource({ deferInitialLoad: true, emptyValue: emptyRequests, fetcher: fetchRequests, resource: 'requests:active', workspaceId: currentWorkspaceId, refreshWhileVisible })
    const { data: archivedData, error: archivedError, isLoading: isLoadingArchived, isInitialLoading: isInitialLoadingArchived, load: loadArchivedResource, updateData: updateArchived } = useWorkspaceResource({ deferInitialLoad: true, emptyValue: emptyRequests, fetcher: fetchArchivedRequests, resource: 'requests:archived', workspaceId: currentWorkspaceId, refreshWhileVisible })
    const { data: requestCategories, error: categoriesError, isLoading: isLoadingCategories, isInitialLoading: isInitialLoadingCategories, load: loadCategoriesResource, invalidate: invalidateCategories } = useWorkspaceResource({ emptyValue: emptyCategories, fetcher: fetchRequestCategories, resource: 'request-categories', workspaceId: currentWorkspaceId })
    const requestsById = useRequestRecords(currentWorkspaceId, activeData, archivedData)

    const loadActiveRequests = useCallback(async () => {
        await Promise.all([loadActiveResource(), loadCategoriesResource()])
    }, [loadActiveResource, loadCategoriesResource])

    const loadArchivedRequests = useCallback(async () => {
        await loadArchivedResource()
    }, [loadArchivedResource])

    const loadCategories = useCallback(async () => {
        await loadCategoriesResource()
    }, [loadCategoriesResource])

    const retryActiveRequests = useCallback(async () => {
        await loadActiveResource(true)
    }, [loadActiveResource])

    const retryArchivedRequests = useCallback(async () => {
        await loadArchivedResource(true)
    }, [loadArchivedResource])

    const retryCategories = useCallback(async () => {
        await loadCategoriesResource(true)
    }, [loadCategoriesResource])

    const syncRequest = useCallback((request: Request) => {
        if (!currentWorkspaceId || !cacheScope || !isCurrentWorkspaceCacheScope(cacheScope)) return
        const latest = reconcileWorkspaceEntityData(currentWorkspaceId, 'requests', request, ['requests:active', 'requests:archived'])
        if (!latest) return
        setWorkspaceDetailData(currentWorkspaceId, 'requests', latest.id, latest)
        updateActive((requests) => syncIntoRequests(requests, latest, latest.status !== 'archived'))
        updateArchived((requests) => syncIntoRequests(requests, latest, latest.status === 'archived'))
    }, [cacheScope, currentWorkspaceId, updateActive, updateArchived])

    const removeRequest = useCallback((id: string) => {
        if (!currentWorkspaceId || !cacheScope || !isCurrentWorkspaceCacheScope(cacheScope)) return
        setWorkspaceDetailData(currentWorkspaceId, 'requests', id, null)
        updateActive((requests) => removeFromRequests(requests, id))
        updateArchived((requests) => removeFromRequests(requests, id))
    }, [cacheScope, currentWorkspaceId, updateActive, updateArchived])

    const saveCategory = useCallback(async (key: string, operation: (workspaceId: string) => Promise<RequestCategoryDefinition>): Promise<RequestCategoryDefinition> => {
        if (!cacheScope) throw new Error('Choose a workspace before changing a request type.')
        return queueWorkspaceMutation(cacheScope, `request-category:${key}`, async () => {
            const saved = await operation(cacheScope.workspaceId)
            if (!isCurrentWorkspaceCacheScope(cacheScope)) return saved
            invalidateCategories()
            const canonical = await loadWorkspaceResource(cacheScope.workspaceId, 'request-categories', fetchRequestCategories, true).catch(() => undefined)
            return canonical?.find(category => category.id === saved.id) ?? saved
        })
    }, [cacheScope, invalidateCategories])

    const createRequestType = useCallback(async (name: string) => {
        return saveCategory('create', workspaceId => createRequestCategory({ name, description: null }, workspaceId))
    }, [saveCategory])

    const renameRequestType = useCallback(async (category: RequestCategoryDefinition, name: string) => {
        const updated = await saveCategory(category.id, workspaceId => updateRequestCategory(category.id, { name }, workspaceId))
        updateActive((requests) => renameRequestCategoryLabels(requests, updated.key, updated.name))
        updateArchived((requests) => renameRequestCategoryLabels(requests, updated.key, updated.name))
        if (currentWorkspaceId && cacheScope && isCurrentWorkspaceCacheScope(cacheScope)) {
            const queryKey = [...workspaceResourceKey(currentWorkspaceId, 'requests'), 'detail']
            void queryClient.cancelQueries({ queryKey })
            queryClient.setQueriesData<Request | null>({ queryKey }, (request) => request?.category === updated.key ? { ...request, categoryName: updated.name } : request)
            void queryClient.invalidateQueries({ queryKey })
        }
        return updated
    }, [cacheScope, currentWorkspaceId, saveCategory, updateActive, updateArchived])

    const setRequestTypeActive = useCallback(async (category: RequestCategoryDefinition, active: boolean) => {
        return saveCategory(category.id, async workspaceId => {
            await setRequestCategoryActive(category.id, active, workspaceId)
            return { ...category, active }
        })
    }, [saveCategory])

    const allRequests = useMemo(() => Object.values(requestsById), [requestsById])
    const activeRequests = useMemo(() => allRequests.filter((request) => request.status !== 'archived'), [allRequests])
    const archivedRequests = useMemo(() => allRequests.filter((request) => request.status === 'archived'), [allRequests])

    const value = useMemo<RequestsContextValue>(() => ({
        state: {
            allRequests,
            activeRequests,
            archivedRequests,
            requestsById,
            requestCategories,
            isLoadingActive,
            isLoadingArchived,
            isLoadingCategories,
            isInitialLoadingActive,
            isInitialLoadingArchived,
            isInitialLoadingCategories,
            activeError,
            archivedError,
            categoriesError,
        },
        actions: {
            loadActiveRequests,
            loadArchivedRequests,
            loadCategories,
            retryActiveRequests,
            retryArchivedRequests,
            retryCategories,
            syncRequest,
            removeRequest,
            createRequestType,
            renameRequestType,
            setRequestTypeActive,
        },
    }), [activeError, activeRequests, allRequests, archivedError, archivedRequests, categoriesError, createRequestType, isInitialLoadingActive, isInitialLoadingArchived, isInitialLoadingCategories, isLoadingActive, isLoadingArchived, isLoadingCategories, loadActiveRequests, loadArchivedRequests, loadCategories, requestCategories, requestsById, retryActiveRequests, retryArchivedRequests, retryCategories, removeRequest, renameRequestType, setRequestTypeActive, syncRequest])

    return <RequestsContext.Provider value={value}>{children}</RequestsContext.Provider>
}

export function useRequests() {
    const context = useContext(RequestsContext)

    if (!context) {
        throw new Error('useRequests must be used within a RequestsProvider')
    }

    return context
}
