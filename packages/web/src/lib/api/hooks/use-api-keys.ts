import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query"
import { queryKeys } from "../keys"
import type { ApiKey, ApiKeyWithSecret } from "../types"

function getApiBaseUrl(): string {
  return localStorage.getItem("api-server-url") || "https://skwotty-api.dvillegaspro.workers.dev"
}

function getSyncSessionId(): string | null {
  try {
    const stored = localStorage.getItem("sync_account")
    if (!stored) return null
    const parsed = JSON.parse(stored)
    return parsed?.sessionId || null
  } catch {
    return null
  }
}

function getAuthHeaders(): HeadersInit {
  const sessionId = getSyncSessionId() || ""
  return {
    "Content-Type": "application/json",
    Authorization: `Bearer ${sessionId}`,
  }
}

async function fetchApi<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${getApiBaseUrl()}${path}`, {
    ...init,
    headers: { ...getAuthHeaders(), ...init?.headers },
  })
  if (!res.ok) {
    const body = await res.json().catch(() => ({}))
    throw new Error(body?.error?.message || `API error ${res.status}`)
  }
  if (res.status === 204) return undefined as T
  const json = await res.json()
  return json.data
}

export function useApiKeys() {
  const queryClient = useQueryClient()
  const key = queryKeys.apiKeys.all

  const query = useQuery<ApiKey[]>({
    queryKey: key,
    queryFn: () => fetchApi<ApiKey[]>("/v1/keys"),
    enabled: !!getSyncSessionId(),
  })

  const create = useMutation<ApiKeyWithSecret, Error, { name: string }>({
    mutationFn: ({ name }) =>
      fetchApi<ApiKeyWithSecret>("/v1/keys", {
        method: "POST",
        body: JSON.stringify({ name }),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: key })
    },
  })

  const revoke = useMutation<void, Error, string>({
    mutationFn: (id) =>
      fetchApi<void>(`/v1/keys/${id}`, { method: "DELETE" }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: key })
    },
  })

  return {
    data: query.data,
    isLoading: query.isLoading,
    error: query.error,
    create,
    revoke,
  }
}
