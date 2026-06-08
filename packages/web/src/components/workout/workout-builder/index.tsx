import { useState, useEffect, useRef } from "react"
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query"
import { useRouter } from "@tanstack/react-router"
import {
  useForm,
  useFieldArray,
  FormProvider,
} from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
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
  verticalListSortingStrategy,
} from "@dnd-kit/sortable"
import {
  Plus,
  X,
  Save,
  Check,
  Timer,
  Flame,
  Clock,
  Dumbbell,
  Weight,
  Pencil,
  Trash2,
  Share2,
  ArrowUpDown,
  FileText,
} from "lucide-react"
import {
  cn,
  formatDuration,
  calculateVolume,
} from "@/lib/utils"
import { v4 as uuid } from "uuid"
import { useIsMobile } from "@/hooks/use-mobile"
import { CreateExerciseModal } from "@/components/exercises/create-exercise-modal"
import { workoutBuilderFormSchema } from "@/lib/validators"
import { ExercisePickerModal } from "../exercise-picker-modal"
import { TemplatePickerModal } from "../template-picker-modal"
import { MobileLiveWorkout } from "./mobile/mobile-live-workout"
import { WorkoutHeader } from "../workout-header"
import { StatCard } from "@/components/ui/stat-card"
import { useToast } from "@/components/ui/toast"
import { useTimer, useRestTimer } from "@/lib/hooks"
import {
  useWorkout,
  useExercises,
  useUser,
  api,
  queryKeys,
  type Exercise,
  type Blueprint,
  type BlueprintExercise,
} from "@/lib/api"
import { makeDefaultSets, type WorkoutBuilderFormData } from "./types"
import { BatchExerciseCard, LiveExerciseCard, EditableExerciseCard } from "./exercise-card"
import { ReadOnlyExerciseCard } from "./completed-read-only-card"
import { assignGroupId, commitGroup, editGroup, ungroupExercise, splitOnDragOut, joinGroupByPosition } from "./superset-ops"
import { SupersetGroupFrame } from "./superset-bracket"
import { SelectionModeBanner } from "./selection-mode-banner"
import { SelectionModeActionBar } from "./selection-mode-action-bar"
import { BuilderHeaderActions } from "./builder-header-actions"
import {
  FinishWorkoutModal,
  CancelWorkoutModal,
  DeleteWorkoutModal,
  RestTimerBanner,
} from "./modals"

// ── Types ──

export type BuilderMode = "template" | "planned" | "log" | "live" | "completed"

type WorkoutBuilderProps = {
  workoutId?: string
  mode: BuilderMode
  onSave?: (workout: { id: string; name: string }) => void
  onClose?: () => void
}

// ══════════════════════════════════════════════
// ── MAIN COMPONENT ──
// ══════════════════════════════════════════════

export function WorkoutBuilder({ workoutId, mode, onSave, onClose }: WorkoutBuilderProps) {
  const router = useRouter()
  const queryClient = useQueryClient()
  const { toast } = useToast()
  const isEmbedded = !!onSave && !!onClose
  const isBatchMode = mode === "template" || mode === "planned" || mode === "log"
  // % of 1RM is the default for every mode except a live workout — coaches
  // and lifters almost always think in intensity, not absolute load. Live
  // mode is the one place you're entering the actual weight on the bar in
  // real time, so absolute weight stays the default there.
  const defaultToPercent = mode !== "live"

  // ── Shared state ──
  const [showExercisePicker, setShowExercisePicker] = useState(false)
  const [isWarmupPicker, setIsWarmupPicker] = useState(false)
  const [searchQuery, setSearchQuery] = useState("")
  const [showCreateExercise, setShowCreateExercise] = useState(false)
  const [showTemplatePicker, setShowTemplatePicker] = useState(false)

  // ── Live mode state ──
  const [showComplete, setShowComplete] = useState(false)
  const [showCancel, setShowCancel] = useState(false)
  const [reorderMode, setReorderMode] = useState(false)
  const closeExercisePicker = () => {
    setShowExercisePicker(false)
    setSearchQuery("")
  }

  // ── Completed mode state ──
  const [isEditMode, setIsEditMode] = useState(false)
  const [editName, setEditName] = useState("")
  const [showDelete, setShowDelete] = useState(false)

  // ── Mobile detection ──
  const isMobile = useIsMobile()

  // ── Log mode state ──
  const [logDate, setLogDate] = useState(() => {
    const now = new Date()
    return now.toISOString().slice(0, 10)
  })

  // ── Selection mode (creating/editing a superset) ──
  type SelectionMode =
    | { kind: "create"; seedUid: string; selectedUids: string[] }
    | { kind: "edit"; groupId: number; selectedUids: string[] }
    | null
  const [selectionMode, setSelectionMode] = useState<SelectionMode>(null)
  const exerciseListRef = useRef<HTMLDivElement | null>(null)

  function enterCreateMode(seedUid: string) {
    setSelectionMode({ kind: "create", seedUid, selectedUids: [seedUid] })
  }

  function enterEditMode(groupId: number) {
    const members = methods
      .getValues("exercises")
      .filter((e) => e.supersetGroup === groupId)
      .map((e) => e.uid)
    setSelectionMode({ kind: "edit", groupId, selectedUids: members })
  }

  function toggleSelection(uid: string) {
    setSelectionMode((m) => {
      if (!m) return m
      if (m.kind === "create" && uid === m.seedUid) return m // can't deselect seed
      const has = m.selectedUids.includes(uid)
      const next = has
        ? m.selectedUids.filter((u) => u !== uid)
        : [...m.selectedUids, uid]
      return { ...m, selectedUids: next }
    })
  }

  function exitSelectionMode() {
    setSelectionMode(null)
  }

  function commitSelectionMode() {
    if (!selectionMode) return
    const exs = methods.getValues("exercises")
    let next
    if (selectionMode.kind === "create") {
      const memberUids = selectionMode.selectedUids.filter((u) => u !== selectionMode.seedUid)
      next = commitGroup(exs, selectionMode.seedUid, memberUids)
      toast(`Grouped ${selectionMode.selectedUids.length} exercises into superset`, "success")
    } else {
      next = editGroup(exs, selectionMode.groupId, selectionMode.selectedUids)
      if (selectionMode.selectedUids.length < 2) {
        toast("Superset dissolved", "success")
      } else {
        toast("Superset updated", "success")
      }
    }
    // Use the field-array `replace` (not `setValue`) so supersetGroup — an
    // unregistered field — actually lands in the field array's internal state
    // and is included when the form is submitted. `setValue` only updates the
    // watched values (UI shows the group) but the submit payload reverts to the
    // hydrated value, silently dropping the grouping.
    replace(next)
    setSelectionMode(null)
  }

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 8 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 250, tolerance: 5 } }),
  )

  // ── Data hooks (live/completed modes) ──
  const { data: userSettings } = useUser()

  const workout = useWorkout(workoutId ?? "", {
    onComplete: () => router.navigate({ to: "/workout/$id", params: { id: workoutId ?? "" } }),
    onCancel: () => onClose ? onClose() : router.navigate({ to: "/dashboard" }),
    onDelete: () =>
      onClose
        ? onClose()
        : mode === "template"
          ? router.navigate({ to: "/templates" })
          : router.navigate({ to: "/dashboard" }),
    onError: (action) => toast(`Failed to ${action}`, "error"),
  })

  const { data: availableExercises } = useExercises({
    search: searchQuery,
    enabled: showExercisePicker,
  })

  // ── Timer (live mode) ──
  const isActive = mode === "live" && workout.data?.status === "in_progress"
  const startTimeMs = workout.data?.startedAt
    ? new Date(workout.data.startedAt).getTime()
    : Date.now()
  const { seconds: timerSeconds } = useTimer(isActive, startTimeMs)
  const { restSeconds, isResting, startRest, skipRest, adjustRest } = useRestTimer(
    userSettings?.defaultRestSec ?? 90,
  )

  // ── Batch mode form ──
  const methods = useForm<WorkoutBuilderFormData>({
    resolver: zodResolver(workoutBuilderFormSchema),
    defaultValues: { name: "", description: "", exercises: [] },
  })

  const {
    register,
    handleSubmit,
    control,
    reset,
    watch,
    formState: { errors },
  } = methods
  const { fields, append, remove, move, insert, replace } = useFieldArray({
    control,
    name: "exercises",
  })

  // Load existing workout/blueprint into form (batch mode)
  const formInitialized = useRef(false)
  const { data: existingData } = useQuery({
    queryKey:
      mode === "template"
        ? queryKeys.blueprints.detail(workoutId ?? "")
        : queryKeys.workouts.detail(workoutId ?? ""),
    queryFn: async () => {
      if (!workoutId) return null
      if (mode === "template") {
        return api.blueprints.getById(workoutId)
      }
      return api.workouts.getById(workoutId)
    },
    enabled: !!workoutId && isBatchMode,
  })

  useEffect(() => {
    if (existingData && isBatchMode && !formInitialized.current) {
      formInitialized.current = true
      reset({
        name: existingData.name,
        description: existingData.description || "",
        exercises: existingData.exercises.map((e) => {
          const exerciseInfo = e.exercise
          return {
            uid: e.id,
            exerciseId: exerciseInfo?.id ?? (e as BlueprintExercise).exerciseId ?? "",
            exerciseName: exerciseInfo?.name ?? "",
            equipment: exerciseInfo?.equipment ?? "",
            isBodyweight: exerciseInfo?.isBodyweight ?? false,
            order: e.order,
            restSeconds: e.restSeconds ?? 90,
            supersetGroup: e.supersetGroup,
            notes: e.notes ?? "",
            sets:
              e.sets.length > 0
                ? e.sets.map((s) => ({
                    uid: (s as { id?: string }).id ?? uuid(),
                    setNumber: s.setNumber,
                    setType: s.setType as
                      | "warmup"
                      | "working"
                      | "drop"
                      | "amrap"
                      | "failure",
                    weight: s.weight,
                    reps: s.reps,
                    rpe: s.rpe,
                    prescribedPct1rm: (s as { prescribedPct1rm?: number | null }).prescribedPct1rm ?? null,
                    skipped: (s as { skipped?: boolean }).skipped ?? false,
                  }))
                : makeDefaultSets(3, defaultToPercent),
          }
        }),
      })
    }
  }, [existingData, isBatchMode, reset])

  // Completed mode: sync edit name
  useEffect(() => {
    if (workout.data) setEditName(workout.data.name)
  }, [workout.data])

  // ── Batch save mutation ──
  const saveMutation = useMutation({
    mutationFn: async (data: WorkoutBuilderFormData) => {
      const exercises = data.exercises.map((e, i) => ({
        exerciseId: e.exerciseId,
        order: i,
        restSeconds: e.restSeconds,
        supersetGroup: e.supersetGroup,
        notes: e.notes,
        sets: e.sets.map((s, si) => ({
          setNumber: si + 1,
          setType: s.setType,
          weight: s.weight,
          reps: s.reps,
          rpe: s.rpe,
          prescribedPct1rm: s.prescribedPct1rm,
          skipped: s.skipped,
        })),
      }))

      if (mode === "template") {
        const payload = {
          name: data.name,
          description: data.description,
          exercises,
        }
        if (workoutId) {
          return api.blueprints.update(workoutId, payload)
        }
        return api.blueprints.create(payload)
      }

      if (mode === "log" && workoutId) {
        return api.workouts.update(workoutId, {
          name: data.name,
          description: data.description,
          status: "completed",
          exercises,
        })
      }

      const payload = {
        name: data.name,
        description: data.description,
        status: "planned",
        exercises,
      }

      if (workoutId) {
        return api.workouts.update(workoutId, payload)
      }
      return api.workouts.create(payload)
    },
    onSuccess: (result) => {
      if (mode === "template") {
        queryClient.setQueryData(queryKeys.blueprints.detail(result.id), result);
        queryClient.invalidateQueries({ queryKey: queryKeys.blueprints.all });
      } else {
        queryClient.setQueryData(queryKeys.workouts.detail(result.id), result);
        queryClient.invalidateQueries({ queryKey: queryKeys.workouts.all });
      }
      if (onSave) {
        onSave({ id: result.id, name: result.name })
      } else if (mode === "log") {
        toast("Workout logged successfully", "success")
        router.navigate({ to: "/workout/$id", params: { id: result.id } })
      } else if (mode === "template") {
        toast("Template saved", "success")
        router.navigate({ to: "/templates" })
      } else {
        toast("Workout saved", "success")
        router.navigate({ to: "/workout/$id", params: { id: result.id } })
      }
    },
    onError: () => {
      toast("Failed to save", "error")
    },
  })

  // ── Batch mode handlers ──
  function addExercise(exercise: Exercise) {
    const newUid = uuid()
    append({
      uid: newUid,
      exerciseId: exercise.id,
      exerciseName: exercise.name,
      equipment: exercise.equipment,
      isBodyweight: exercise.isBodyweight ?? false,
      order: fields.length,
      restSeconds: 90,
      supersetGroup: null,
      notes: "",
      sets: makeDefaultSets(3, defaultToPercent),
    })
    // If in selection mode, auto-add the new card to the selection.
    if (selectionMode) {
      setSelectionMode((m) => (m ? { ...m, selectedUids: [...m.selectedUids, newUid] } : m))
      // Don't close the picker — let the user add more if they want.
    } else {
      setShowExercisePicker(false)
      setSearchQuery("")
    }
  }

  function handleBatchDragEnd(event: DragEndEvent) {
    const { active, over } = event
    if (!over || active.id === over.id) return
    const oldIndex = fields.findIndex((f) => f.uid === active.id)
    const newIndex = fields.findIndex((f) => f.uid === over.id)
    if (oldIndex < 0 || newIndex < 0) return

    // 1. Reorder the array.
    move(oldIndex, newIndex)

    // 2. Apply group-adjacency rules on the new order.
    const exs = methods.getValues("exercises")
    const draggedUid = String(active.id)
    let next = splitOnDragOut(exs, draggedUid)
    next = joinGroupByPosition(next, draggedUid)

    // 3. Only write back if a group field actually changed (avoid spurious dirty flag).
    //    Use `replace` (not `setValue`) so the supersetGroup change persists into
    //    the field array's internal state and survives form submission.
    const changed = next.some((e, i) => e.supersetGroup !== exs[i]?.supersetGroup)
    if (changed) {
      replace(next)
    }
  }

  function duplicateExercise(index: number) {
    const current = watch(`exercises.${index}`)
    insert(index + 1, {
      ...current,
      uid: uuid(),
      sets: current.sets.map((s) => ({ ...s, uid: uuid() })),
    })
  }

  function loadFromTemplate(template: Blueprint) {
    const current = methods.getValues()
    reset({
      name: current.name,
      description: current.description,
      exercises: template.exercises.map((e: BlueprintExercise) => ({
        uid: uuid(),
        exerciseId: e.exercise?.id ?? e.exerciseId,
        exerciseName: e.exercise?.name ?? "",
        equipment: e.exercise?.equipment ?? "",
        isBodyweight: e.exercise?.isBodyweight ?? false,
        order: e.order,
        restSeconds: e.restSeconds ?? 90,
        supersetGroup: e.supersetGroup,
        notes: e.notes ?? "",
        sets: e.sets.length > 0
          ? e.sets.map((s) => ({
              uid: uuid(),
              setNumber: s.setNumber,
              setType: s.setType as
                | "warmup"
                | "working"
                | "drop"
                | "amrap"
                | "failure",
              weight: s.weight,
              reps: s.reps,
              rpe: s.rpe,
              prescribedPct1rm: (s as { prescribedPct1rm?: number | null }).prescribedPct1rm ?? null,
              skipped: (s as { skipped?: boolean }).skipped ?? false,
            }))
          : makeDefaultSets(3, defaultToPercent),
      })),
    }, { keepDirty: true })
    setShowTemplatePicker(false)
    toast(`Loaded "${template.name}"`, "success")
  }

  function toggleSuperset(index: number) {
    const current = watch(`exercises.${index}`)
    if (current.supersetGroup !== null) {
      enterEditMode(current.supersetGroup)
    } else {
      enterCreateMode(current.uid)
    }
  }

  const watchedExercises = watch("exercises")

  // ── Live mode handlers ──
  function handleStartRest(exerciseRestSeconds?: number | null) {
    startRest(exerciseRestSeconds ?? userSettings?.defaultRestSec ?? 90)
  }

  function handleLiveDragEnd(event: DragEndEvent) {
    if (!workout.data) return
    const { active, over } = event
    if (!over || active.id === over.id) return

    const allExercises = [...workout.data.exercises].sort(
      (a, b) => a.order - b.order,
    )
    const activeEx = allExercises.find((e) => e.id === active.id)
    if (!activeEx) return

    const sectionExercises = allExercises.filter(
      (e) => e.isWarmup === activeEx.isWarmup,
    )
    const otherExercises = allExercises.filter(
      (e) => e.isWarmup !== activeEx.isWarmup,
    )
    const oldIndex = sectionExercises.findIndex((e) => e.id === active.id)
    const newIndex = sectionExercises.findIndex((e) => e.id === over.id)
    if (oldIndex === -1 || newIndex === -1) return

    const reordered = [...sectionExercises]
    const [moved] = reordered.splice(oldIndex, 1)
    reordered.splice(newIndex, 0, moved)

    const combined = activeEx.isWarmup
      ? [...reordered, ...otherExercises]
      : [...otherExercises, ...reordered]
    workout.reorderExercises.mutate(combined.map((e) => e.id))
  }

  function handleExerciseSelect(ex: {
    id: string
    name: string
    equipment: string
    isBodyweight: boolean
  }) {
    if (isBatchMode) {
      addExercise(ex as Exercise)
    } else {
      workout.addExercise.mutate(
        {
          exerciseId: ex.id,
          isWarmup: isWarmupPicker,
          exerciseInfo: {
            id: ex.id,
            name: ex.name,
            equipment: ex.equipment,
            isBodyweight: ex.isBodyweight,
          },
        },
        {
          onSuccess: () => closeExercisePicker(),
        },
      )
    }
  }

  // ── Redirects for wrong status (must be in useEffect to avoid updating during render) ──
  // Template mode operates on blueprints (no status field) — never redirect based on workout status.
  const statusRedirectTo: "/workout/$id/edit" | "/workout/$id/live" | null =
    mode === "template"
      ? null
      : !isBatchMode && workout.data?.status === "planned" && mode === "live"
        ? "/workout/$id/edit"
        : !isBatchMode && workout.data?.status === "in_progress" && mode === "completed"
          ? "/workout/$id/live"
          : !isBatchMode && workout.data?.status === "planned" && mode === "completed"
            ? "/workout/$id/edit"
            : null

  useEffect(() => {
    if (statusRedirectTo && workoutId) {
      router.navigate({ to: statusRedirectTo, params: { id: workoutId }, replace: true })
    }
  }, [statusRedirectTo, workoutId, router])

  // ── Loading / redirect guards ──
  if (workoutId && !isBatchMode && workout.isLoading) {
    return (
      <div className="flex h-[50vh] items-center justify-center">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
      </div>
    )
  }

  if (statusRedirectTo) return null

  if (workoutId && !isBatchMode && workout.error) {
    return (
      <div className="flex h-[50vh] flex-col items-center justify-center gap-2 text-destructive">
        <p className="font-semibold">Failed to load workout</p>
        <p className="text-sm text-muted-foreground">{workout.error.message}</p>
      </div>
    )
  }

  if (workoutId && !isBatchMode && !workout.data) return null

  // ══════════════════════════════════════════════
  // ── BATCH MODE RENDER (template / planned) ──
  // ══════════════════════════════════════════════
  if (isBatchMode) {
    const title =
      mode === "log"
        ? "Log Workout"
        : mode === "template"
          ? workoutId
            ? "Edit Template"
            : "New Template"
          : workoutId
            ? "Edit Planned Workout"
            : "Plan Workout"

    const primaryLabel =
      mode === "log" ? "Log Workout" : mode === "template" ? "Save Template" : "Save Workout"
    const primaryShortLabel = mode === "log" ? "Log" : "Save"
    const primaryPendingLabel = mode === "log" ? "Logging..." : "Saving..."
    const primaryIcon =
      mode === "log" ? <Check className="h-4 w-4" /> : <Save className="h-4 w-4" />
    const showDiscard = (mode === "planned" || mode === "log") && !!workoutId
    const handleDiscard = () => {
      if (confirm("Discard this draft? This cannot be undone.")) {
        workout.remove.mutate()
      }
    }

    return (
      <FormProvider {...methods}>
        <div className={cn(
          isEmbedded ? "p-4 space-y-4" : "mx-auto max-w-3xl p-4 md:p-6",
          selectionMode && "pb-28",
        )}>
          {selectionMode && (
            <SelectionModeBanner
              count={selectionMode.selectedUids.length}
              mode={selectionMode.kind}
              onCancel={exitSelectionMode}
            />
          )}
          {!isEmbedded ? (
            <WorkoutHeader
              title={title}
              onBack={() => onClose ? onClose() : router.history.back()}
              rightAction={
                <BuilderHeaderActions
                  formId="workout-builder-form"
                  primaryLabel={primaryLabel}
                  primaryShortLabel={primaryShortLabel}
                  primaryPendingLabel={primaryPendingLabel}
                  primaryIcon={primaryIcon}
                  isPending={saveMutation.isPending}
                  onDiscard={showDiscard ? handleDiscard : undefined}
                />
              }
            />
          ) : null}

          {isEmbedded && mode === "template" ? (
            <button
              type="button"
              onClick={() => setShowTemplatePicker(true)}
              className="flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-dashed border-primary/40 px-3 text-sm font-medium text-primary transition-colors hover:bg-primary/5"
            >
              <FileText className="h-4 w-4" />
              Template +
            </button>
          ) : null}

          <form
            id="workout-builder-form"
            onSubmit={handleSubmit((data) => saveMutation.mutate(data))}
            className="space-y-4"
          >
            <div>
              <label className="mb-1.5 block text-sm font-medium">
                {mode === "template" && !isEmbedded ? "Template Name" : "Workout Name"}
              </label>
              <input
                type="text"
                {...register("name")}
                className="h-12 w-full rounded-xl border border-border bg-secondary px-4 outline-none focus:border-primary"
                placeholder={
                  mode === "template" && !isEmbedded
                    ? "e.g. Push Day, Upper Body A"
                    : "e.g. Monday Workout"
                }
              />
              {errors.name && (
                <p className="text-xs text-destructive mt-1">
                  {errors.name.message}
                </p>
              )}
            </div>

            {mode === "template" && !isEmbedded && (
              <div>
                <label className="mb-1.5 block text-sm font-medium">
                  Description (optional)
                </label>
                <input
                  type="text"
                  {...register("description")}
                  className="h-12 w-full rounded-xl border border-border bg-secondary px-4 outline-none focus:border-primary"
                  placeholder="Brief description"
                />
              </div>
            )}

            {mode === "log" && (
              <div>
                <label className="mb-1.5 block text-sm font-medium">
                  Date Performed
                </label>
                <input
                  type="date"
                  value={logDate}
                  onChange={(e) => setLogDate(e.target.value)}
                  className="h-12 w-full rounded-xl border border-border bg-secondary px-4 outline-none focus:border-primary"
                />
              </div>
            )}

            <div>
              <label className="mb-2 block text-sm font-medium">
                Exercises
              </label>
              <DndContext
                sensors={sensors}
                collisionDetection={closestCenter}
                onDragEnd={handleBatchDragEnd}
              >
                <SortableContext
                  items={fields.map((f) => f.uid)}
                  strategy={verticalListSortingStrategy}
                >
                  <div ref={exerciseListRef} className="relative isolate space-y-3">
                    {(() => {
                      // Compute contiguous groups from current order.
                      const groups: Record<number, string[]> = {}
                      for (const ex of watchedExercises ?? []) {
                        if (ex.supersetGroup != null) {
                          ;(groups[ex.supersetGroup] ||= []).push(ex.uid)
                        }
                      }
                      return Object.entries(groups).map(([id, uids]) => (
                        <SupersetGroupFrame
                          key={id}
                          memberUids={uids}
                          containerRef={exerciseListRef}
                        />
                      ))
                    })()}
                    {fields.map((field, index) => {
                      const watched = watchedExercises[index] ?? field
                      const cardSelectionMode = selectionMode
                        ? {
                            kind: selectionMode.kind,
                            activeGroupId:
                              selectionMode.kind === "edit" ? selectionMode.groupId : null,
                            isSelected: selectionMode.selectedUids.includes(watched.uid),
                            isSeed:
                              selectionMode.kind === "create" &&
                              selectionMode.seedUid === watched.uid,
                            isDisabledOtherGroup:
                              watched.supersetGroup != null &&
                              (selectionMode.kind === "create" ||
                                (selectionMode.kind === "edit" &&
                                  watched.supersetGroup !== selectionMode.groupId)),
                          }
                        : null
                      return (
                        <BatchExerciseCard
                          key={field.id}
                          index={index}
                          item={watched}
                          onRemove={() => remove(index)}
                          onDuplicate={() => duplicateExercise(index)}
                          onToggleSuperset={() => toggleSuperset(index)}
                          defaultToPercent={defaultToPercent}
                          selectionMode={cardSelectionMode}
                          onToggleSelection={
                            cardSelectionMode && !cardSelectionMode.isDisabledOtherGroup
                              ? () => {
                                  if (cardSelectionMode.isDisabledOtherGroup) {
                                    toast("Already in another superset — ungroup first", "error")
                                    return
                                  }
                                  toggleSelection(watched.uid)
                                }
                              : undefined
                          }
                        />
                      )
                    })}
                  </div>
                </SortableContext>
              </DndContext>

              {errors.exercises?.root && (
                <p className="text-xs text-destructive mt-1">
                  {errors.exercises.root.message}
                </p>
              )}
              {errors.exercises?.message && (
                <p className="text-xs text-destructive mt-1">
                  {errors.exercises.message}
                </p>
              )}

              <button
                type="button"
                onClick={() => setShowExercisePicker(true)}
                className="mt-3 flex h-12 w-full items-center justify-center gap-2 rounded-xl border-2 border-dashed border-border font-medium text-muted-foreground transition-colors hover:border-primary hover:text-primary"
              >
                <Plus className="h-5 w-5" />
                Add Exercise
              </button>
            </div>

            {/* Embedded builders have no header — keep inline actions there.
                Standalone builders use the header action cluster (top-right). */}
            {isEmbedded && (<>
            <button
              type="submit"
              disabled={saveMutation.isPending}
              className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-primary font-semibold text-primary-foreground transition-colors hover:bg-primary/90 disabled:opacity-50"
            >
              {mode === "log" ? (
                <>
                  <Check className="h-5 w-5" />
                  {saveMutation.isPending ? "Logging..." : "Log Workout"}
                </>
              ) : mode === "template" && !isEmbedded ? (
                <>
                  <Save className="h-5 w-5" />
                  {saveMutation.isPending ? "Saving..." : "Save Template"}
                </>
              ) : (
                <>
                  <Save className="h-5 w-5" />
                  {saveMutation.isPending ? "Saving..." : "Save Workout"}
                </>
              )}
            </button>

            {(mode === "planned" || mode === "log") && workoutId && (
              <button
                type="button"
                onClick={() => {
                  if (confirm("Discard this draft? This cannot be undone.")) {
                    workout.remove.mutate()
                  }
                }}
                className="flex h-12 w-full items-center justify-center gap-2 rounded-xl font-medium text-destructive transition-colors hover:bg-destructive/10"
              >
                <Trash2 className="h-5 w-5" />
                Discard Draft
              </button>
            )}
            </>)}
            {selectionMode && (
              <SelectionModeActionBar
                count={selectionMode.selectedUids.length}
                mode={selectionMode.kind}
                isMobile={isMobile}
                onCancel={exitSelectionMode}
                onCommit={commitSelectionMode}
              />
            )}
          </form>

          <ExercisePickerModal
            open={showExercisePicker}
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            exercises={availableExercises}
            onSelect={handleExerciseSelect}
            onClose={closeExercisePicker}
            onCreateNew={() => setShowCreateExercise(true)}
          />
          <CreateExerciseModal
            open={showCreateExercise}
            onClose={() => setShowCreateExercise(false)}
            initialName={searchQuery}
            onCreated={(exercise) => {
              addExercise({
                id: exercise.id,
                name: exercise.name,
                category: exercise.category,
                primaryMuscles: exercise.primaryMuscles,
                equipment: exercise.equipment,
                isBodyweight: exercise.isBodyweight,
                secondaryMuscles: "",
                instructions: "",
                isCustom: true,
              })
              setShowCreateExercise(false)
            }}
          />
          {isEmbedded && mode === "template" ? (
            <TemplatePickerModal
              open={showTemplatePicker}
              onClose={() => setShowTemplatePicker(false)}
              onSelect={loadFromTemplate}
            />
          ) : null}
        </div>
      </FormProvider>
    )
  }

  // ══════════════════════════════════════════════
  // ── LIVE MODE RENDER ──
  // ══════════════════════════════════════════════
  if (mode === "live") {
    const data = workout.data!

    // ── Mobile wizard mode ──
    if (isMobile) {
      return (
        <>
          <MobileLiveWorkout
            data={data}
            workoutId={workoutId!}
            timerSeconds={timerSeconds}
            isResting={isResting}
            restSeconds={restSeconds}
            reorderMode={reorderMode}
            onToggleReorder={() => setReorderMode(!reorderMode)}
            onStartRest={handleStartRest}
            onSkipRest={skipRest}
            onAdjustRest={adjustRest}
            onShowComplete={() => setShowComplete(true)}
            onShowCancel={() => setShowCancel(true)}
            onAddExercise={(isWarmup) => {
              setIsWarmupPicker(isWarmup)
              setShowExercisePicker(true)
            }}
            workout={workout}
          />
          <ExercisePickerModal
            open={showExercisePicker}
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            exercises={availableExercises}
            onSelect={handleExerciseSelect}
            onClose={closeExercisePicker}
            onCreateNew={() => setShowCreateExercise(true)}
          />
          <FinishWorkoutModal
            open={showComplete}
            timerSeconds={timerSeconds}
            completedSets={data.exercises.reduce(
              (t, e) => t + e.sets.filter((s) => s.completed).length,
              0,
            )}
            isPending={workout.complete.isPending}
            onCancel={() => setShowComplete(false)}
            onConfirm={() => workout.complete.mutate()}
          />
          <CancelWorkoutModal
            open={showCancel}
            isPending={workout.cancel.isPending}
            onClose={() => setShowCancel(false)}
            onConfirm={() => workout.cancel.mutate()}
          />
          <CreateExerciseModal
            open={showCreateExercise}
            onClose={() => setShowCreateExercise(false)}
            initialName={searchQuery}
            onCreated={(exercise) => {
              workout.addExercise.mutate({
                exerciseId: exercise.id,
                isWarmup: isWarmupPicker,
                exerciseInfo: {
                  id: exercise.id,
                  name: exercise.name,
                  equipment: exercise.equipment ?? "barbell",
                  isBodyweight: exercise.isBodyweight,
                },
              })
              setShowCreateExercise(false)
            }}
          />
        </>
      )
    }

    // ── Desktop live mode ──
    const sortedExercises = [...data.exercises].sort(
      (a, b) => a.order - b.order,
    )
    const warmupExercises = sortedExercises.filter((e) => e.isWarmup)
    const workingExercises = sortedExercises.filter((e) => !e.isWarmup)
    const completedSets = data.exercises.reduce(
      (t, e) => t + e.sets.filter((s) => s.completed).length,
      0,
    )

    return (
      <div className="mx-auto max-w-3xl p-4 pb-32 md:p-6">
        <div className="mb-4 rounded-xl bg-card border border-border p-4">
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-lg font-bold">{data.name}</h1>
              <div className="mt-1 flex items-center gap-2 text-sm text-muted-foreground">
                <Timer className="h-4 w-4" />
                <span className="font-mono text-lg font-bold text-foreground">
                  {formatDuration(timerSeconds)}
                </span>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={() => setReorderMode(!reorderMode)}
                className={cn(
                  "flex h-11 w-11 items-center justify-center rounded-xl border transition-colors",
                  reorderMode
                    ? "border-primary bg-primary/10 text-primary"
                    : "border-border text-muted-foreground hover:text-foreground",
                )}
                title={reorderMode ? "Done reordering" : "Reorder exercises"}
              >
                <ArrowUpDown className="h-5 w-5" />
              </button>
              <button
                onClick={() => setShowCancel(true)}
                className="flex h-11 w-11 items-center justify-center rounded-xl border border-border text-muted-foreground transition-colors hover:border-destructive hover:text-destructive"
                title="Cancel workout"
              >
                <X className="h-5 w-5" />
              </button>
              <button
                onClick={() => setShowComplete(true)}
                className="flex h-11 items-center gap-2 rounded-xl bg-success px-4 font-semibold text-white transition-colors hover:bg-success/90"
              >
                <Check className="h-5 w-5" />
                Finish
              </button>
            </div>
          </div>
        </div>

        {isResting && (
          <RestTimerBanner restSeconds={restSeconds} onSkip={skipRest} onAdjust={adjustRest} />
        )}

        {(() => {
          const renderWarmup = () => warmupExercises.length > 0 && (
            <div className="mb-4">
              <div className="mb-2 flex items-center gap-2">
                <Flame className="h-4 w-4 text-amber-500" />
                <h2 className="text-sm font-semibold uppercase tracking-wide text-amber-500">
                  Warm Up
                </h2>
              </div>
              <div className="space-y-4">
                {warmupExercises.map((exercise) => (
                  <LiveExerciseCard
                    key={exercise.id}
                    exercise={exercise}
                    workoutId={workoutId!}
                    isWarmupCard
                    reorderMode={reorderMode}
                    onRemove={() => {
                      if (confirm(`Remove ${exercise.exercise.name}?`))
                        workout.removeExercise.mutate(exercise.id)
                    }}
                    onStartRest={handleStartRest}
                  />
                ))}
              </div>
            </div>
          )

          const renderWorking = () => (
            <div className="space-y-4">
              {workingExercises.map((exercise) => (
                <LiveExerciseCard
                  key={exercise.id}
                  exercise={exercise}
                  workoutId={workoutId!}
                  reorderMode={reorderMode}
                  onRemove={() => {
                    if (confirm(`Remove ${exercise.exercise.name}?`))
                      workout.removeExercise.mutate(exercise.id)
                  }}
                  onStartRest={handleStartRest}
                />
              ))}
            </div>
          )

          return reorderMode ? (
            <DndContext
              sensors={sensors}
              collisionDetection={closestCenter}
              onDragEnd={handleLiveDragEnd}
            >
              <SortableContext
                items={warmupExercises.map((e) => e.id)}
                strategy={verticalListSortingStrategy}
              >
                {renderWarmup()}
              </SortableContext>

              <button
                onClick={() => {
                  setIsWarmupPicker(true)
                  setShowExercisePicker(true)
                }}
                className="mb-6 flex h-10 w-full items-center justify-center gap-2 rounded-xl border border-dashed border-amber-500/40 text-sm font-medium text-amber-500/70 transition-colors hover:border-amber-500 hover:text-amber-500"
              >
                <Plus className="h-4 w-4" />
                Add Warm Up
              </button>

              {workingExercises.length > 0 && warmupExercises.length > 0 && (
                <div className="mb-2 flex items-center gap-2">
                  <h2 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
                    Working Sets
                  </h2>
                </div>
              )}

              <SortableContext
                items={workingExercises.map((e) => e.id)}
                strategy={verticalListSortingStrategy}
              >
                {renderWorking()}
              </SortableContext>
            </DndContext>
          ) : (
            <>
              {renderWarmup()}

              <button
                onClick={() => {
                  setIsWarmupPicker(true)
                  setShowExercisePicker(true)
                }}
                className="mb-6 flex h-10 w-full items-center justify-center gap-2 rounded-xl border border-dashed border-amber-500/40 text-sm font-medium text-amber-500/70 transition-colors hover:border-amber-500 hover:text-amber-500"
              >
                <Plus className="h-4 w-4" />
                Add Warm Up
              </button>

              {workingExercises.length > 0 && warmupExercises.length > 0 && (
                <div className="mb-2 flex items-center gap-2">
                  <h2 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
                    Working Sets
                  </h2>
                </div>
              )}

              {renderWorking()}
            </>
          )
        })()}

        <button
          onClick={() => {
            setIsWarmupPicker(false)
            setShowExercisePicker(true)
          }}
          className="mt-4 flex h-14 w-full items-center justify-center gap-2 rounded-xl border-2 border-dashed border-border text-lg font-medium text-muted-foreground transition-colors hover:border-primary hover:text-primary"
        >
          <Plus className="h-6 w-6" />
          Add Exercise
        </button>

        <ExercisePickerModal
          open={showExercisePicker}
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          exercises={availableExercises}
          onSelect={handleExerciseSelect}
          onClose={closeExercisePicker}
          onCreateNew={() => setShowCreateExercise(true)}
        />
        <FinishWorkoutModal
          open={showComplete}
          timerSeconds={timerSeconds}
          completedSets={completedSets}
          isPending={workout.complete.isPending}
          onCancel={() => setShowComplete(false)}
          onConfirm={() => workout.complete.mutate()}
        />
        <CancelWorkoutModal
          open={showCancel}
          isPending={workout.cancel.isPending}
          onClose={() => setShowCancel(false)}
          onConfirm={() => workout.cancel.mutate()}
        />
        <CreateExerciseModal
          open={showCreateExercise}
          onClose={() => setShowCreateExercise(false)}
          initialName={searchQuery}
          onCreated={(exercise) => {
            workout.addExercise.mutate({
              exerciseId: exercise.id,
              isWarmup: isWarmupPicker,
              exerciseInfo: {
                id: exercise.id,
                name: exercise.name,
                equipment: exercise.equipment ?? "barbell",
                isBodyweight: exercise.isBodyweight,
              },
            })
            setShowCreateExercise(false)
          }}
        />
      </div>
    )
  }

  // ══════════════════════════════════════════════
  // ── COMPLETED MODE RENDER ──
  // ══════════════════════════════════════════════
  const data = workout.data!

  const totalVolume = data.exercises.reduce(
    (total, ex) => total + calculateVolume(ex.sets),
    0,
  )
  const totalSets = data.exercises.reduce(
    (t, e) => t + e.sets.filter((s) => s.completed).length,
    0,
  )

  return (
    <div className="mx-auto max-w-3xl p-4 md:p-6">
      <WorkoutHeader
        title={isEditMode ? "" : data.name}
        subtitle={
          <>
            {isEditMode && (
              <input
                type="text"
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                onBlur={async () => {
                  if (editName.trim() && editName !== data.name) {
                    const updated = await api.workouts.update(workoutId!, { name: editName.trim() })
                    queryClient.setQueryData(queryKeys.workouts.detail(workoutId!), updated)
                  }
                }}
                className="w-full rounded-lg border border-border bg-secondary px-3 py-1.5 text-xl font-bold outline-none focus:border-primary"
              />
            )}
            {!isEditMode && data.startedAt && (
              <p className="text-sm text-muted-foreground">
                {new Date(data.startedAt).toLocaleDateString("en-US", {
                  weekday: "long",
                  month: "long",
                  day: "numeric",
                  year: "numeric",
                })}
              </p>
            )}
          </>
        }
        onBack={() => router.navigate({ to: "/dashboard" })}
        rightAction={
          <div className="flex items-center gap-1">
            <button
              onClick={async () => {
                const { getSyncServerUrl } = await import("@/lib/sync/config")
                const syncUrl = getSyncServerUrl()
                const sessionId = localStorage.getItem("sync-session-id") || ""
                if (!sessionId) {
                  toast("Log in to your sync account to share", "error")
                  return
                }
                try {
                  const res = await fetch(`${syncUrl}/share/create`, {
                    method: "POST",
                    headers: {
                      "Content-Type": "application/json",
                      Authorization: `Bearer ${sessionId}`,
                    },
                    body: JSON.stringify({ workoutData: data }),
                  })
                  if (!res.ok) throw new Error("Failed to share")
                  const { token } = await res.json()
                  const shareUrl = `${window.location.origin}/shared/${token}`
                  await navigator.clipboard.writeText(shareUrl)
                  toast("Link copied to clipboard!", "success")
                } catch {
                  toast("Failed to create share link", "error")
                }
              }}
              className="flex h-10 w-10 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-secondary hover:text-primary"
              title="Share workout"
            >
              <Share2 className="h-5 w-5" />
            </button>
            <button
              onClick={() => setShowDelete(true)}
              className="flex h-10 w-10 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive"
              title="Delete workout"
            >
              <Trash2 className="h-5 w-5" />
            </button>
            <button
              onClick={() => setIsEditMode(!isEditMode)}
              className={cn(
                "flex h-10 w-10 items-center justify-center rounded-lg transition-colors",
                isEditMode
                  ? "bg-primary text-white"
                  : "text-muted-foreground hover:bg-secondary",
              )}
              title={isEditMode ? "Done editing" : "Edit workout"}
            >
              {isEditMode ? (
                <Check className="h-5 w-5" />
              ) : (
                <Pencil className="h-5 w-5" />
              )}
            </button>
          </div>
        }
      />

      <div className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-3">
        <StatCard
          icon={<Clock className="h-5 w-5 text-blue-500" />}
          value={
            data.startedAt &&
            (data as { durationSec?: number | null }).durationSec
              ? formatDuration((data as { durationSec: number }).durationSec)
              : "—"
          }
          label="Duration"
        />
        <StatCard
          icon={<Weight className="h-5 w-5 text-green-500" />}
          value={totalVolume > 0 ? `${(totalVolume / 1000).toFixed(1)}k` : "—"}
          label="Volume (lbs)"
        />
        <StatCard
          icon={<Dumbbell className="h-5 w-5 text-purple-500" />}
          value={String(totalSets)}
          label="Sets"
        />
      </div>

      {isEditMode ? (
        <DndContext
          sensors={sensors}
          collisionDetection={closestCenter}
          onDragEnd={(event) => {
            const { active, over } = event
            if (!over || active.id === over.id) return
            const sorted = [...data.exercises].sort((a, b) => a.order - b.order)
            const ids = sorted.map((e) => e.id)
            const oldIndex = ids.indexOf(active.id as string)
            const newIndex = ids.indexOf(over.id as string)
            if (oldIndex === -1 || newIndex === -1) return
            const reordered = [...ids]
            const [moved] = reordered.splice(oldIndex, 1)
            reordered.splice(newIndex, 0, moved)
            workout.reorderExercises.mutate(reordered)
          }}
        >
          <SortableContext
            items={[...data.exercises].sort((a, b) => a.order - b.order).map((e) => e.id)}
            strategy={verticalListSortingStrategy}
          >
            <div className="space-y-4">
              {data.exercises
                .sort((a, b) => a.order - b.order)
                .map((ex) => (
                  <EditableExerciseCard
                    key={ex.id}
                    exercise={ex}
                    workoutId={workoutId!}
                    onRemove={() => {
                      if (confirm(`Remove ${ex.exercise.name}?`))
                        workout.removeExercise.mutate(ex.id)
                    }}
                  />
                ))}
            </div>
          </SortableContext>
        </DndContext>
      ) : (
        <div className="space-y-4">
          {data.exercises
            .sort((a, b) => a.order - b.order)
            .map((ex) => (
              <ReadOnlyExerciseCard key={ex.id} exercise={ex} />
            ))}
        </div>
      )}

      {isEditMode && (
        <button
          onClick={() => setShowExercisePicker(true)}
          className="mt-4 flex h-14 w-full items-center justify-center gap-2 rounded-xl border-2 border-dashed border-border text-lg font-medium text-muted-foreground transition-colors hover:border-primary hover:text-primary"
        >
          <Plus className="h-6 w-6" />
          Add Exercise
        </button>
      )}

      <ExercisePickerModal
        open={showExercisePicker}
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        exercises={availableExercises}
        onSelect={handleExerciseSelect}
        onClose={closeExercisePicker}
        onCreateNew={() => setShowCreateExercise(true)}
      />
      <CreateExerciseModal
        open={showCreateExercise}
        onClose={() => setShowCreateExercise(false)}
        initialName={searchQuery}
        onCreated={(exercise) => {
          workout.addExercise.mutate({
            exerciseId: exercise.id,
            isWarmup: false,
            exerciseInfo: {
              id: exercise.id,
              name: exercise.name,
              equipment: exercise.equipment ?? "barbell",
              isBodyweight: exercise.isBodyweight,
            },
          })
          setShowCreateExercise(false)
        }}
      />
      <DeleteWorkoutModal
        open={showDelete}
        isPending={workout.remove.isPending}
        onClose={() => setShowDelete(false)}
        onConfirm={() => workout.remove.mutate()}
      />
    </div>
  )
}
