import { Haptics, ImpactStyle, NotificationType } from "@capacitor/haptics"
import { isNative } from "./usePlatform"

export function useHaptics() {
  const impact = async (style: "light" | "medium" | "heavy" = "medium") => {
    if (!isNative()) return
    const map = { light: ImpactStyle.Light, medium: ImpactStyle.Medium, heavy: ImpactStyle.Heavy }
    await Haptics.impact({ style: map[style] })
  }

  const notification = async (type: "success" | "warning" | "error" = "success") => {
    if (!isNative()) return
    const map = { success: NotificationType.Success, warning: NotificationType.Warning, error: NotificationType.Error }
    await Haptics.notification({ type: map[type] })
  }

  const vibrate = async () => {
    if (!isNative()) return
    await Haptics.vibrate()
  }

  return { impact, notification, vibrate }
}
