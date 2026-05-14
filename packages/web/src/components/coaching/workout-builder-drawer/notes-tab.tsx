import { useEffect, useRef, useState } from "react"
import type { ProgramWorkoutListItem } from "@/lib/api/types"
import { useProgramWorkouts } from "@/lib/api"

type SaveState = "idle" | "saving" | "saved" | "error"

export function NotesTab({
  workout,
  programId,
}: {
  workout: ProgramWorkoutListItem
  programId: string
}) {
  const { update } = useProgramWorkouts(programId)
  const [value, setValue] = useState(workout.notes ?? "")
  const [saveState, setSaveState] = useState<SaveState>("idle")
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const lastSavedRef = useRef<string>(workout.notes ?? "")

  // Reset when the workout changes (drawer opens for a different day)
  useEffect(() => {
    setValue(workout.notes ?? "")
    lastSavedRef.current = workout.notes ?? ""
    setSaveState("idle")
  }, [workout.id])

  // Clear pending debounce on unmount so we don't fire a save after the
  // drawer closes (orphaned mutation, stale state writes).
  useEffect(() => {
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current)
    }
  }, [])

  function save(next: string) {
    if (next === lastSavedRef.current) return
    setSaveState("saving")
    update.mutate(
      { id: workout.id, patch: { notes: next } },
      {
        onSuccess: () => {
          lastSavedRef.current = next
          setSaveState("saved")
        },
        onError: () => setSaveState("error"),
      },
    )
  }

  function onChange(e: React.ChangeEvent<HTMLTextAreaElement>) {
    const next = e.target.value
    setValue(next)
    if (debounceRef.current) clearTimeout(debounceRef.current)
    debounceRef.current = setTimeout(() => save(next), 1000)
  }

  function onBlur() {
    if (debounceRef.current) {
      clearTimeout(debounceRef.current)
      debounceRef.current = null
    }
    save(value)
  }

  const indicator =
    saveState === "saving" ? "Saving…" :
    saveState === "saved"  ? "Saved" :
    saveState === "error"  ? "Could not save" :
    ""

  return (
    <div className="flex h-full flex-col p-4">
      <div className="mb-2 flex items-center justify-between">
        <label htmlFor="notes-textarea" className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          Coach notes (shown to client)
        </label>
        <span
          className={`text-[11px] ${
            saveState === "error" ? "text-red-400" : "text-muted-foreground"
          }`}
        >
          {indicator}
        </span>
      </div>
      <textarea
        id="notes-textarea"
        value={value}
        onChange={onChange}
        onBlur={onBlur}
        placeholder="Add a note for this workout. The client sees it on their hero card."
        className="min-h-[200px] flex-1 resize-none rounded-lg border border-zinc-800 bg-zinc-900 p-3 text-sm text-zinc-100 placeholder:text-zinc-600 focus:border-primary focus:outline-none"
      />
    </div>
  )
}
