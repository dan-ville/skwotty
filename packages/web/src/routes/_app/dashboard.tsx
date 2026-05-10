import { useState, useMemo } from "react"
import { createFileRoute, Link } from "@tanstack/react-router"
import {
  Plus,
  Flame,
  Dumbbell,
  Trophy,
  Clock,
  ChevronLeft,
  ChevronRight,
  Calendar as CalendarIcon,
  List,
} from "lucide-react"
import { DashboardStatCard } from "@/components/ui/stat-card"
import { useWorkouts, useAnalytics } from "@/lib/api"
import { formatDuration, calculateVolume } from "@/lib/utils"

export const Route = createFileRoute("/_app/dashboard")({
  component: DashboardPage,
})

type StatusFilter = "completed" | "planned"

function DashboardPage() {
  const { data: workouts, isLoading } = useWorkouts()
  const { data: analytics } = useAnalytics()
  const [tab, setTab] = useState<"list" | "calendar">("list")
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("completed")

  const completedWorkouts = useMemo(
    () =>
      (workouts ?? [])
        .filter((w) => w.status === "completed")
        .sort((a, b) => {
          const da = a.startedAt ? new Date(a.startedAt).getTime() : 0
          const db = b.startedAt ? new Date(b.startedAt).getTime() : 0
          return db - da
        }),
    [workouts],
  )

  const plannedWorkouts = useMemo(
    () =>
      (workouts ?? [])
        .filter((w) => w.status === "planned")
        .sort((a, b) => {
          const da = a.lastUsedAt ? new Date(a.lastUsedAt).getTime() : 0
          const db = b.lastUsedAt ? new Date(b.lastUsedAt).getTime() : 0
          return db - da
        }),
    [workouts],
  )

  const listWorkouts =
    statusFilter === "planned" ? plannedWorkouts : completedWorkouts

  // Stats
  const now = new Date()
  const weekStart = new Date(now)
  weekStart.setDate(now.getDate() - now.getDay())
  weekStart.setHours(0, 0, 0, 0)

  const thisWeekCount = completedWorkouts.filter(
    (w) => w.startedAt && new Date(w.startedAt) >= weekStart,
  ).length

  const totalCount = completedWorkouts.length

  const prCount = analytics?.personalRecords?.reduce(
    (t, ex) => t + ex.records.length,
    0,
  ) ?? 0

  const avgDuration = useMemo(() => {
    const durations = completedWorkouts
      .map((w) => w.durationSec)
      .filter((d): d is number => d != null && d > 0)
    if (durations.length === 0) return 0
    return Math.round(durations.reduce((a, b) => a + b, 0) / durations.length)
  }, [completedWorkouts])

  if (isLoading) {
    return (
      <div className="flex h-[50vh] items-center justify-center">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
      </div>
    )
  }

  return (
    <div className="mx-auto max-w-3xl p-4 md:p-6">
      {/* Header */}
      <div className="mb-6 flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">Dashboard</h1>
          <p className="text-sm text-muted-foreground">
            Your workout history at a glance
          </p>
        </div>
        <Link
          to="/workout/new"
          className="flex h-11 items-center gap-2 rounded-xl bg-primary px-4 font-semibold text-primary-foreground transition-colors hover:bg-primary/90"
        >
          <Plus className="h-5 w-5" />
          New Workout
        </Link>
      </div>

      {/* Stat cards */}
      <div className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <DashboardStatCard
          icon={<Flame className="h-4 w-4 text-orange-500" />}
          iconLabel="This Week"
          value={String(thisWeekCount)}
          label="workouts"
        />
        <DashboardStatCard
          icon={<Dumbbell className="h-4 w-4 text-blue-500" />}
          iconLabel="Total"
          value={String(totalCount)}
          label="workouts"
        />
        <DashboardStatCard
          icon={<Trophy className="h-4 w-4 text-yellow-500" />}
          iconLabel="PRs"
          value={String(prCount)}
          label="records"
        />
        <DashboardStatCard
          icon={<Clock className="h-4 w-4 text-green-500" />}
          iconLabel="Avg Duration"
          value={avgDuration > 0 ? formatDuration(avgDuration) : "—"}
          label="per workout"
        />
      </div>

      {/* Tabs */}
      <div className="mb-4 flex rounded-xl border border-border bg-secondary/50 p-1">
        <button
          onClick={() => setTab("list")}
          className={`flex flex-1 items-center justify-center gap-2 rounded-lg py-2 text-sm font-medium transition-colors ${
            tab === "list"
              ? "bg-card text-foreground shadow-sm"
              : "text-muted-foreground hover:text-foreground"
          }`}
        >
          <List className="h-4 w-4" />
          List
        </button>
        <button
          onClick={() => setTab("calendar")}
          className={`flex flex-1 items-center justify-center gap-2 rounded-lg py-2 text-sm font-medium transition-colors ${
            tab === "calendar"
              ? "bg-card text-foreground shadow-sm"
              : "text-muted-foreground hover:text-foreground"
          }`}
        >
          <CalendarIcon className="h-4 w-4" />
          Calendar
        </button>
      </div>

      {/* Status filter (list view only) */}
      {tab === "list" && (
        <div className="mb-3 flex gap-2">
          <button
            onClick={() => setStatusFilter("completed")}
            className={`flex h-9 items-center rounded-full px-3.5 text-xs font-medium transition-colors ${
              statusFilter === "completed"
                ? "bg-primary text-primary-foreground"
                : "border border-border bg-card text-muted-foreground hover:text-foreground"
            }`}
          >
            Completed
            <span className="ml-1.5 opacity-70">{completedWorkouts.length}</span>
          </button>
          <button
            onClick={() => setStatusFilter("planned")}
            className={`flex h-9 items-center rounded-full px-3.5 text-xs font-medium transition-colors ${
              statusFilter === "planned"
                ? "bg-primary text-primary-foreground"
                : "border border-border bg-card text-muted-foreground hover:text-foreground"
            }`}
          >
            Planned
            <span className="ml-1.5 opacity-70">{plannedWorkouts.length}</span>
          </button>
        </div>
      )}

      {/* Tab content */}
      {tab === "list" ? (
        <WorkoutListView workouts={listWorkouts} statusFilter={statusFilter} />
      ) : (
        <CalendarView workouts={completedWorkouts} />
      )}
    </div>
  )
}

// ── List View ──

function WorkoutListView({
  workouts,
  statusFilter,
}: {
  workouts: ReturnType<typeof useWorkouts>["data"]
  statusFilter: StatusFilter
}) {
  if (workouts.length === 0) {
    const isPlanned = statusFilter === "planned"
    return (
      <div className="rounded-xl border border-border bg-card p-8 text-center">
        <Dumbbell className="mx-auto mb-3 h-10 w-10 text-muted-foreground/30" />
        <p className="font-medium text-muted-foreground">
          {isPlanned ? "No planned workouts" : "No workouts yet"}
        </p>
        <p className="mt-1 text-sm text-muted-foreground/70">
          {isPlanned
            ? "Plan a workout to see it here"
            : "Start your first workout to see it here"}
        </p>
      </div>
    )
  }

  const isPlanned = statusFilter === "planned"

  return (
    <div className="space-y-3">
      {workouts.map((w) => {
        const exerciseNames = w.exercises
          .sort((a, b) => a.order - b.order)
          .map((e) => e.exercise.name)

        const completedSets = w.exercises.reduce(
          (t, e) => t + e.sets.filter((s) => s.completed).length,
          0,
        )
        const totalSets = w.exercises.reduce(
          (t, e) => t + e.sets.length,
          0,
        )
        const totalVolume = w.exercises.reduce(
          (t, e) => t + e.sets.reduce((st, s) => {
            if (!s.completed || !s.weight || !s.reps) return st
            return st + s.weight * s.reps
          }, 0),
          0,
        )

        return (
          <Link
            key={w.id}
            to="/workout/$id"
            params={{ id: w.id }}
            className="block rounded-xl border border-border bg-card p-4 transition-colors hover:border-primary/30 overflow-hidden"
          >
            <div className="flex items-start justify-between">
              <div className="flex-1">
                <h3 className="font-semibold">{w.name}</h3>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  {isPlanned ? (
                    <span>Planned</span>
                  ) : w.startedAt ? (
                    <>
                      {new Date(w.startedAt).toLocaleDateString("en-US", {
                        weekday: "short",
                        month: "short",
                        day: "numeric",
                      })}
                      <span className="ml-1.5">
                        {new Date(w.startedAt).toLocaleTimeString("en-US", {
                          hour: "numeric",
                          minute: "2-digit",
                        })}
                      </span>
                    </>
                  ) : (
                    "No date"
                  )}
                </p>
              </div>
              {!isPlanned && w.durationSec != null && w.durationSec > 0 && (
                <span className="flex items-center gap-1 rounded-full bg-secondary px-2.5 py-1 text-xs font-medium text-muted-foreground">
                  <Clock className="h-3 w-3" />
                  {formatDuration(w.durationSec)}
                </span>
              )}
            </div>

            {/* Exercise name pills */}
            <div className="mt-2 flex flex-wrap gap-1.5">
              {exerciseNames.slice(0, 4).map((name, i) => (
                <span
                  key={i}
                  className="rounded-full bg-secondary px-2.5 py-0.5 text-xs text-muted-foreground"
                >
                  {name}
                </span>
              ))}
              {exerciseNames.length > 4 && (
                <span className="rounded-full bg-secondary px-2.5 py-0.5 text-xs text-muted-foreground">
                  +{exerciseNames.length - 4} more
                </span>
              )}
            </div>

            {/* Summary */}
            <p className="mt-2 text-xs text-muted-foreground">
              {w.exercises.length} exercise{w.exercises.length !== 1 ? "s" : ""}
              {" · "}
              {isPlanned
                ? `${totalSets} set${totalSets !== 1 ? "s" : ""} planned`
                : `${completedSets} set${completedSets !== 1 ? "s" : ""}`}
              {!isPlanned && totalVolume > 0 && (
                <>
                  {" · "}
                  {totalVolume >= 1000
                    ? `${(totalVolume / 1000).toFixed(1)}k`
                    : totalVolume}{" "}
                  lbs volume
                </>
              )}
            </p>
          </Link>
        )
      })}
    </div>
  )
}

// ── Calendar View ──

function CalendarView({
  workouts,
}: {
  workouts: ReturnType<typeof useWorkouts>["data"]
}) {
  const [currentMonth, setCurrentMonth] = useState(() => {
    const now = new Date()
    return new Date(now.getFullYear(), now.getMonth(), 1)
  })

  const workoutsByDate = useMemo(() => {
    const map = new Map<string, typeof workouts>()
    for (const w of workouts) {
      if (!w.startedAt) continue
      const key = new Date(w.startedAt).toISOString().slice(0, 10)
      if (!map.has(key)) map.set(key, [])
      map.get(key)!.push(w)
    }
    return map
  }, [workouts])

  const year = currentMonth.getFullYear()
  const month = currentMonth.getMonth()
  const firstDay = new Date(year, month, 1).getDay()
  const daysInMonth = new Date(year, month + 1, 0).getDate()

  const [selectedDate, setSelectedDate] = useState<string | null>(null)
  const selectedWorkouts = selectedDate ? workoutsByDate.get(selectedDate) ?? [] : []

  const days: (number | null)[] = []
  for (let i = 0; i < firstDay; i++) days.push(null)
  for (let d = 1; d <= daysInMonth; d++) days.push(d)

  function prevMonth() {
    setCurrentMonth(new Date(year, month - 1, 1))
    setSelectedDate(null)
  }
  function nextMonth() {
    setCurrentMonth(new Date(year, month + 1, 1))
    setSelectedDate(null)
  }

  const monthLabel = currentMonth.toLocaleDateString("en-US", {
    month: "long",
    year: "numeric",
  })

  return (
    <div>
      <div className="rounded-xl border border-border bg-card p-4">
        {/* Month navigation */}
        <div className="mb-4 flex items-center justify-between">
          <button
            onClick={prevMonth}
            className="flex h-9 w-9 items-center justify-center rounded-lg text-muted-foreground hover:bg-secondary"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>
          <span className="font-semibold">{monthLabel}</span>
          <button
            onClick={nextMonth}
            className="flex h-9 w-9 items-center justify-center rounded-lg text-muted-foreground hover:bg-secondary"
          >
            <ChevronRight className="h-5 w-5" />
          </button>
        </div>

        {/* Day headers */}
        <div className="mb-2 grid grid-cols-7 text-center text-xs font-medium text-muted-foreground">
          {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => (
            <span key={d}>{d}</span>
          ))}
        </div>

        {/* Day grid */}
        <div className="grid grid-cols-7 gap-1">
          {days.map((day, i) => {
            if (day == null) return <div key={i} />
            const dateStr = `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`
            const hasWorkouts = workoutsByDate.has(dateStr)
            const isSelected = selectedDate === dateStr
            const isToday =
              dateStr === new Date().toISOString().slice(0, 10)

            return (
              <button
                key={i}
                onClick={() => setSelectedDate(isSelected ? null : dateStr)}
                className={`relative flex h-10 items-center justify-center rounded-lg text-sm transition-colors ${
                  isSelected
                    ? "bg-primary text-primary-foreground"
                    : isToday
                      ? "bg-secondary font-semibold"
                      : "hover:bg-secondary/50"
                }`}
              >
                {day}
                {hasWorkouts && !isSelected && (
                  <span className="absolute bottom-1 left-1/2 h-1.5 w-1.5 -translate-x-1/2 rounded-full bg-primary" />
                )}
              </button>
            )
          })}
        </div>
      </div>

      {/* Selected day workouts */}
      {selectedDate && (
        <div className="mt-3 space-y-2">
          <h3 className="text-sm font-medium text-muted-foreground">
            {new Date(selectedDate + "T12:00:00").toLocaleDateString("en-US", {
              weekday: "long",
              month: "long",
              day: "numeric",
            })}
          </h3>
          {selectedWorkouts.length === 0 ? (
            <p className="text-sm text-muted-foreground/70">
              No workouts on this day
            </p>
          ) : (
            selectedWorkouts.map((w) => (
              <Link
                key={w.id}
                to="/workout/$id"
                params={{ id: w.id }}
                className="block rounded-xl border border-border bg-card p-3 transition-colors hover:border-primary/30"
              >
                <div className="flex items-center justify-between">
                  <span className="font-medium">{w.name}</span>
                  {w.durationSec != null && w.durationSec > 0 && (
                    <span className="text-xs text-muted-foreground">
                      {formatDuration(w.durationSec)}
                    </span>
                  )}
                </div>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  {w.exercises.length} exercise{w.exercises.length !== 1 ? "s" : ""}
                </p>
              </Link>
            ))
          )}
        </div>
      )}
    </div>
  )
}
