import { useEffect, useState } from "react"

export const VIEW_MODES = ["week", "two-week", "month", "block"] as const
export type ViewMode = (typeof VIEW_MODES)[number]

const STORAGE_KEY = "skwotty.coaching.view-mode"
const DEFAULT: ViewMode = "week"

function readInitial(): ViewMode {
  if (typeof window === "undefined") return DEFAULT
  try {
    const v = window.localStorage.getItem(STORAGE_KEY)
    if (v && (VIEW_MODES as readonly string[]).includes(v)) return v as ViewMode
  } catch {
    // ignore
  }
  return DEFAULT
}

export function useViewMode(): [ViewMode, (next: ViewMode) => void] {
  const [mode, setMode] = useState<ViewMode>(readInitial)

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, mode)
    } catch {
      // ignore
    }
  }, [mode])

  return [mode, setMode]
}
