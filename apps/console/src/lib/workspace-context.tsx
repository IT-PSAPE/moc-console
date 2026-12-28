import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react"
import { useNavigate } from "react-router-dom"
import { queryClient } from "@/lib/query-client"
import { fetchWorkspaceDirectory } from "@/data/fetch-workspaces"
import { setCurrentWorkspaceIdMirror } from "@/data/current-workspace"
import { getWorkspaceCacheSession } from "@/data/workspace-cache-scope"
import { evictWorkspaceResources, reconcileWorkspaceCacheReadAccess } from "@/data/workspace-resource-cache"
import { useAuth } from "@/lib/auth-context"
import { subscribeWorkspacePermissionFailure } from "./workspace-permission-failure"
import { routes } from "@/screens/console-routes"
import type { Workspace } from "@moc/types/workspace"
import type { Role } from "@moc/types/requests/assignee"

const STORAGE_KEY = "currentWorkspaceId"

type WorkspaceContextValue = {
    workspaces: Workspace[]
    currentWorkspace: Workspace | null
    currentWorkspaceId: string | null
    readAccessRevision: number
    linkedWorkspaceStatus: "switching" | "unavailable" | null
    role: Role | null
    loading: boolean
    error: Error | null
    setCurrentWorkspaceId: (id: string, onSwitch?: (workspace: Workspace) => void) => void
    refresh: () => Promise<void>
    registerNavigationGuard: (guard: (continuation: () => void) => void) => () => void
}

const WorkspaceContext = createContext<WorkspaceContextValue | null>(null)

type WorkspaceSelection = {
    userId: string
    workspaces: Workspace[]
    roles: Map<string, Role>
    currentWorkspaceId: string | null
    readAccessRevision: number
}

const emptyWorkspaces: Workspace[] = []

function readStoredWorkspaceId(): string | null {
    if (typeof window === "undefined") return null
    try {
        return window.localStorage.getItem(STORAGE_KEY)
    } catch {
        return null
    }
}

function writeStoredWorkspaceId(id: string | null) {
    if (typeof window === "undefined") return
    try {
        if (id) {
            window.localStorage.setItem(STORAGE_KEY, id)
        } else {
            window.localStorage.removeItem(STORAGE_KEY)
        }
    } catch {
        /* ignore */
    }
}

function selectWorkspace(id: string | null): void {
    setCurrentWorkspaceIdMirror(id)
    writeStoredWorkspaceId(id)
}

export function WorkspaceProvider({ children, linkedWorkspaceId = null }: { children: ReactNode; linkedWorkspaceId?: string | null }) {
    const { user } = useAuth()
    const navigate = useNavigate()
    const [selection, setSelection] = useState<WorkspaceSelection | null>(null)
    const selectionRef = useRef<WorkspaceSelection | null>(null)
    const [loading, setLoading] = useState(true)
    const [error, setError] = useState<Error | null>(null)
    const loadRequestRef = useRef(0)
    const openedWorkspaceIdRef = useRef(linkedWorkspaceId)
    const navigationGuardRef = useRef<((continuation: () => void) => void) | null>(null)
    const registerNavigationGuard = useCallback((guard: (continuation: () => void) => void) => {
        navigationGuardRef.current = guard
        return () => { if (navigationGuardRef.current === guard) navigationGuardRef.current = null }
    }, [])

    const userId = user?.id ?? null
    const activeSelection = selection?.userId === userId ? selection : null
    const workspaces = activeSelection?.workspaces ?? emptyWorkspaces
    const currentWorkspaceId = activeSelection?.currentWorkspaceId ?? null
    const readAccessRevision = activeSelection?.readAccessRevision ?? 0
    const role = currentWorkspaceId ? activeSelection?.roles.get(currentWorkspaceId) ?? null : null

    const commitSelection = useCallback((next: Omit<WorkspaceSelection, "readAccessRevision"> | null): void => {
        const previous = selectionRef.current
        const sameUser = previous !== null && next !== null && previous.userId === next.userId
        const displayedWorkspaceRevoked = sameUser && previous.currentWorkspaceId !== null && !next.roles.has(previous.currentWorkspaceId)
        const revision = (sameUser ? previous.readAccessRevision : 0) + (displayedWorkspaceRevoked ? 1 : 0)
        const updatedSelection = next && { ...next, readAccessRevision: revision }
        selectionRef.current = updatedSelection
        if (!next) setCurrentWorkspaceIdMirror(null)
        else if (!previous || previous.currentWorkspaceId !== next.currentWorkspaceId) selectWorkspace(next.currentWorkspaceId)
        setSelection(updatedSelection)
    }, [])

    const loadWorkspaces = useCallback(
        async (uid: string, restart = false): Promise<void> => {
            const request = ++loadRequestRef.current
            const session = getWorkspaceCacheSession()
            const isCurrent = () => request === loadRequestRef.current && session === getWorkspaceCacheSession()
            try {
                const queryKey = ["user", uid, "workspace-directory"]
                if (restart) await queryClient.cancelQueries({ queryKey, exact: true })
                if (!isCurrent()) return
                const directory = await queryClient.fetchQuery({ queryKey, queryFn: () => fetchWorkspaceDirectory(uid, openedWorkspaceIdRef.current), staleTime: 0 })
                if (!isCurrent()) return

                const roles = new Map<string, Role>()
                for (const membership of directory.memberships) {
                    if (membership.userId === uid && membership.role?.can_read === true) {
                        roles.set(membership.workspaceId, membership.role)
                    }
                }
                const previous = selectionRef.current?.userId === uid ? selectionRef.current : null
                const available = directory.workspaces.filter((workspace) => roles.has(workspace.id))
                const availableIds = new Set(available.map((workspace) => workspace.id))
                reconcileWorkspaceCacheReadAccess(availableIds)
                const preferred = previous?.currentWorkspaceId ?? readStoredWorkspaceId()
                const selected = preferred && availableIds.has(preferred) ? preferred : available[0]?.id ?? null
                commitSelection({ userId: uid, workspaces: available, roles, currentWorkspaceId: selected })
                setError(null)
            } catch (reason: unknown) {
                if (isCurrent() && selectionRef.current?.userId !== uid) {
                    setError(reason instanceof Error ? reason : new Error("Couldn't load workspace access"))
                }
            } finally {
                if (isCurrent()) setLoading(false)
            }
        },
        [commitSelection],
    )

    useEffect(() => {
        if (!userId) {
            commitSelection(null)
            setError(null)
            setLoading(false)
            return
        }

        setLoading(true)
        const session = getWorkspaceCacheSession()
        void loadWorkspaces(userId)

        function checkAccess(): void {
            if (userId && session === getWorkspaceCacheSession()) void loadWorkspaces(userId)
        }

        function checkWhenVisible(): void {
            if (document.visibilityState === "visible") checkAccess()
        }

        const unsubscribe = subscribeWorkspacePermissionFailure(({ workspaceId, deniedPermission }) => {
            const current = selectionRef.current
            const workspaceRole = current?.roles.get(workspaceId)
            if (session !== getWorkspaceCacheSession() || !current || current.userId !== userId || !workspaceRole) return
            if (deniedPermission === "membership" || deniedPermission === "can_read") {
                evictWorkspaceResources(workspaceId)
                const workspaces = current.workspaces.filter((workspace) => workspace.id !== workspaceId)
                const roles = new Map(current.roles)
                roles.delete(workspaceId)
                const selected = current.currentWorkspaceId === workspaceId ? workspaces[0]?.id ?? null : current.currentWorkspaceId
                commitSelection({ ...current, workspaces, roles, currentWorkspaceId: selected })
            } else if (deniedPermission) {
                const nextRole = deniedPermission === "can_write"
                    ? { ...workspaceRole, can_create: false, can_update: false }
                    : { ...workspaceRole, [deniedPermission]: false }
                commitSelection({ ...current, roles: new Map(current.roles).set(workspaceId, nextRole) })
            }
            void loadWorkspaces(userId, true)
        })

        if (typeof window !== "undefined") window.addEventListener("focus", checkAccess)
        if (typeof document !== "undefined") document.addEventListener("visibilitychange", checkWhenVisible)
        return () => {
            loadRequestRef.current += 1
            unsubscribe()
            if (typeof window !== "undefined") window.removeEventListener("focus", checkAccess)
            if (typeof document !== "undefined") document.removeEventListener("visibilitychange", checkWhenVisible)
        }
    }, [userId, commitSelection, loadWorkspaces])

    const refresh = useCallback(async () => {
        if (!userId) return
        await loadWorkspaces(userId, true)
    }, [userId, loadWorkspaces])

    const linkedWorkspace = workspaces.find((workspace) => workspace.id === linkedWorkspaceId)
    const linkedWorkspaceStatus: WorkspaceContextValue["linkedWorkspaceStatus"] = linkedWorkspace
        ? linkedWorkspace.id === currentWorkspaceId ? null : "switching"
        : linkedWorkspaceId === null ? null : "unavailable"

    useEffect(() => {
        // React Router has committed this destination, including any editor's navigation approval.
        const current = selectionRef.current
        if (!current || current.userId !== userId || !linkedWorkspace || linkedWorkspaceStatus !== "switching" || !current.roles.has(linkedWorkspace.id)) return
        commitSelection({ ...current, currentWorkspaceId: linkedWorkspace.id })
    }, [commitSelection, linkedWorkspace, linkedWorkspaceStatus, userId])

    const setCurrentWorkspaceId = useCallback(
        (id: string, onSwitch?: (workspace: Workspace) => void) => {
            if (id === currentWorkspaceId || !workspaces.some((workspace) => workspace.id === id)) return
            const session = getWorkspaceCacheSession()
            function continueSwitch() {
                const current = selectionRef.current
                if (session !== getWorkspaceCacheSession() || !current || current.userId !== userId
                    || current.currentWorkspaceId !== currentWorkspaceId || !current.roles.has(id)) return
                const workspace = current.workspaces.find((item) => item.id === id)
                if (!workspace) return
                commitSelection({ ...current, currentWorkspaceId: id })
                navigate(`/${routes.overview}`, { replace: true })
                onSwitch?.(workspace)
            }
            if (navigationGuardRef.current) navigationGuardRef.current(continueSwitch)
            else continueSwitch()
        },
        [commitSelection, currentWorkspaceId, navigate, userId, workspaces],
    )

    const value = useMemo(
        () => ({
            workspaces,
            currentWorkspace: workspaces.find((workspace) => workspace.id === currentWorkspaceId) ?? null,
            currentWorkspaceId,
            readAccessRevision,
            linkedWorkspaceStatus,
            role,
            loading,
            error,
            setCurrentWorkspaceId,
            refresh,
            registerNavigationGuard,
        }),
        [workspaces, currentWorkspaceId, readAccessRevision, linkedWorkspaceStatus, role, loading, error, setCurrentWorkspaceId, refresh, registerNavigationGuard],
    )

    return <WorkspaceContext.Provider value={value}>{children}</WorkspaceContext.Provider>
}

export function useWorkspace() {
    const ctx = useContext(WorkspaceContext)
    if (!ctx) throw new Error("useWorkspace must be used within a WorkspaceProvider")
    return ctx
}
