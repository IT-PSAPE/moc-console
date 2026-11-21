import { MocApiError } from "./error"

export type RequestOptions = {
  method?: string
  json?: unknown
  body?: BodyInit | null
  headers?: HeadersInit
  signal?: AbortSignal
  keepalive?: boolean
  workspaceId?: string
  responseType?: "json" | "arrayBuffer" | "response"
}

export type MocTransport = {
  request<T>(path: string, options?: RequestOptions): Promise<T>
  call<T>(capability: string, operation: string, input?: unknown, workspaceId?: string): Promise<T>
  url(path: string): string
}

export type WorkspaceResolver = () => string | null | Promise<string | null>

export type PlatformRequestObserver = {
  isCurrent: () => boolean
  reportFailure: (error: MocApiError) => void
}

export type MocTransportOptions = {
  getWorkspaceId?: WorkspaceResolver
  fetchImpl?: typeof fetch
  observePlatformRequest?: (workspaceId: string | undefined) => PlatformRequestObserver
  observeWorkspaceRequest?: (workspaceId: string) => ((error: MocApiError) => void) | undefined
}

type ErrorEnvelope = {
  error?: { code?: unknown; message?: unknown; details?: unknown }
  code?: unknown
  message?: unknown
  details?: unknown
  requestId?: unknown
}

function normalizePath(path: string): string {
  return path.startsWith("/") ? path : `/${path}`
}

function readErrorResponse(response: Response, text: string): MocApiError {
  let payload: ErrorEnvelope | null = null
  try {
    payload = text ? JSON.parse(text) as ErrorEnvelope : null
  } catch {
    payload = null
  }

  const errorCode = payload?.error?.code ?? payload?.code
  const errorMessage = payload?.error?.message ?? payload?.message
  const details = payload?.error?.details ?? payload?.details
  const code = typeof errorCode === "string"
    ? errorCode
    : response.status >= 500 ? "unavailable" : "api_error"
  const message = typeof errorMessage === "string"
    ? errorMessage
    : `Request failed with status ${response.status}`
  const requestId = typeof payload?.requestId === "string"
    ? payload.requestId
    : response.headers.get("X-Request-Id")

  return new MocApiError(message, { status: response.status, code, requestId, details })
}

export function createMocTransport(apiBaseUrl: string, transportOptions: MocTransportOptions = {}): MocTransport {
  const fetchImpl = transportOptions.fetchImpl ?? fetch
  function url(path: string): string {
    const base = apiBaseUrl.trim().replace(/\/+$/, "")
    return `${base}${normalizePath(path)}`
  }

  async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
    const headers = new Headers(options.headers)
    let body = options.body
    if (options.json !== undefined) {
      headers.set("Content-Type", "application/json")
      body = JSON.stringify(options.json)
    }

    const resolvedWorkspaceId = options.workspaceId ?? await transportOptions.getWorkspaceId?.() ?? null
    if (resolvedWorkspaceId) headers.set("X-MOC-Workspace", resolvedWorkspaceId)
    const reportError = resolvedWorkspaceId ? transportOptions.observeWorkspaceRequest?.(resolvedWorkspaceId) : undefined

    const response = await fetchImpl(url(path), {
      method: options.method ?? (body === undefined ? "GET" : "POST"),
      credentials: "include",
      headers,
      body,
      signal: options.signal,
      keepalive: options.keepalive,
    })
    if (options.responseType === "response") return response as T
    if (!response.ok) {
      const error = readErrorResponse(response, await response.text())
      reportError?.(error)
      throw error
    }
    if (options.responseType === "arrayBuffer") return await response.arrayBuffer() as T

    const text = await response.text()
    if (!text) return null as T

    try {
      return JSON.parse(text) as T
    } catch {
      throw new MocApiError("The API returned an invalid response", {
        status: response.status,
        code: "invalid_response",
        requestId: response.headers.get("X-Request-Id"),
      })
    }
  }

  async function call<T>(capability: string, operation: string, input?: unknown, workspaceId?: string): Promise<T> {
    const observer = transportOptions.observePlatformRequest?.(workspaceId)
    const response = request<T>(`/api/platform/${encodeURIComponent(capability)}`, {
      method: "POST",
      json: { operation, input: input ?? null },
      workspaceId,
    })
    if (!observer) return response
    const { isCurrent, reportFailure } = observer

    function requireCurrentSession(): void {
      if (!isCurrent()) {
        throw new MocApiError("Your session changed. Please try again.", { status: 0, code: "session_changed" })
      }
    }

    const result = await response.catch((error: unknown) => {
      requireCurrentSession()
      if (error instanceof MocApiError) reportFailure(error)
      throw error
    })
    requireCurrentSession()
    return result
  }

  return { request, call, url }
}
