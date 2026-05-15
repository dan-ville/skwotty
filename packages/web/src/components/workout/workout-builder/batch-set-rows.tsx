
import { useFormContext, useFieldArray } from "react-hook-form"
import {
  DndContext,
  closestCenter,
  PointerSensor,
  TouchSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core"
import {
  SortableContext,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable"
import { CSS } from "@dnd-kit/utilities"
import { Plus, Copy, X, Percent } from "lucide-react"
import { cn } from "@/lib/utils"
import { v4 as uuid } from "uuid"
import { RpePickerCompact } from "../rpe-picker"
import type { WorkoutBuilderFormData } from "./types"

export function BatchSetRows({
  exerciseIndex,
  isBodyweight,
  weightUnit = "lbs",
  defaultToPercent = false,
}: {
  exerciseIndex: number
  isBodyweight: boolean
  weightUnit?: string
  defaultToPercent?: boolean
}) {
  const { control, watch, setValue } = useFormContext<WorkoutBuilderFormData>()
  const { fields, append, remove, insert, move } = useFieldArray({
    control,
    name: `exercises.${exerciseIndex}.sets`,
  })

  const sets = watch(`exercises.${exerciseIndex}.sets`)
  // Swap the column header when every working set is %-prescribed. Mixed mode
  // (some %, some absolute) keeps the weight-unit label since the unit still
  // applies to the non-% rows.
  const workingSets = sets?.filter((s) => s.setType !== "warmup") ?? []
  const allPercent = workingSets.length > 0 && workingSets.every((s) => s.prescribedPct1rm != null)

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 250, tolerance: 5 } }),
  )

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
      prescribedPct1rm: current.prescribedPct1rm,
    })
  }

  function handleDragEnd(event: DragEndEvent) {
    const { active, over } = event
    if (!over || active.id === over.id) return
    const oldIndex = fields.findIndex((f) => f.uid === active.id)
    const newIndex = fields.findIndex((f) => f.uid === over.id)
    if (oldIndex === -1 || newIndex === -1) return
    move(oldIndex, newIndex)
    // Renumber sets after move
    const moved = watch(`exercises.${exerciseIndex}.sets`)
    moved.forEach((_, i) => {
      setValue(`exercises.${exerciseIndex}.sets.${i}.setNumber`, i + 1)
    })
  }

  return (
    <div className="mt-3">
      <div
        className={cn(
          "grid items-center gap-1.5 px-1 mb-1",
          isBodyweight
            ? "grid-cols-[2rem_minmax(0,1fr)_3rem_2rem_2rem]"
            : "grid-cols-[2rem_minmax(0,1fr)_1.5rem_minmax(0,1fr)_3rem_2rem_2rem]",
        )}
      >
        <span className="text-[10px] font-medium text-muted-foreground text-center">
          Set
        </span>
        {!isBodyweight && (
          <>
            <span
              className={cn(
                "text-[10px] font-medium text-center",
                allPercent ? "text-primary" : "text-muted-foreground",
              )}
            >
              {allPercent ? "% of 1RM" : weightUnit === "kg" ? "kg" : "lbs"}
            </span>
            <span />
          </>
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

      <DndContext
        sensors={sensors}
        collisionDetection={closestCenter}
        onDragEnd={handleDragEnd}
      >
        <SortableContext
          items={fields.map((f) => f.uid)}
          strategy={verticalListSortingStrategy}
        >
          {fields.map((field, setIndex) => {
            const set = sets[setIndex]
            if (!set) return null
            return (
              <SortableBatchSetRow
                key={field.id}
                uid={field.uid}
                setIndex={setIndex}
                exerciseIndex={exerciseIndex}
                isBodyweight={isBodyweight}
                set={set}
                onDuplicate={() => duplicateSet(setIndex)}
                onRemove={() => remove(setIndex)}
                canRemove={fields.length > 1}
              />
            )
          })}
        </SortableContext>
      </DndContext>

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
            prescribedPct1rm: defaultToPercent ? 75 : null,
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

function SortableBatchSetRow({
  uid,
  setIndex,
  exerciseIndex,
  isBodyweight,
  set,
  onDuplicate,
  onRemove,
  canRemove,
}: {
  uid: string
  setIndex: number
  exerciseIndex: number
  isBodyweight: boolean
  set: { weight: number | null; reps: number | null; rpe: number | null; prescribedPct1rm: number | null }
  onDuplicate: () => void
  onRemove: () => void
  canRemove: boolean
}) {
  const { setValue } = useFormContext<WorkoutBuilderFormData>()
  const isPercentMode = set.prescribedPct1rm !== null

  function togglePercentMode() {
    if (isPercentMode) {
      setValue(`exercises.${exerciseIndex}.sets.${setIndex}.prescribedPct1rm`, null, { shouldDirty: true })
    } else {
      // Switching to % erases the absolute weight; the value the client lifts is filled at workout time.
      setValue(`exercises.${exerciseIndex}.sets.${setIndex}.weight`, null, { shouldDirty: true })
      setValue(`exercises.${exerciseIndex}.sets.${setIndex}.prescribedPct1rm`, 75, { shouldDirty: true })
    }
  }
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: uid })

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  }

  return (
    <div
      ref={setNodeRef}
      style={style}
      {...attributes}
      {...listeners}
      className={cn(
        "grid items-center gap-1.5 px-1 py-1 rounded-lg touch-none",
        isBodyweight
          ? "grid-cols-[2rem_minmax(0,1fr)_3rem_2rem_2rem]"
          : "grid-cols-[2rem_minmax(0,1fr)_1.5rem_minmax(0,1fr)_3rem_2rem_2rem]",
        isDragging && "z-50 opacity-50 bg-secondary",
      )}
    >
      <span className="text-center text-xs font-mono text-muted-foreground cursor-grab active:cursor-grabbing">
        {setIndex + 1}
      </span>
      {!isBodyweight && (
        <>
          <input
            type="number"
            value={isPercentMode ? (set.prescribedPct1rm ?? "") : (set.weight ?? "")}
            onChange={(e) => {
              const val = e.target.value === "" ? null : Number(e.target.value)
              const field = isPercentMode ? "prescribedPct1rm" : "weight"
              setValue(
                `exercises.${exerciseIndex}.sets.${setIndex}.${field}`,
                val,
                { shouldDirty: true },
              )
            }}
            onPointerDown={(e) => e.stopPropagation()}
            className={cn(
              "h-8 w-full rounded border bg-secondary px-2 text-center font-mono text-sm outline-none",
              isPercentMode
                ? "border-primary/60 text-primary focus:border-primary"
                : "border-border focus:border-primary",
            )}
            placeholder={isPercentMode ? "%" : "—"}
            min={0}
            max={isPercentMode ? 200 : undefined}
            step={isPercentMode ? 1 : 0.5}
          />
          <button
            type="button"
            onClick={(e) => { e.stopPropagation(); togglePercentMode() }}
            onPointerDown={(e) => e.stopPropagation()}
            title={isPercentMode ? "Switch to absolute weight" : "Prescribe as % of 1RM"}
            className={cn(
              "flex h-7 w-6 items-center justify-center rounded text-[10px] font-semibold transition-colors",
              isPercentMode
                ? "bg-primary/15 text-primary"
                : "text-muted-foreground/50 hover:text-primary",
            )}
          >
            <Percent className="h-3 w-3" />
          </button>
        </>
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
        onClick={(e) => { e.stopPropagation(); onDuplicate() }}
        onPointerDown={(e) => e.stopPropagation()}
        className="flex h-8 w-8 items-center justify-center rounded text-muted-foreground/50 transition-colors hover:text-primary"
        title="Duplicate set"
      >
        <Copy className="h-3.5 w-3.5" />
      </button>
      <button
        type="button"
        onClick={(e) => { e.stopPropagation(); onRemove() }}
        onPointerDown={(e) => e.stopPropagation()}
        disabled={!canRemove}
        className="flex h-8 w-8 items-center justify-center rounded text-muted-foreground hover:text-destructive disabled:opacity-30"
      >
        <X className="h-3.5 w-3.5" />
      </button>
    </div>
  )
}
