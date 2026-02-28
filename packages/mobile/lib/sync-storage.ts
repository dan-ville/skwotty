import * as SecureStore from "expo-secure-store"
import type { SyncStorage } from "@skwotty/core"

export const secureSyncStorage: SyncStorage = {
  async getItem(key: string) {
    return await SecureStore.getItemAsync(key)
  },
  async setItem(key: string, value: string) {
    await SecureStore.setItemAsync(key, value)
  },
  async removeItem(key: string) {
    await SecureStore.deleteItemAsync(key)
  },
}
