import * as SecureStore from "expo-secure-store"

const REMINDER_KEY = "skwotty-reminder-settings"

export interface ReminderSettings {
  enabled: boolean
  hour: number    // 0-23
  minute: number  // 0-59
  weekdays: number[] // 1=Sun, 2=Mon, ..., 7=Sat
}

const DEFAULT_SETTINGS: ReminderSettings = {
  enabled: false,
  hour: 18,
  minute: 0,
  weekdays: [2, 3, 4, 5, 6], // Mon-Fri
}

export async function getReminderSettings(): Promise<ReminderSettings> {
  const json = await SecureStore.getItemAsync(REMINDER_KEY)
  return json ? JSON.parse(json) : DEFAULT_SETTINGS
}

export async function saveReminderSettings(settings: ReminderSettings): Promise<void> {
  await SecureStore.setItemAsync(REMINDER_KEY, JSON.stringify(settings))
}
