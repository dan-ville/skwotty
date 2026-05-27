import { useState, useEffect } from "react"
import { useFormContext } from "react-hook-form"
import type { WorkoutBuilderFormData } from "./types"
import type { SetController, SetValue } from "./set-controller-types"
import { useWorkout, type SetData } from "@/lib/api"
import { useToast } from "@/components/ui/toast"

/**
 * Returns a uniform controller for whichever state model the current mode uses.
 * This file currently implements the **batch** branch (RHF). The live branch lands in Task 3.
 *
 * The hook intentionally does NOT own the array operations (duplicate / remove);
 * those are wired by the owning SetRowsList via useFieldArray.
 */
export function useBatchSetController(opts: {
  exerciseIndex: number
  setIndex: number
}): SetController {
  const { watch, setValue } = useFormContext<WorkoutBuilderFormData>()
  const raw = watch(`exercises.${opts.exerciseIndex}.sets.${opts.setIndex}`)

  const value: SetValue = {
    uid: raw.uid,
    setNumber: raw.setNumber,
    setType: raw.setType,
    weight: raw.weight,
    reps: raw.reps,
    rpe: raw.rpe,
    prescribedPct1rm: raw.prescribedPct1rm,
    skipped: (raw as { skipped?: boolean }).skipped ?? false,
  }

  const isPercent = value.prescribedPct1rm !== null

  return {
    value,
    callbacks: {
      onDraftChange: (patch) => {
        for (const [k, v] of Object.entries(patch)) {
          setValue(
            `exercises.${opts.exerciseIndex}.sets.${opts.setIndex}.${k}` as string as never,
            v as never,
            { shouldDirty: true },
          )
        }
      },
      onCommit: () => {
        // Batch already committed via setValue. No-op.
      },
      onTogglePercent: () => {
        if (isPercent) {
          setValue(`exercises.${opts.exerciseIndex}.sets.${opts.setIndex}.prescribedPct1rm`, null, { shouldDirty: true })
        } else {
          // Switching to % erases the absolute weight — the value the client lifts is filled at workout time.
          setValue(`exercises.${opts.exerciseIndex}.sets.${opts.setIndex}.weight`, null, { shouldDirty: true })
          setValue(`exercises.${opts.exerciseIndex}.sets.${opts.setIndex}.prescribedPct1rm`, 75, { shouldDirty: true })
        }
      },
      onToggleComplete: () => {
        // Batch modes never complete a set; the workout saves as a unit.
      },
      onDuplicate: () => {
        throw new Error("onDuplicate must be wired by the owning SetRowsList (batch)")
      },
      onRemove: () => {
        throw new Error("onRemove must be wired by the owning SetRowsList (batch)")
      },
      onSkip: () => {
        setValue(
          `exercises.${opts.exerciseIndex}.sets.${opts.setIndex}.skipped`,
          !value.skipped,
          { shouldDirty: true },
        )
      },
    },
  }
}

/**
 * Controller for live + completed-edit modes. Each field has local "draft" state
 * so the user can type freely; on commit (input blur) we fire the appropriate
 * `useWorkout` mutation. Completion + duplicate + remove are direct mutations.
 *
 * `setCount` is required because `addSet` uses it to derive the new set's
 * setNumber (setCount + 1). The owning SetRowsList passes `exercise.sets.length`.
 */
export function useLiveSetController(opts: {
  set: SetData
  exerciseId: string
  workoutId: string
  isBodyweight: boolean
  /** Total number of sets on the exercise — used by addSet to derive setNumber. */
  setCount: number
  onCompletedTransition?: () => void
}): SetController {
  const { toast } = useToast()
  const { updateSet, deleteSet, addSet } = useWorkout(opts.workoutId, {
    onError: (action) => toast(`Failed to ${action}`, "error"),
  })

  // Drafts — initialized from the set, re-synced when server values change
  // (matches existing LiveSetRow / EditableSetRowInline behavior).
  const [draft, setDraft] = useState<SetValue>({
    uid: opts.set.id,
    setNumber: opts.set.setNumber,
    setType: opts.set.setType as SetValue["setType"],
    weight: opts.set.weight,
    reps: opts.set.reps,
    rpe: opts.set.rpe,
    prescribedPct1rm: opts.set.prescribedPct1rm ?? null,
    durationSec: opts.set.durationSec ?? null,
    completed: opts.set.completed,
    skipped: (opts.set as { skipped?: boolean }).skipped ?? false,
  })

  useEffect(() => {
    setDraft((prev) => ({
      ...prev,
      weight: opts.set.weight,
      reps: opts.set.reps,
      rpe: opts.set.rpe,
      durationSec: opts.set.durationSec ?? null,
      completed: opts.set.completed,
      prescribedPct1rm: opts.set.prescribedPct1rm ?? null,
      setNumber: opts.set.setNumber,
    }))
  }, [
    opts.set.weight,
    opts.set.reps,
    opts.set.rpe,
    opts.set.durationSec,
    opts.set.completed,
    opts.set.prescribedPct1rm,
    opts.set.setNumber,
  ])

  function commitChangedFields() {
    const changed: Partial<Pick<SetData, "weight" | "reps" | "rpe" | "durationSec">> = {}
    if (draft.weight !== opts.set.weight) changed.weight = draft.weight
    if (draft.reps !== opts.set.reps) changed.reps = draft.reps
    if (draft.rpe !== opts.set.rpe) changed.rpe = draft.rpe
    if ((draft.durationSec ?? null) !== (opts.set.durationSec ?? null))
      changed.durationSec = draft.durationSec ?? null
    if (Object.keys(changed).length === 0) return
    updateSet.mutate({ exerciseId: opts.exerciseId, setId: opts.set.id, data: changed })
  }

  return {
    value: draft,
    callbacks: {
      onDraftChange: (patch) => setDraft((prev) => ({ ...prev, ...patch })),
      onCommit: commitChangedFields,
      onTogglePercent: () => {
        // Live mode has no toggle (capabilities.showPrescribedToggle === false).
        // Defensive no-op — the SetRow will not render the toggle button.
      },
      onToggleComplete: () => {
        const willBeCompleted = !opts.set.completed
        updateSet.mutate({
          exerciseId: opts.exerciseId,
          setId: opts.set.id,
          data: {
            completed: willBeCompleted,
            weight: opts.isBodyweight ? 0 : (draft.weight ?? null),
            reps: draft.reps,
            rpe: draft.rpe,
          },
        })
        if (willBeCompleted) opts.onCompletedTransition?.()
      },
      onDuplicate: () => {
        addSet.mutate({
          exerciseId: opts.exerciseId,
          isBodyweight: opts.isBodyweight,
          setCount: opts.setCount,
          weight: opts.set.weight,
          reps: opts.set.reps,
          rpe: opts.set.rpe,
          setType: opts.set.setType,
        })
      },
      onRemove: () => {
        deleteSet.mutate({ exerciseId: opts.exerciseId, setId: opts.set.id })
      },
      onSkip: async () => {
        const willSkip = !draft.skipped
        await updateSet.mutateAsync({
          exerciseId: opts.exerciseId,
          setId: opts.set.id,
          data: {
            skipped: willSkip,
            completed: willSkip ? true : opts.set.completed,
          },
        })
      },
    },
  }
}
