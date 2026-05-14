import { useEffect, useState } from "react"

export const DENSITY_MODES = ["minimal", "compact", "expanded"] as const
export type DensityMode = (typeof DENSITY_MODES)[number]

const STORAGE_KEY = "skwotty.coaching.density"
const DEFAULT: DensityMode = "expanded"

function readInitial(): DensityMode {
  if (typeof window === "undefined") return DEFAULT
  try {
    const v = window.localStorage.getItem(STORAGE_KEY)
    if (v && (DENSITY_MODES as readonly string[]).includes(v)) return v as DensityMode
  } catch {
    // localStorage may throw in private mode or sandboxes; fall through.
  }
  return DEFAULT
}

export function useDensityMode(): [DensityMode, (next: DensityMode) => void] {
  const [mode, setMode] = useState<DensityMode>(readInitial)

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, mode)
    } catch {
      // ignore
    }
  }, [mode])

  return [mode, setMode]
}
