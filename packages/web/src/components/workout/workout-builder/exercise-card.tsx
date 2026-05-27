
// ─────────────────────────────────────────────────────────────────────────────
// exercise-card.tsx
//
// Three exercise-card variants co-located in one file. They share the
// `getExerciseCardCapabilities` helper and delegate row rendering to
// BatchSetRowsList / LiveSetRowsList, but keep separate function bodies
// because each uses a different hook (useFormContext vs useWorkout) — mixing
// them via conditional hooks would be invalid React.
//
//   BatchExerciseCard    – template / planned / log modes (RHF)
//   LiveExerciseCard     – live mode (useWorkout)
//   EditableExerciseCard – completed edit mode (dnd-kit only)
// ─────────────────────────────────────────────────────────────────────────────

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
  Timer,
  ChevronDown,
  ChevronUp,
  Check,
} from "lucide-react"
import { cn } from "@/lib/utils"
import { useToast } from "@/components/ui/toast"
import { useWorkout, useOneRepMaxes, type WorkoutExerciseData } from "@/lib/api"
import { supersetColors } from "../constants"
import { BatchSetRowsList, LiveSetRowsList } from "./set-rows-list"
import { LiveExerciseSettingsPanel } from "./live-exercise-settings"
import { NotesTextarea } from "@/components/ui/notes-textarea"
import { getExerciseCardCapabilities } from "./capabilities"
import type { WorkoutBuilderFormData } from "./types"

// ─────────────────────────────────────────────────────────────────────────────
// BatchExerciseCard
// ─────────────────────────────────────────────────────────────────────────────

export function BatchExerciseCard({
  index,
  item,
  onRemove,
  onDuplicate,
  onToggleSuperset,
  defaultToPercent = false,
  selectionMode,
  onToggleSelection,
}: {
  index: number
  item: WorkoutBuilderFormData["exercises"][number]
  onRemove: () => void
  onDuplicate: () => void
  onToggleSuperset: () => void
  defaultToPercent?: boolean
  selectionMode?: {
    kind: "create" | "edit"
    activeGroupId: number | null
    isSelected: boolean
    isSeed: boolean
    isDisabledOtherGroup: boolean
  } | null
  onToggleSelection?: () => void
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

  // Capability flags (batch modes: template / planned / log)
  const caps = getExerciseCardCapabilities("template", {})

  return (
    <div
      ref={setNodeRef}
      style={style}
      data-card-uid={item.uid}
      onClick={
        selectionMode && !selectionMode.isDisabledOtherGroup && onToggleSelection
          ? (e) => {
              // Don't fire on buttons inside the card
              if ((e.target as HTMLElement).closest("button,input,textarea")) return
              onToggleSelection()
            }
          : undefined
      }
      className={cn(
        "relative rounded-xl border border-border bg-card transition-shadow",
        isDragging && "shadow-xl opacity-80 z-50",
        item.supersetGroup !== null &&
          `border-l-4 ${supersetColors[((item.supersetGroup ?? 1) - 1) % supersetColors.length]}`,
        selectionMode && selectionMode.isSelected && "ring-2 ring-primary bg-primary/5",
        selectionMode && selectionMode.isDisabledOtherGroup && "opacity-40 pointer-events-none",
        selectionMode && "cursor-pointer",
      )}
    >
      {selectionMode && (
        <div className="absolute right-3 top-3 z-10">
          {selectionMode.isSelected ? (
            <div className="flex h-6 w-6 items-center justify-center rounded-full bg-primary text-primary-foreground">
              <Check className="h-4 w-4" />
            </div>
          ) : (
            <div className="h-6 w-6 rounded-full border-2 border-muted-foreground/40" />
          )}
        </div>
      )}
      <div className="flex items-center gap-2 p-4 pb-1">
        {/* Drag handle — always visible in batch mode */}
        {caps.showCardDragHandle && !selectionMode && (
          <button
            type="button"
            {...attributes}
            {...listeners}
            className="flex h-10 w-10 cursor-grab items-center justify-center rounded-lg text-muted-foreground hover:bg-secondary active:cursor-grabbing"
          >
            <GripVertical className="h-5 w-5" />
          </button>
        )}
        <div className="flex-1">
          <div className="flex items-center gap-2">
            <h4 className="font-semibold">{item.exerciseName}</h4>
            {item.supersetGroup != null && !selectionMode && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation()
                  onToggleSuperset()
                }}
                className="rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-semibold text-primary transition-colors hover:bg-primary/20"
                title="Edit superset"
                aria-label="Edit superset"
              >
                {String.fromCharCode(64 + ((((item.supersetGroup - 1) % 26) + 26) % 26 + 1))}
              </button>
            )}
          </div>
          <span className="text-xs text-muted-foreground capitalize">
            {item.equipment}
            {item.sets && (
              <span className="ml-1.5 text-muted-foreground/70">
                · {item.sets.length} {item.sets.length === 1 ? "set" : "sets"}
              </span>
            )}
          </span>
        </div>

        {/* Batch toolbar: Settings / Superset / Duplicate / Trash */}
        {caps.showBatchToolbar && !selectionMode && (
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
            {caps.showSupersetToggle && (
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
            )}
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
        )}
      </div>

      {/* Collapsible settings (rest timer inputs) */}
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
        </div>
      )}

      {/* Inline notes + rest timer indicator */}
      <div className="px-4 space-y-1">
        <NotesTextarea
          value={watch(`exercises.${index}.notes`) ?? ""}
          onChange={(e) => setValue(`exercises.${index}.notes`, e.target.value)}
        />
        <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <Timer className="h-3.5 w-3.5" />
          <span className="font-mono">
            Rest:{" "}
            {item.restSeconds
              ? `${Math.floor(item.restSeconds / 60)}m ${item.restSeconds % 60}s`
              : "Off"}
          </span>
        </div>
      </div>

      <div className="px-4 pb-4">
        <BatchSetRowsList
          exerciseIndex={index}
          isBodyweight={item.isBodyweight}
          weightUnit={item.weightUnit ?? "lbs"}
          defaultToPercent={defaultToPercent}
        />
      </div>
    </div>
  )
}

// ─────────────────────────────────────────────────────────────────────────────
// LiveExerciseCard
// ─────────────────────────────────────────────────────────────────────────────

export function LiveExerciseCard({
  exercise,
  workoutId,
  onRemove,
  onStartRest,
  isWarmupCard,
  reorderMode,
}: {
  exercise: WorkoutExerciseData
  workoutId: string
  onRemove: () => void
  onStartRest: (restSeconds?: number | null) => void
  isWarmupCard?: boolean
  reorderMode?: boolean
}) {
  const [collapsed, setCollapsed] = useState(false)
  const [showSettings, setShowSettings] = useState(false)
  const [notes, setNotes] = useState(exercise.notes ?? "")
  const { toast } = useToast()
  const { updateExerciseSettings } = useWorkout(workoutId, {
    onError: (action) => toast(`Failed to ${action}`, "error"),
  })
  const completedCount = exercise.sets.filter((s) => s.completed).length
  const hasPrescribedPct = exercise.sets.some((s) => s.prescribedPct1rm != null)
  const { map: oneRepMaxMap } = useOneRepMaxes(hasPrescribedPct ? [exercise.exercise.id] : undefined)
  const oneRepMax = oneRepMaxMap.get(exercise.exercise.id)?.weight ?? null

  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: exercise.id })
  const style = { transform: CSS.Transform.toString(transform), transition }

  const caps = getExerciseCardCapabilities("live", { reorderMode })

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={cn(
        "rounded-xl border",
        "overflow-hidden",
        isWarmupCard
          ? "border-amber-500/30 bg-amber-500/5"
          : "border-border bg-card",
        isDragging && "z-50 opacity-50",
        exercise.supersetGroup != null &&
          `border-l-4 ${supersetColors[((exercise.supersetGroup ?? 1) - 1) % supersetColors.length]}`,
      )}
    >
      <div className="flex w-full items-center gap-3 p-4">
        {/* Conditional drag handle — only in reorder mode */}
        {caps.showCardDragHandle && (
          <button
            type="button"
            {...attributes}
            {...listeners}
            className="flex h-10 w-10 cursor-grab items-center justify-center rounded-lg text-muted-foreground hover:bg-secondary active:cursor-grabbing"
          >
            <GripVertical className="h-5 w-5" />
          </button>
        )}

        {/* Collapse toggle button wrapping exercise info */}
        <button
          onClick={() => setCollapsed(!collapsed)}
          className="flex flex-1 items-center gap-3"
        >
          <div className="flex-1 text-left">
            <div className="flex items-center gap-2">
              <h3 className="font-semibold">{exercise.exercise.name}</h3>
              {/* Warm-up badge */}
              {caps.warmupTreatment && isWarmupCard && (
                <span className="rounded-full bg-amber-500/20 px-2 py-0.5 text-[10px] font-semibold uppercase text-amber-500">
                  Warm-up
                </span>
              )}
              {/* Superset badge */}
              {exercise.supersetGroup != null && (
                <span className="rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-semibold text-primary">
                  {String.fromCharCode(64 + exercise.supersetGroup)}
                </span>
              )}
            </div>
            <p className="text-xs text-muted-foreground capitalize">
              {exercise.exercise.equipment}
            </p>
          </div>
          {/* Completed counter */}
          {caps.showCompletedCounter && (
            <span className="text-sm font-medium text-muted-foreground">
              {completedCount}/{exercise.sets.length}
            </span>
          )}
          {/* Collapse chevron */}
          {caps.showCollapseToggle && (
            collapsed ? (
              <ChevronDown className="h-4 w-4 text-muted-foreground" />
            ) : (
              <ChevronUp className="h-4 w-4 text-muted-foreground" />
            )
          )}
        </button>

        {/* Live toolbar: Trash + Settings */}
        {caps.showLiveToolbar && (
          <div className="flex items-center gap-0.5">
            <button
              onClick={(e) => {
                e.stopPropagation()
                onRemove()
              }}
              className="flex h-8 w-8 items-center justify-center rounded-lg text-muted-foreground hover:text-destructive transition-colors"
              title="Remove exercise"
            >
              <Trash2 className="h-4 w-4" />
            </button>
            <button
              onClick={(e) => {
                e.stopPropagation()
                setShowSettings(!showSettings)
              }}
              className={cn(
                "flex h-8 w-8 items-center justify-center rounded-lg transition-colors",
                showSettings
                  ? "bg-primary/10 text-primary"
                  : "text-muted-foreground hover:text-foreground",
              )}
              title="Exercise settings"
            >
              <Settings className="h-4 w-4" />
            </button>
          </div>
        )}
      </div>

      {showSettings && (
        <LiveExerciseSettingsPanel exercise={exercise} workoutId={workoutId} />
      )}

      {!collapsed && (
        <>
          {/* Inline notes + rest timer */}
          <div className="px-4 pb-2 space-y-1">
            <NotesTextarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              onBlur={() => {
                if (notes !== (exercise.notes ?? "")) {
                  updateExerciseSettings.mutate({
                    exerciseEntryId: exercise.id,
                    data: { notes },
                  })
                }
              }}
            />
            <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <Timer className="h-3.5 w-3.5" />
              <span className="font-mono">
                Rest: {exercise.restSeconds ? `${Math.floor(exercise.restSeconds / 60)}m ${exercise.restSeconds % 60}s` : "Off"}
              </span>
            </div>
          </div>
          <div className="border-t border-border px-2 pb-3">
            <LiveSetRowsList
              exercise={exercise}
              workoutId={workoutId}
              mode="live"
              reorderMode={reorderMode}
              oneRepMax={oneRepMax}
              onCompletedTransition={() => onStartRest(exercise.restSeconds)}
            />
          </div>
        </>
      )}
    </div>
  )
}

// ─────────────────────────────────────────────────────────────────────────────
// EditableExerciseCard
// ─────────────────────────────────────────────────────────────────────────────

export function EditableExerciseCard({
  exercise,
  workoutId,
  onRemove,
}: {
  exercise: WorkoutExerciseData
  workoutId: string
  onRemove: () => void
}) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: exercise.id })
  const cardStyle = { transform: CSS.Transform.toString(transform), transition }

  // Capability flags (completed mode — drag handle always shown since edit DnD
  // wraps the entire list, reorderMode is implicitly always true here)
  // Note: getExerciseCardCapabilities("completed", {}) would give showCardDragHandle=false
  // because reorderMode is not passed. The original EditableExerciseCard always shows
  // the drag handle unconditionally (the parent wraps it in a DndContext), so we
  // preserve that original behavior directly rather than routing through caps.

  return (
    <div
      ref={setNodeRef}
      style={cardStyle}
      className={cn(
        "rounded-xl border border-border bg-card overflow-hidden",
        isDragging && "z-50 opacity-50",
      )}
    >
      <div className="flex items-center gap-3 p-4">
        <button
          type="button"
          {...attributes}
          {...listeners}
          className="flex h-10 w-10 cursor-grab items-center justify-center rounded-lg text-muted-foreground hover:bg-secondary active:cursor-grabbing"
        >
          <GripVertical className="h-5 w-5" />
        </button>
        <div className="flex-1">
          <h3 className="font-semibold">{exercise.exercise.name}</h3>
          <p className="text-xs text-muted-foreground capitalize">
            {exercise.exercise.equipment}
          </p>
        </div>
        <button
          onClick={onRemove}
          className="flex h-10 w-10 items-center justify-center rounded-lg text-destructive hover:bg-destructive/10"
          title="Remove exercise"
        >
          <Trash2 className="h-4 w-4" />
        </button>
      </div>
      <div className="border-t border-border px-2 pb-3">
        <LiveSetRowsList
          exercise={exercise}
          workoutId={workoutId}
          mode="completed"
        />
      </div>
    </div>
  )
}
