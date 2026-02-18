"use client"

import { useFormContext, useFieldArray } from "react-hook-form"
import { Plus, X } from "lucide-react"
import { cn } from "@/lib/utils"
import { v4 as uuid } from "uuid"
import { SET_TYPES } from "../constants"
import { RpePickerCompact } from "../rpe-picker"
import { SetTypeBadge } from "../set-type-badge"
import type { WorkoutBuilderFormData } from "./types"

export function BatchSetRows({
  exerciseIndex,
  isBodyweight,
}: {
  exerciseIndex: number
  isBodyweight: boolean
}) {
  const { control, watch, setValue } = useFormContext<WorkoutBuilderFormData>()
  const { fields, append, remove } = useFieldArray({
    control,
    name: `exercises.${exerciseIndex}.sets`,
  })

  const sets = watch(`exercises.${exerciseIndex}.sets`)

  function cycleSetType(setIndex: number) {
    const current = sets[setIndex]?.setType ?? "working"
    const currentIdx = SET_TYPES.indexOf(current as (typeof SET_TYPES)[number])
    const next = SET_TYPES[(currentIdx + 1) % SET_TYPES.length]
    setValue(`exercises.${exerciseIndex}.sets.${setIndex}.setType`, next, {
      shouldDirty: true,
    })
  }

  return (
    <div className="mt-3">
      <div className="grid grid-cols-[2rem_2.5rem_1fr_1fr_3rem_2rem] items-center gap-1.5 px-1 mb-1">
        <span className="text-[10px] font-medium text-muted-foreground text-center">
          Set
        </span>
        <span className="text-[10px] font-medium text-muted-foreground text-center">
          Type
        </span>
        {!isBodyweight && (
          <span className="text-[10px] font-medium text-muted-foreground text-center">
            Weight
          </span>
        )}
        <span
          className={cn(
            "text-[10px] font-medium text-muted-foreground text-center",
            isBodyweight && "col-span-2",
          )}
        >
          Reps
        </span>
        <span className="text-[10px] font-medium text-muted-foreground text-center">
          RPE
        </span>
        <span />
      </div>

      {fields.map((field, setIndex) => {
        const set = sets[setIndex]
        if (!set) return null
        return (
          <div
            key={field.id}
            className="grid grid-cols-[2rem_2.5rem_1fr_1fr_3rem_2rem] items-center gap-1.5 px-1 py-1"
          >
            <span className="text-center text-xs font-mono text-muted-foreground">
              {setIndex + 1}
            </span>
            <SetTypeBadge
              setType={set.setType}
              variant="button"
              onClick={() => cycleSetType(setIndex)}
            />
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
                step={2.5}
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
              className={cn(
                "h-8 w-full rounded border border-border bg-secondary px-2 text-center font-mono text-sm outline-none focus:border-primary",
                isBodyweight && "col-span-2",
              )}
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
