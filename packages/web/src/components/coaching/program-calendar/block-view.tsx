import { useState, useMemo } from "react"
import { Plus, Trash2, Pencil, Check, X, Settings2, Layers, GripVertical } from "lucide-react"
import { v4 as uuid } from "uuid"
import type { ProgramBlock, ProgramWorkoutListItem } from "@/lib/api/types"
import { workoutTypeColor } from "@/lib/coaching/workout-type-color"
import { formatSetsForDisplay } from "@/lib/coaching/format-sets"
import { WorkoutTypeBadge } from "../shared/workout-type-badge"
import { cn } from "@/lib/utils"

const WEEKDAY_SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"]

// Renders the program as coach-defined blocks (e.g. "Hypertrophy", "Peak").
// Each block lists its assigned workouts; workouts not in any block fall into
// an "Unassigned" group at the bottom. The Manage panel exposes inline block
// CRUD and a per-workout assignment dropdown.
export function BlockView({
  blocks,
  workouts,
  onSaveBlocks,
  onOpenWorkout,
  isSaving,
  readOnly = false,
  toolbarRight,
}: {
  blocks: ProgramBlock[]
  workouts: ProgramWorkoutListItem[]
  onSaveBlocks: (next: ProgramBlock[]) => void
  onOpenWorkout: (workout: ProgramWorkoutListItem) => void
  isSaving?: boolean
  readOnly?: boolean
  toolbarRight?: React.ReactNode
}) {
  const [manageOpen, setManageOpen] = useState(false)

  // Drop any IDs that reference deleted workouts so stale entries don't ghost
  // the assignment counters. The cleaned shape is also what we hand back to
  // saveBlocks when the coach edits.
  const cleanedBlocks = useMemo(() => {
    const valid = new Set(workouts.map((w) => w.id))
    return blocks.map((b) => ({
      ...b,
      programWorkoutIds: b.programWorkoutIds.filter((id) => valid.has(id)),
    }))
  }, [blocks, workouts])

  const assignedSet = useMemo(() => {
    const s = new Set<string>()
    for (const b of cleanedBlocks) {
      for (const id of b.programWorkoutIds) s.add(id)
    }
    return s
  }, [cleanedBlocks])

  const workoutsById = useMemo(() => {
    const m = new Map<string, ProgramWorkoutListItem>()
    for (const w of workouts) m.set(w.id, w)
    return m
  }, [workouts])

  const unassigned = useMemo(
    () => workouts.filter((w) => !assignedSet.has(w.id)),
    [workouts, assignedSet],
  )

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <h4 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          <Layers className="h-3.5 w-3.5" />
          Blocks
        </h4>
        <div className="flex items-center gap-2">
          {toolbarRight}
          {!readOnly ? (
            <button
              type="button"
              onClick={() => setManageOpen(true)}
              className="inline-flex h-8 items-center gap-1.5 rounded-md border border-zinc-700 bg-zinc-900 px-2 text-xs text-zinc-300 hover:bg-zinc-800"
            >
              <Settings2 className="h-3.5 w-3.5" />
              <span className="hidden md:inline">Manage blocks</span>
            </button>
          ) : null}
        </div>
      </div>

      {cleanedBlocks.length === 0 ? (
        <div className="rounded-xl border border-dashed border-zinc-800 bg-zinc-950/40 p-6 text-center">
          <p className="text-sm text-zinc-300">No blocks yet.</p>
          <p className="mt-1 text-xs text-muted-foreground">
            Group workouts into coach-defined phases (e.g. "Hypertrophy",
            "Peak") to organize the program by intent.
          </p>
          {!readOnly ? (
            <button
              type="button"
              onClick={() => setManageOpen(true)}
              className="mt-3 inline-flex items-center gap-1.5 rounded-md bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground hover:bg-primary/90"
            >
              <Plus className="h-3.5 w-3.5" /> Create first block
            </button>
          ) : null}
        </div>
      ) : (
        <div className="space-y-3">
          {cleanedBlocks.map((block) => (
            <BlockSection
              key={block.id}
              block={block}
              workoutsById={workoutsById}
              onOpenWorkout={onOpenWorkout}
            />
          ))}
        </div>
      )}

      {unassigned.length > 0 ? (
        <div className="space-y-2 pt-2">
          <h5 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            Unassigned
          </h5>
          <div className="grid grid-cols-1 gap-2 md:grid-cols-2 xl:grid-cols-3">
            {unassigned.map((w) => (
              <BlockWorkoutCard key={w.id} workout={w} onOpen={onOpenWorkout} />
            ))}
          </div>
        </div>
      ) : null}

      {manageOpen ? (
        <ManageBlocksModal
          blocks={cleanedBlocks}
          workouts={workouts}
          isSaving={!!isSaving}
          onClose={() => setManageOpen(false)}
          onSave={(next) => onSaveBlocks(next)}
        />
      ) : null}
    </div>
  )
}

// ── Sub-components ──

function BlockSection({
  block,
  workoutsById,
  onOpenWorkout,
}: {
  block: ProgramBlock
  workoutsById: Map<string, ProgramWorkoutListItem>
  onOpenWorkout: (w: ProgramWorkoutListItem) => void
}) {
  const items = block.programWorkoutIds
    .map((id) => workoutsById.get(id))
    .filter((w): w is ProgramWorkoutListItem => !!w)

  return (
    <section className="rounded-xl border border-zinc-800 bg-zinc-900/40 p-4">
      <header className="mb-3 flex items-baseline justify-between gap-2">
        <h5 className="text-sm font-semibold text-zinc-100">{block.name}</h5>
        <span className="text-[11px] text-muted-foreground">
          {items.length} workout{items.length === 1 ? "" : "s"}
        </span>
      </header>
      {items.length === 0 ? (
        <p className="rounded-lg border border-dashed border-zinc-800 px-3 py-4 text-center text-xs italic text-zinc-500">
          No workouts assigned yet — use Manage blocks to add some.
        </p>
      ) : (
        <div className="grid grid-cols-1 gap-2 md:grid-cols-2 xl:grid-cols-3">
          {items.map((w) => (
            <BlockWorkoutCard key={w.id} workout={w} onOpen={onOpenWorkout} />
          ))}
        </div>
      )}
    </section>
  )
}

function BlockWorkoutCard({
  workout,
  onOpen,
}: {
  workout: ProgramWorkoutListItem
  onOpen: (w: ProgramWorkoutListItem) => void
}) {
  const colors = workoutTypeColor(workout.workoutType)
  const exercises = workout.exercises ?? []
  return (
    <button
      onClick={() => onOpen(workout)}
      className="group relative flex w-full flex-col items-stretch overflow-hidden rounded-lg border border-zinc-800 bg-zinc-900 p-3 text-left transition hover:border-zinc-700 hover:bg-zinc-900/80"
    >
      <div className={cn("absolute left-0 top-0 h-full w-1", colors.bar)} aria-hidden />
      <div className="ml-2 flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <p className="text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
            W{workout.weekNumber} · {WEEKDAY_SHORT[workout.dayOfWeek]}
          </p>
          <p className="mt-0.5 truncate text-sm font-semibold text-zinc-100">
            {workout.name}
          </p>
          <div className="mt-1">
            <WorkoutTypeBadge type={workout.workoutType} />
          </div>
        </div>
      </div>
      {exercises.length > 0 ? (
        <ul className="ml-2 mt-2 space-y-0.5">
          {exercises.slice(0, 3).map((ex) => {
            const summary = formatSetsForDisplay(ex.sets ?? [])
            return (
              <li
                key={ex.id}
                className="flex items-baseline justify-between gap-2 text-[11px]"
              >
                <span className="min-w-0 truncate text-zinc-300">
                  {ex.exercise?.name ?? "Unnamed"}
                </span>
                {summary ? (
                  <span className="shrink-0 font-mono text-zinc-500">{summary}</span>
                ) : null}
              </li>
            )
          })}
          {exercises.length > 3 ? (
            <li className="text-[11px] italic text-zinc-500">
              +{exercises.length - 3} more
            </li>
          ) : null}
        </ul>
      ) : null}
    </button>
  )
}

// ── Manage modal ──
//
// The single editing surface for coach block CRUD + per-workout assignment.
// We work on a draft copy of the blocks array and only persist when the coach
// hits Save — avoids spamming PUTs while they reshape the structure.

function ManageBlocksModal({
  blocks,
  workouts,
  isSaving,
  onClose,
  onSave,
}: {
  blocks: ProgramBlock[]
  workouts: ProgramWorkoutListItem[]
  isSaving: boolean
  onClose: () => void
  onSave: (next: ProgramBlock[]) => void
}) {
  const [draft, setDraft] = useState<ProgramBlock[]>(() => blocks.map((b) => ({ ...b, programWorkoutIds: [...b.programWorkoutIds] })))
  const [renamingId, setRenamingId] = useState<string | null>(null)
  const [renameValue, setRenameValue] = useState("")

  const draftAssigned = useMemo(() => {
    const m = new Map<string, string>() // workoutId -> blockId
    for (const b of draft) for (const id of b.programWorkoutIds) m.set(id, b.id)
    return m
  }, [draft])

  function addBlock() {
    setDraft((prev) => [
      ...prev,
      { id: uuid(), name: `Block ${prev.length + 1}`, programWorkoutIds: [] },
    ])
  }

  function deleteBlock(id: string) {
    setDraft((prev) => prev.filter((b) => b.id !== id))
  }

  function startRename(b: ProgramBlock) {
    setRenamingId(b.id)
    setRenameValue(b.name)
  }

  function commitRename() {
    if (!renamingId) return
    const trimmed = renameValue.trim()
    if (!trimmed) {
      setRenamingId(null)
      return
    }
    setDraft((prev) => prev.map((b) => (b.id === renamingId ? { ...b, name: trimmed } : b)))
    setRenamingId(null)
  }

  function assignWorkout(workoutId: string, blockId: string | "") {
    setDraft((prev) =>
      prev.map((b) => {
        // Remove from every block first.
        const filtered = b.programWorkoutIds.filter((id) => id !== workoutId)
        // Then add to the target if this is it.
        if (blockId && b.id === blockId) {
          return { ...b, programWorkoutIds: [...filtered, workoutId] }
        }
        return { ...b, programWorkoutIds: filtered }
      }),
    )
  }

  function moveBlock(from: number, to: number) {
    if (to < 0 || to >= draft.length) return
    setDraft((prev) => {
      const next = [...prev]
      const [moved] = next.splice(from, 1)
      next.splice(to, 0, moved)
      return next
    })
  }

  return (
    <div
      role="dialog"
      aria-label="Manage program blocks"
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-0 md:items-center md:p-4"
    >
      <div className="flex max-h-[90dvh] w-full flex-col rounded-t-2xl bg-card md:max-w-2xl md:rounded-2xl">
        <header className="flex items-center justify-between border-b border-border p-4">
          <div>
            <h3 className="text-base font-semibold">Manage blocks</h3>
            <p className="text-xs text-muted-foreground">
              Group workouts into phases. Reorder with the arrows; assign with the per-workout selector.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-1 text-muted-foreground hover:text-foreground"
            aria-label="Close"
          >
            <X className="h-5 w-5" />
          </button>
        </header>

        <div className="flex-1 space-y-5 overflow-y-auto p-4">
          {/* Blocks list */}
          <section>
            <div className="mb-2 flex items-center justify-between">
              <h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Blocks
              </h4>
              <button
                type="button"
                onClick={addBlock}
                className="inline-flex items-center gap-1 rounded-md border border-border bg-secondary px-2 py-1 text-xs font-medium hover:bg-secondary/80"
              >
                <Plus className="h-3.5 w-3.5" /> New block
              </button>
            </div>
            {draft.length === 0 ? (
              <p className="rounded-lg border border-dashed border-border px-3 py-4 text-center text-xs text-muted-foreground">
                No blocks yet. Click "New block" to add one.
              </p>
            ) : (
              <ul className="space-y-1.5">
                {draft.map((b, i) => (
                  <li
                    key={b.id}
                    className="flex items-center gap-2 rounded-lg border border-border bg-secondary/30 p-2"
                  >
                    <div className="flex flex-col">
                      <button
                        type="button"
                        onClick={() => moveBlock(i, i - 1)}
                        disabled={i === 0}
                        className="text-muted-foreground/60 hover:text-foreground disabled:opacity-30"
                        title="Move up"
                      >
                        <GripVertical className="h-3 w-3 -mb-1 rotate-90" />
                      </button>
                      <span className="text-[10px] font-mono text-muted-foreground/60">{i + 1}</span>
                      <button
                        type="button"
                        onClick={() => moveBlock(i, i + 1)}
                        disabled={i === draft.length - 1}
                        className="text-muted-foreground/60 hover:text-foreground disabled:opacity-30"
                        title="Move down"
                      >
                        <GripVertical className="h-3 w-3 -mt-1 rotate-90" />
                      </button>
                    </div>
                    {renamingId === b.id ? (
                      <input
                        type="text"
                        value={renameValue}
                        onChange={(e) => setRenameValue(e.target.value)}
                        onBlur={commitRename}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") commitRename()
                          if (e.key === "Escape") setRenamingId(null)
                        }}
                        autoFocus
                        className="h-8 flex-1 rounded-md border border-border bg-secondary px-2 text-sm outline-none focus:border-primary"
                      />
                    ) : (
                      <span className="flex-1 truncate text-sm font-medium">{b.name}</span>
                    )}
                    <span className="text-[11px] text-muted-foreground">
                      {b.programWorkoutIds.length}
                    </span>
                    <button
                      type="button"
                      onClick={() => startRename(b)}
                      className="rounded-md p-1.5 text-muted-foreground hover:text-foreground"
                      title="Rename"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteBlock(b.id)}
                      className="rounded-md p-1.5 text-muted-foreground hover:text-destructive"
                      title="Delete block"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {/* Workout assignment */}
          <section>
            <h4 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Assign workouts
            </h4>
            {workouts.length === 0 ? (
              <p className="rounded-lg border border-dashed border-border px-3 py-4 text-center text-xs text-muted-foreground">
                No program workouts yet. Add workouts in the calendar view first.
              </p>
            ) : (
              <ul className="space-y-1">
                {workouts.map((w) => (
                  <li
                    key={w.id}
                    className="flex items-center gap-2 rounded-md border border-border bg-secondary/20 p-2"
                  >
                    <span className="w-14 shrink-0 text-[10px] font-mono uppercase tracking-wide text-muted-foreground">
                      W{w.weekNumber}·{WEEKDAY_SHORT[w.dayOfWeek]}
                    </span>
                    <span className="flex-1 truncate text-sm">{w.name}</span>
                    <select
                      value={draftAssigned.get(w.id) ?? ""}
                      onChange={(e) => assignWorkout(w.id, e.target.value)}
                      className="h-8 rounded-md border border-border bg-secondary px-2 text-xs outline-none focus:border-primary"
                    >
                      <option value="">Unassigned</option>
                      {draft.map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.name}
                        </option>
                      ))}
                    </select>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>

        <footer className="flex items-center justify-end gap-2 border-t border-border p-4">
          <button
            type="button"
            onClick={onClose}
            className="rounded-md border border-border bg-secondary px-3 py-2 text-sm hover:bg-secondary/80"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => onSave(draft)}
            disabled={isSaving}
            className="inline-flex items-center gap-1.5 rounded-md bg-primary px-3 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90 disabled:opacity-50"
          >
            <Check className="h-4 w-4" />
            {isSaving ? "Saving..." : "Save blocks"}
          </button>
        </footer>
      </div>
    </div>
  )
}
