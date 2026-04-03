
import { useFormContext, useFieldArray } from "react-hook-form"
import { Plus, Copy, X } from "lucide-react"
import { cn } from "@/lib/utils"
import { v4 as uuid } from "uuid"
import { RpePickerCompact } from "../rpe-picker"
import type { WorkoutBuilderFormData } from "./types"

export function BatchSetRows({
  exerciseIndex,
  isBodyweight,
  weightUnit = "lbs",
}: {
  exerciseIndex: number
  isBodyweight: boolean
  weightUnit?: string
}) {
  const { control, watch, setValue } = useFormContext<WorkoutBuilderFormData>()
  const { fields, append, remove, insert } = useFieldArray({
    control,
    name: `exercises.${exerciseIndex}.sets`,
  })

  const sets = watch(`exercises.${exerciseIndex}.sets`)

  function duplicateSet(setIndex: number) {
    const current = sets[setIndex]
    if (!current) return
    insert(setIndex + 1, {
      uid: uuid(),
      setNumber: setIndex + 2,
      setType: current.setType,
      weight: current.weight,
      reps: current.reps,
      rpe: current.rpe,
    })
  }

  return (
    <div className="mt-3">
      <div
        className={cn(
          "grid items-center gap-1.5 px-1 mb-1",
          isBodyweight
            ? "grid-cols-[2rem_minmax(0,1fr)_3rem_2rem_2rem]"
            : "grid-cols-[2rem_minmax(0,1fr)_minmax(0,1fr)_3rem_2rem_2rem]",
        )}
      >
        <span className="text-[10px] font-medium text-muted-foreground text-center">
          Set
        </span>
        {!isBodyweight && (
          <span className="text-[10px] font-medium text-muted-foreground text-center">
            {weightUnit === "kg" ? "kg" : "lbs"}
          </span>
        )}
        <span className="text-[10px] font-medium text-muted-foreground text-center">
          Reps
        </span>
        <span className="text-[10px] font-medium text-muted-foreground text-center">
          RPE
        </span>
        <span />
        <span />
      </div>

      {fields.map((field, setIndex) => {
        const set = sets[setIndex]
        if (!set) return null
        return (
          <div
            key={field.id}
            className={cn(
              "grid items-center gap-1.5 px-1 py-1",
              isBodyweight
                ? "grid-cols-[2rem_1fr_3rem_2rem_2rem]"
                : "grid-cols-[2rem_1fr_1fr_3rem_2rem_2rem]",
            )}
          >
            <span className="text-center text-xs font-mono text-muted-foreground">
              {setIndex + 1}
            </span>
            {!isBodyweight && (
              <input
                type="number"
                value={set.weight ?? ""}
                onChange={(e) => {
                  const val =
                    e.target.value === "" ? null : Number(e.target.value)
                  setValue(
                    `exercises.${exerciseIndex}.sets.${setIndex}.weight`,
                    val,
                    { shouldDirty: true },
                  )
                }}
                className="h-8 w-full rounded border border-border bg-secondary px-2 text-center font-mono text-sm outline-none focus:border-primary"
                placeholder="—"
                min={0}
                step={0.5}
              />
            )}
            <input
              type="number"
              value={set.reps ?? ""}
              onChange={(e) => {
                const val =
                  e.target.value === "" ? null : Number(e.target.value)
                setValue(
                  `exercises.${exerciseIndex}.sets.${setIndex}.reps`,
                  val,
                  { shouldDirty: true },
                )
              }}
              className="h-8 w-full rounded border border-border bg-secondary px-2 text-center font-mono text-sm outline-none focus:border-primary"
              placeholder="—"
              min={1}
            />
            <RpePickerCompact
              value={set.rpe}
              onChange={(rpe) => {
                setValue(
                  `exercises.${exerciseIndex}.sets.${setIndex}.rpe`,
                  rpe,
                  { shouldDirty: true },
                )
              }}
            />
            <button
              type="button"
              onClick={() => duplicateSet(setIndex)}
              className="flex h-8 w-8 items-center justify-center rounded text-muted-foreground/50 transition-colors hover:text-primary"
              title="Duplicate set"
            >
              <Copy className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => remove(setIndex)}
              disabled={fields.length <= 1}
              className="flex h-8 w-8 items-center justify-center rounded text-muted-foreground hover:text-destructive disabled:opacity-30"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )
      })}

      <button
        type="button"
        onClick={() =>
          append({
            uid: uuid(),
            setNumber: fields.length + 1,
            setType: "working",
            weight: null,
            reps: null,
            rpe: null,
          })
        }
        className="mt-1.5 flex h-8 w-full items-center justify-center gap-1 rounded-lg text-xs font-medium text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
      >
        <Plus className="h-3.5 w-3.5" />
        Add Set
      </button>
    </div>
  )
}
