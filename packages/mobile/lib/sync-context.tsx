import { createContext, useContext, useEffect, useState, useCallback, useRef } from "react"
import { SyncClient, type SyncState, type SyncAccount } from "@skwotty/core"
import { getDatabase } from "./database"
import { useUserId } from "./user-context"
import { getSyncAccount, clearSyncAccount } from "./sync-account"
import { secureSyncStorage } from "./sync-storage"
import { resetSyncLogCache } from "./sync-recorder"

interface SyncContextValue {
  state: SyncState
  account: SyncAccount | null
  isEnabled: boolean
  lastSyncTime: string | null
  syncNow: () => Promise<void>
  connect: (account: SyncAccount) => Promise<void>
  disconnect: () => Promise<void>
}

const SyncContext = createContext<SyncContextValue>({
  state: "idle",
  account: null,
  isEnabled: false,
  lastSyncTime: null,
  syncNow: async () => {},
  connect: async () => {},
  disconnect: async () => {},
})

export function SyncProvider({ children }: { children: React.ReactNode }) {
  const userId = useUserId()
  const [state, setState] = useState<SyncState>("idle")
  const [account, setAccount] = useState<SyncAccount | null>(null)
  const [lastSyncTime, setLastSyncTime] = useState<string | null>(null)
  const clientRef = useRef<SyncClient | null>(null)

  // Load saved account on mount
  useEffect(() => {
    getSyncAccount().then((saved) => {
      if (saved) setAccount(saved)
    })
  }, [])

  // Initialize/teardown sync client when account changes
  useEffect(() => {
    if (!account) {
      clientRef.current?.stop()
      clientRef.current = null
      return
    }

    const db = getDatabase()
    const client = new SyncClient({
      db,
      localUserId: userId,
      account,
      storage: secureSyncStorage,
      onStateChange: (s) => {
        setState(s)
        if (s === "idle") setLastSyncTime(new Date().toISOString())
      },
      onError: (err) => console.warn("Sync error:", err.message),
    })

    clientRef.current = client
    // Reset sync log cache since init() creates the _sync_log table
    client.init().then(() => {
      resetSyncLogCache()
      client.start()
    })

    return () => {
      client.stop()
    }
  }, [account, userId])

  const syncNow = useCallback(async () => {
    await clientRef.current?.sync()
  }, [])

  const connect = useCallback(async (newAccount: SyncAccount) => {
    setAccount(newAccount)
  }, [])

  const disconnect = useCallback(async () => {
    clientRef.current?.stop()
    clientRef.current = null
    await clearSyncAccount()
    setAccount(null)
    setState("idle")
  }, [])

  return (
    <SyncContext.Provider
      value={{
        state,
        account,
        isEnabled: !!account,
        lastSyncTime,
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
