import * as SecureStore from "expo-secure-store"
import * as Crypto from "expo-crypto"
import type { SyncAccount } from "@skwotty/core"

const SYNC_ACCOUNT_KEY = "skwotty-sync-account"
const SYNC_DEVICE_ID_KEY = "skwotty-sync-device-id"

export async function getSyncAccount(): Promise<SyncAccount | null> {
  const json = await SecureStore.getItemAsync(SYNC_ACCOUNT_KEY)
  return json ? JSON.parse(json) : null
}

export async function saveSyncAccount(account: SyncAccount): Promise<void> {
  await SecureStore.setItemAsync(SYNC_ACCOUNT_KEY, JSON.stringify(account))
}

export async function clearSyncAccount(): Promise<void> {
  await SecureStore.deleteItemAsync(SYNC_ACCOUNT_KEY)
}

export async function getOrCreateSyncDeviceId(): Promise<string> {
  let id = await SecureStore.getItemAsync(SYNC_DEVICE_ID_KEY)
  if (!id) {
    id = Crypto.randomUUID()
    await SecureStore.setItemAsync(SYNC_DEVICE_ID_KEY, id)
  }
  return id
}

export async function loginToSyncServer(
  serverUrl: string,
  email: string,
  password: string,
): Promise<SyncAccount> {
  const deviceId = await getOrCreateSyncDeviceId()
  const res = await fetch(`${serverUrl}/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
  })
  if (!res.ok) {
    const data = await res.json().catch(() => ({}))
    throw new Error((data as any).error || `Login failed: ${res.status}`)
  }
  const { userId, sessionId } = (await res.json()) as { userId: string; sessionId: string }
  const account: SyncAccount = { serverUrl, sessionId, userId, deviceId }
  await saveSyncAccount(account)
  return account
}

export async function signupToSyncServer(
  serverUrl: string,
  email: string,
  password: string,
): Promise<SyncAccount> {
  const deviceId = await getOrCreateSyncDeviceId()
  const res = await fetch(`${serverUrl}/auth/signup`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
  })
  if (!res.ok) {
    const data = await res.json().catch(() => ({}))
    throw new Error((data as any).error || `Signup failed: ${res.status}`)
  }
  const { userId, sessionId } = (await res.json()) as { userId: string; sessionId: string }
  const account: SyncAccount = { serverUrl, sessionId, userId, deviceId }
  await saveSyncAccount(account)
  return account
}

export async function logoutFromSyncServer(): Promise<void> {
  const account = await getSyncAccount()
  if (account) {
    try {
      await fetch(`${account.serverUrl}/auth/logout`, {
        method: "POST",
        headers: { Authorization: `Bearer ${account.sessionId}` },
      })
    } catch {
      // Ignore network errors on logout
    }
  }
  await clearSyncAccount()
}
