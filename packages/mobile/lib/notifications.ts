import * as Notifications from "expo-notifications";

/** Configure notification behavior — show alerts even when app is foreground */
export function configureNotifications(): void {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowAlert: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    }),
  });
}

/** Request notification permissions. Returns true if granted. */
export async function requestNotificationPermissions(): Promise<boolean> {
  const { status: existing } = await Notifications.getPermissionsAsync();
  if (existing === "granted") return true;
  const { status } = await Notifications.requestPermissionsAsync();
  return status === "granted";
}

/** Schedule a local notification after `seconds` delay. Returns notification ID. */
export async function scheduleRestTimerNotification(
  seconds: number
): Promise<string> {
  return await Notifications.scheduleNotificationAsync({
    content: {
      title: "Rest Complete",
      body: "Time to start your next set!",
      sound: "default",
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
      seconds,
    },
  });
}

/** Cancel a specific scheduled notification */
export async function cancelNotification(id: string): Promise<void> {
  await Notifications.cancelScheduledNotificationAsync(id);
}

/** Schedule a workout reminder for specific weekday/time. Returns notification ID. */
export async function scheduleWeeklyReminder(
  weekday: number,
  hour: number,
  minute: number
): Promise<string> {
  return await Notifications.scheduleNotificationAsync({
    content: {
      title: "Time to Train",
      body: "Your scheduled workout is waiting!",
      sound: "default",
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.WEEKLY,
      weekday,
      hour,
      minute,
    },
  });
}

/** Cancel all scheduled notifications */
export async function cancelAllNotifications(): Promise<void> {
  await Notifications.cancelAllScheduledNotificationsAsync();
}
