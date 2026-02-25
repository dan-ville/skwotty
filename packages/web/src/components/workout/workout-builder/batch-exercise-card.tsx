
import { useState } from "react"
import { useFormContext } from "react-hook-form"
import { useSortable } from "@dnd-kit/sortable"
import { CSS } from "@dnd-kit/utilities"
import {
  GripVertical,
  Copy,
  Trash2,
  Link2,
  Settings,
} from "lucide-react"
import { cn } from "@/lib/utils"
import { supersetColors } from "../constants"
import { BatchSetRows } from "./batch-set-rows"
import type { WorkoutBuilderFormData } from "./types"

export function BatchExerciseCard({
  index,
  item,
  onRemove,
  onDuplicate,
  onToggleSuperset,
}: {
  index: number
  item: WorkoutBuilderFormData["exercises"][number]
  onRemove: () => void
  onDuplicate: () => void
  onToggleSuperset: () => void
}) {
  const { register, watch, setValue } = useFormContext<WorkoutBuilderFormData>()
  const [showSettings, setShowSettings] = useState(false)
  const restSeconds = watch(`exercises.${index}.restSeconds`) ?? 0
  const restMin = Math.floor(restSeconds / 60)
  const restSec = restSeconds % 60
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: item.uid })

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  }

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={cn(
        "rounded-xl border border-border bg-card transition-shadow",
        isDragging && "shadow-xl opacity-80 z-50",
        item.supersetGroup !== null &&
          `border-l-4 ${supersetColors[((item.supersetGroup ?? 1) - 1) % supersetColors.length]}`,
      )}
    >
      <div className="flex items-center gap-2 p-4 pb-1">
        <button
          type="button"
          {...attributes}
          {...listeners}
          className="flex h-10 w-10 cursor-grab items-center justify-center rounded-lg text-muted-foreground hover:bg-secondary active:cursor-grabbing"
        >
          <GripVertical className="h-5 w-5" />
        </button>
        <div className="flex-1">
          <h4 className="font-semibold">{item.exerciseName}</h4>
          <span className="text-xs text-muted-foreground capitalize">
            {item.equipment}
            {item.sets && (
              <span className="ml-1.5 text-muted-foreground/70">
                · {item.sets.length} {item.sets.length === 1 ? "set" : "sets"}
              </span>
            )}
          </span>
        </div>
        <div className="flex gap-1">
          <button
            type="button"
            onClick={() => setShowSettings(!showSettings)}
            className={cn(
              "flex h-9 w-9 items-center justify-center rounded-lg transition-colors",
              showSettings
                ? "bg-primary/10 text-primary"
                : "text-muted-foreground hover:bg-secondary",
            )}
            title="Settings"
          >
            <Settings className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={onToggleSuperset}
            className={cn(
              "flex h-9 w-9 items-center justify-center rounded-lg transition-colors",
              item.supersetGroup !== null
                ? "bg-primary/10 text-primary"
                : "text-muted-foreground hover:bg-secondary",
            )}
            title="Superset"
          >
            <Link2 className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={onDuplicate}
            className="flex h-9 w-9 items-center justify-center rounded-lg text-muted-foreground hover:bg-secondary"
            title="Duplicate"
          >
            <Copy className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={onRemove}
            className="flex h-9 w-9 items-center justify-center rounded-lg text-destructive hover:bg-destructive/10"
            title="Remove"
          >
            <Trash2 className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Collapsible settings */}
      {showSettings && (
        <div className="border-t border-border bg-secondary/30 px-4 py-3 mx-4 mb-2 rounded-lg">
          <div className="flex flex-wrap items-center gap-4">
            <div className="flex items-center gap-2">
              <label className="text-xs font-medium text-muted-foreground">
                Rest
              </label>
              <input
                type="hidden"
                {...register(`exercises.${index}.restSeconds`, {
                  valueAsNumber: true,
                })}
              />
              <input
                type="number"
                value={restMin}
                onChange={(e) => {
                  const m = Math.max(
                    0,
                    Math.min(99, parseInt(e.target.value) || 0),
                  )
                  setValue(`exercises.${index}.restSeconds`, m * 60 + restSec)
                }}
                className="h-9 w-12 rounded-lg border border-border bg-secondary px-1 text-center font-mono text-sm outline-none focus:border-primary"
                min={0}
                max={99}
              />
              <span className="text-xs text-muted-foreground">m</span>
              <input
                type="number"
                value={restSec}
                onChange={(e) => {
                  const s = Math.max(
                    0,
                    Math.min(59, parseInt(e.target.value) || 0),
                  )
                  setValue(`exercises.${index}.restSeconds`, restMin * 60 + s)
                }}
                className="h-9 w-12 rounded-lg border border-border bg-secondary px-1 text-center font-mono text-sm outline-none focus:border-primary"
                min={0}
                max={59}
                step={5}
              />
              <span className="text-xs text-muted-foreground">s</span>
            </div>
          </div>
          <div className="mt-2">
            <label className="block text-xs font-medium text-muted-foreground mb-1">
              Notes
            </label>
            <textarea
              {...register(`exercises.${index}.notes`)}
              placeholder="Optional"
              maxLength={250}
              rows={1}
              onInput={(e) => {
                const el = e.currentTarget
                el.style.height = "auto"
                el.style.height = el.scrollHeight + "px"
              }}
              className="min-h-9 w-full resize-none overflow-hidden rounded-lg border border-border bg-secondary px-3 py-2 text-sm outline-none focus:border-primary"
            />
          </div>
        </div>
      )}

      {/* Notes — always visible */}
      <div className="px-4">
        {item.notes ? (
          <textarea
            {...register(`exercises.${index}.notes`)}
            maxLength={250}
            rows={1}
            onInput={(e) => {
              const el = e.currentTarget
              el.style.height = "auto"
              el.style.height = el.scrollHeight + "px"
            }}
            className="min-h-8 w-full resize-none overflow-hidden rounded-lg border border-border bg-secondary/30 px-3 py-1.5 text-sm text-muted-foreground outline-none focus:border-primary"
          />
        ) : (
          <button
            type="button"
            onClick={() => {
              setValue(`exercises.${index}.notes`, " ", { shouldDirty: true })
              // Focus will happen on next render
            }}
            className="mb-1 text-xs text-muted-foreground/60 hover:text-primary transition-colors"
          >
            + Add note
          </button>
        )}
      </div>

      <div className="px-4 pb-4">
        <BatchSetRows exerciseIndex={index} isBodyweight={item.isBodyweight} weightUnit={item.weightUnit ?? "lbs"} />
      </div>
    </div>
  )
}
