import * as SecureStore from "expo-secure-store";
import * as Crypto from "expo-crypto";

const DEVICE_USER_KEY = "skwotty-device-user-id";

export async function getOrCreateDeviceUserId(): Promise<string> {
  let userId = await SecureStore.getItemAsync(DEVICE_USER_KEY);
  if (!userId) {
    userId = Crypto.randomUUID();
    await SecureStore.setItemAsync(DEVICE_USER_KEY, userId);
  }
  return userId;
}
