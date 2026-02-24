import { Capacitor } from "@capacitor/core"

export type Platform = "web" | "ios" | "android" | "desktop"

export function getPlatform(): Platform {
  if (Capacitor.isNativePlatform()) {
    return Capacitor.getPlatform() as "ios" | "android"
  }
  return "web"
}

export function usePlatform(): Platform {
  return getPlatform()
}

export function isMobile(): boolean {
  const p = getPlatform()
  return p === "ios" || p === "android"
}

export function isNative(): boolean {
  return Capacitor.isNativePlatform()
}
