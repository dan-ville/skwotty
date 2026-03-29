import { createContext, useContext, useEffect, useState, useCallback, useRef } from "react"
import { useQueryClient } from "@tanstack/react-query"
import { SyncClient } from "@skwotty/core"
import type { SyncState, SyncAccount, SyncProgress } from "@skwotty/core"
import { createSQLocalAdapter } from "../sqlocal-adapter"
import { getSQLocal } from "../database"
import { getDeviceUserId } from "../device-user"
import { localSyncStorage } from "./sync-storage"
import { resetSyncLogCache } from "./sync-recorder"

const SYNC_ACCOUNT_KEY = "sync_account"
const SYNC_DEVICE_ID_KEY = "skwotty_sync_device_id"

function getOrCreateDeviceId(): string {
  let id = localStorage.getItem(SYNC_DEVICE_ID_KEY)
  if (!id) {
    id = crypto.randomUUID()
    localStorage.setItem(SYNC_DEVICE_ID_KEY, id)
  }
  return id
}

function getSavedSyncAccount(): SyncAccount | null {
  const stored = localStorage.getItem(SYNC_ACCOUNT_KEY)
  if (!stored) return null
  try {
    const parsed = JSON.parse(stored)
    // Ensure deviceId exists (older stored accounts may lack it)
    if (!parsed.deviceId) {
      parsed.deviceId = getOrCreateDeviceId()
      localStorage.setItem(SYNC_ACCOUNT_KEY, JSON.stringify(parsed))
    }
    return parsed as SyncAccount
  } catch {
    return null
  }
}

function saveSyncAccount(account: SyncAccount): void {
  localStorage.setItem(SYNC_ACCOUNT_KEY, JSON.stringify(account))
}

function clearSyncAccount(): void {
  localStorage.removeItem(SYNC_ACCOUNT_KEY)
}

interface SyncContextValue {
  state: SyncState
  account: SyncAccount | null
  isEnabled: boolean
  lastSyncTime: string | null
  progress: SyncProgress | null
  syncNow: () => Promise<void>
  connect: (account: SyncAccount) => Promise<void>
  disconnect: () => Promise<void>
}

const SyncContext = createContext<SyncContextValue>({
  state: "idle",
  account: null,
  isEnabled: false,
  lastSyncTime: null,
  progress: null,
  syncNow: async () => {},
  connect: async () => {},
  disconnect: async () => {},
})

export function SyncProvider({ children }: { children: React.ReactNode }) {
  const queryClient = useQueryClient()
  const [state, setState] = useState<SyncState>("idle")
  const [account, setAccount] = useState<SyncAccount | null>(getSavedSyncAccount)
  const [lastSyncTime, setLastSyncTime] = useState<string | null>(null)
  const [progress, setProgress] = useState<SyncProgress | null>(null)
  const clientRef = useRef<SyncClient | null>(null)

  // Initialize/teardown sync client when account changes
  useEffect(() => {
    if (!account) {
      clientRef.current?.stop()
      clientRef.current = null
      return
    }

    const sq = getSQLocal()
    if (!sq) return

    const db = createSQLocalAdapter(sq)
    const client = new SyncClient({
      db,
      localUserId: getDeviceUserId(),
      account,
      storage: localSyncStorage,
      onStateChange: (s: SyncState) => {
        setState(s)
        if (s === "idle") {
          setLastSyncTime(new Date().toISOString())
          setProgress(null)
          // Invalidate all queries so remote changes appear in UI
          queryClient.invalidateQueries()
        }
      },
      onError: (err: Error) => console.warn("Sync error:", err.message),
      onProgress: (p: SyncProgress) => setProgress(p),
    })

    clientRef.current = client
    client.init().then(() => {
      resetSyncLogCache()
      client.start()
    })

    return () => {
      client.stop()
    }
  }, [account, queryClient])

  const syncNow = useCallback(async () => {
    await clientRef.current?.sync()
  }, [])

  const connect = useCallback(async (newAccount: SyncAccount) => {
    // Ensure deviceId
    if (!newAccount.deviceId) {
      newAccount.deviceId = getOrCreateDeviceId()
    }
    saveSyncAccount(newAccount)
    setAccount(newAccount)
  }, [])

  const disconnect = useCallback(async () => {
    // Try to logout from server
    if (account) {
      fetch(`${account.serverUrl}/auth/logout`, {
        method: "POST",
        headers: { Authorization: `Bearer ${account.sessionId}` },
      }).catch(() => {})
    }
    clientRef.current?.stop()
    clientRef.current = null
    clearSyncAccount()
    setAccount(null)
    setState("idle")
    setLastSyncTime(null)
  }, [account])

  return (
    <SyncContext.Provider
      value={{
        state,
        account,
        isEnabled: !!account,
        lastSyncTime,
        progress,
        syncNow,
        connect,
        disconnect,
      }}
    >
      {children}
    </SyncContext.Provider>
  )
}

export function useSync() {
  return useContext(SyncContext)
}
