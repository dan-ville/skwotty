"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  format,
  startOfMonth,
  endOfMonth,
  eachDayOfInterval,
  isSameDay,
  isSameMonth,
  addMonths,
  subMonths,
  startOfWeek,
  endOfWeek,
  parseISO,
  addDays,
  differenceInWeeks,
} from "date-fns"
import {
  Calendar,
  List,
  ChevronLeft,
  ChevronRight,
  Clock,
  Dumbbell,
  Trophy,
  Flame,
  Plus,
  CalendarDays,
  Play,
  Check,
  Pencil,
  CalendarClock,
} from "lucide-react"
import { cn, formatDuration } from "@/lib/utils";
import Link from "next/link";
import { DashboardStatCard } from "@/components/ui/stat-card";
import {
  useWorkouts,
  useAnalytics,
  usePrograms,
  type WorkoutListItem,
  type ProgramWorkout,
} from "@/lib/api";

function ProgramWeekStrip({
  activeProgram,
  currentWeekNumber,
  weekDays,
  getProgramWorkoutForDay,
  getLinkedWorkoutStatus,
  getLinkedWorkoutId,
  startWorkoutMutation,
}: {
  activeProgram: { id: string; name: string; weeks: number };
  currentWeekNumber: number;
  weekDays: { date: Date; dayOfWeek: number }[];
  getProgramWorkoutForDay: (dayOfWeek: number) => ProgramWorkout[];
  getLinkedWorkoutStatus: (pw: ProgramWorkout) => string;
  getLinkedWorkoutId: (pw: ProgramWorkout) => string | undefined;
  startWorkoutMutation: {
    mutate: (params: { programId: string; programWorkoutId: string }) => void;
    isPending: boolean;
  };
}) {
  const router = useRouter();
  const today = new Date();

  return (
    <div className="mb-6">
      <div className="mb-3 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <CalendarDays className="h-4 w-4 text-primary" />
          <h2 className="text-sm font-semibold">
            {activeProgram.name} — Week {currentWeekNumber}
          </h2>
        </div>
        <Link
          href="/program"
          className="text-xs font-medium text-primary hover:underline"
        >
          View Full Program
        </Link>
      </div>
      <div className="flex gap-2 overflow-x-auto pb-2 -mx-4 px-4 md:mx-0 md:px-0">
        {weekDays.map(({ date, dayOfWeek }) => {
          const dayWorkouts = getProgramWorkoutForDay(dayOfWeek)
          const isToday = isSameDay(date, today)
          const dayAbbr = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][dayOfWeek]

          return (
            <div
              key={dayOfWeek}
              className={cn(
                "flex min-w-[110px] flex-1 flex-col rounded-xl border p-3",
                isToday
                  ? "border-primary/50 bg-primary/5"
                  : "border-border bg-card",
              )}
            >
              <div className="mb-2 text-center">
                <p
                  className={cn(
                    "text-xs font-medium",
                    isToday ? "text-primary" : "text-muted-foreground",
                  )}
                >
                  {dayAbbr}
                </p>
                <p
                  className={cn(
                    "text-lg font-bold",
                    isToday && "text-primary",
                  )}
                >
                  {format(date, "d")}
                </p>
              </div>

              {dayWorkouts.length === 0 ? (
                <p className="mt-auto text-center text-xs text-muted-foreground/50">
                  Rest
                </p>
              ) : (
                dayWorkouts.map((pw) => {
                  const status = getLinkedWorkoutStatus(pw)
                  const linkedId = getLinkedWorkoutId(pw)

                  return (
                    <div key={pw.id} className="mt-auto space-y-1.5">
                      <p className="truncate text-xs font-medium">
                        {pw.name}
                      </p>
                      <p className="text-[10px] text-muted-foreground">
                        {pw.template.exercises.length} exercises
                      </p>

                      {status === "completed" ? (
                        <button
                          onClick={() => router.push(`/workout/${linkedId}`)}
                          className="flex w-full items-center justify-center gap-1 rounded-lg bg-green-500/10 py-1.5 text-xs font-medium text-green-500 hover:bg-green-500/20"
                        >
                          <Check className="h-3 w-3" />
                          Done
                        </button>
                      ) : status === "in_progress" ? (
                        <button
                          onClick={() => router.push(`/workout/${linkedId}/live`)}
                          className="flex w-full items-center justify-center gap-1 rounded-lg bg-primary/10 py-1.5 text-xs font-medium text-primary hover:bg-primary/20"
                        >
                          <Play className="h-3 w-3" />
                          Continue
                        </button>
                      ) : (
                        <button
                          onClick={() =>
                            startWorkoutMutation.mutate({
                              programId: activeProgram.id,
                              programWorkoutId: pw.id,
                            })
                          }
                          disabled={startWorkoutMutation.isPending}
                          className="flex w-full items-center justify-center gap-1 rounded-lg bg-secondary py-1.5 text-xs font-medium text-secondary-foreground hover:bg-secondary/80 disabled:opacity-50"
                        >
                          <Play className="h-3 w-3" />
                          Start
                        </button>
                      )}
                    </div>
                  )
                })
              )}
            </div>
          )
        })}
      </div>
    </div>
  );
}

function WorkoutListCard({
  workout,
  onClick,
}: {
  workout: WorkoutListItem;
  onClick: () => void;
}) {
  function getTotalVolume() {
    return workout.exercises.reduce((total, ex) => {
      return (
        total +
        ex.sets.reduce((setTotal, s) => {
          if (!s.completed || !s.weight || !s.reps) return setTotal;
          return setTotal + s.weight * s.reps;
        }, 0)
      );
    }, 0);
  }

  const volume = getTotalVolume();

  return (
    <button
      onClick={onClick}
      className="w-full rounded-xl border border-border bg-card p-4 text-left transition-colors hover:border-primary/30 hover:bg-card/80"
    >
      <div className="flex items-start justify-between">
        <div>
          <h3 className="font-semibold">{workout.name}</h3>
          <p className="mt-0.5 text-sm text-muted-foreground">
            {workout.startedAt
              ? format(parseISO(workout.startedAt), "EEEE, MMM d 'at' h:mm a")
              : "Planned"}
          </p>
        </div>
        {workout.durationSec && (
          <span className="flex items-center gap-1 text-sm text-muted-foreground">
            <Clock className="h-3.5 w-3.5" />
            {formatDuration(workout.durationSec)}
          </span>
        )}
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        {workout.exercises.slice(0, 4).map((ex) => (
          <span
            key={ex.id}
            className="rounded-lg bg-secondary px-2.5 py-1 text-xs font-medium text-secondary-foreground"
          >
            {ex.exercise.name}
          </span>
        ))}
        {workout.exercises.length > 4 && (
          <span className="rounded-lg bg-secondary px-2.5 py-1 text-xs text-muted-foreground">
            +{workout.exercises.length - 4} more
          </span>
        )}
      </div>
      <div className="mt-3 flex gap-4 text-xs text-muted-foreground">
        <span>{workout.exercises.length} exercises</span>
        <span>
          {workout.exercises.reduce(
            (t, e) => t + e.sets.filter((s) => s.completed).length,
            0,
          )}{" "}
          sets
        </span>
        {volume > 0 && <span>{volume.toLocaleString()} lbs volume</span>}
      </div>
    </button>
  );
}

function CalendarView({
  currentMonth,
  onPrevMonth,
  onNextMonth,
  completedWorkouts,
  onWorkoutClick,
}: {
  currentMonth: Date;
  onPrevMonth: () => void;
  onNextMonth: () => void;
  completedWorkouts: WorkoutListItem[];
  onWorkoutClick: (workoutId: string) => void;
}) {
  const monthStart = startOfMonth(currentMonth);
  const monthEnd = endOfMonth(currentMonth);
  const calStart = startOfWeek(monthStart);
  const calEnd = endOfWeek(monthEnd);
  const calDays = eachDayOfInterval({ start: calStart, end: calEnd });

  function getWorkoutsForDay(day: Date) {
    return completedWorkouts.filter((w) =>
      w.startedAt ? isSameDay(parseISO(w.startedAt), day) : false
    );
  }

  return (
    <div className="rounded-xl border border-border bg-card p-4">
      <div className="mb-4 flex items-center justify-between">
        <button
          onClick={onPrevMonth}
          className="flex h-10 w-10 items-center justify-center rounded-lg hover:bg-secondary"
        >
          <ChevronLeft className="h-5 w-5" />
        </button>
        <h2 className="text-lg font-semibold">
          {format(currentMonth, "MMMM yyyy")}
        </h2>
        <button
          onClick={onNextMonth}
          className="flex h-10 w-10 items-center justify-center rounded-lg hover:bg-secondary"
        >
          <ChevronRight className="h-5 w-5" />
        </button>
      </div>

      <div className="grid grid-cols-7 gap-1">
        {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => (
          <div
            key={d}
            className="pb-2 text-center text-xs font-medium text-muted-foreground"
          >
            {d}
          </div>
        ))}
        {calDays.map((day) => {
          const dayWorkouts = getWorkoutsForDay(day)
          const isToday = isSameDay(day, new Date())
          const isCurrentMonth = isSameMonth(day, currentMonth)

          return (
            <button
              key={day.toISOString()}
              onClick={() => {
                if (dayWorkouts.length >= 1) {
                  onWorkoutClick(dayWorkouts[0].id)
                }
              }}
              disabled={dayWorkouts.length === 0}
              className={cn(
                "relative flex h-12 flex-col items-center justify-center rounded-lg text-sm transition-colors md:h-16",
                !isCurrentMonth && "text-muted-foreground/30",
                isToday && "ring-1 ring-primary",
                dayWorkouts.length > 0 && "cursor-pointer hover:bg-secondary",
                dayWorkouts.length === 0 && "cursor-default",
              )}
            >
              <span
                className={cn(
                  "text-sm",
                  isToday && "font-bold text-primary",
                )}
              >
                {format(day, "d")}
              </span>
              {dayWorkouts.length > 0 && (
                <div className="mt-0.5 flex gap-0.5">
                  {dayWorkouts.slice(0, 3).map((_, i) => (
                    <div
                      key={i}
                      className="h-1.5 w-1.5 rounded-full bg-primary"
                    />
                  ))}
                </div>
              )}
            </button>
          )
        })}
      </div>
    </div>
  );
}

export default function DashboardPage() {
  const router = useRouter();
  const [view, setView] = useState<"list" | "calendar">("list");
  const [currentMonth, setCurrentMonth] = useState(new Date());

  const { data: workouts, isLoading } = useWorkouts();
  const { data: stats } = useAnalytics();
  const { data: programsList, startWorkout: startWorkoutMutation } = usePrograms();

  const completedWorkouts = workouts.filter((w) => w.status === "completed")
  const plannedWorkouts = workouts.filter((w) => w.status === "planned")

  // Find active program where user is client
  const activeProgram = programsList.find((p) => p.status === "active")

  // Current week helpers
  const today = new Date()
  const weekStart = startOfWeek(today)
  const weekEnd = addDays(weekStart, 6)

  // This week's workouts (all users)
  const thisWeekWorkouts = workouts.filter((w) => {
    if (!w.startedAt) return false
    const d = parseISO(w.startedAt)
    return (
      d >= weekStart &&
      d <= endOfWeek(today) &&
      (w.status === "completed" || w.status === "in_progress")
    )
  })

  const weekDays = Array.from({ length: 7 }, (_, i) => {
    const date = addDays(weekStart, i)
    return { date, dayOfWeek: i }
  })

  function getThisWeekWorkoutsForDay(date: Date) {
    return thisWeekWorkouts.filter((w) =>
      w.startedAt ? isSameDay(parseISO(w.startedAt), date) : false,
    )
  }

  // Program week helpers
  let currentWeekNumber: number | null = null

  if (activeProgram) {
    const programStart = parseISO(activeProgram.startDate)
    const programWeekStart = startOfWeek(programStart)
    currentWeekNumber = differenceInWeeks(weekStart, programWeekStart) + 1
  }

  function getProgramWorkoutForDay(dayOfWeek: number) {
    if (!activeProgram || currentWeekNumber === null) return []
    return activeProgram.workouts.filter(
      (w) => w.dayOfWeek === dayOfWeek && w.weekNumber === currentWeekNumber,
    )
  }

  function getLinkedWorkoutStatus(pw: ProgramWorkout) {
    const linked = pw.linkedWorkouts?.find((lw) => {
      if (!lw.startedAt) return false
      const lwDate = parseISO(lw.startedAt)
      return lwDate >= weekStart && lwDate <= weekEnd
    })
    if (!linked) return "not_started"
    if (linked.status === "completed") return "completed"
    return "in_progress"
  }

  function getLinkedWorkoutId(pw: ProgramWorkout) {
    const linked = pw.linkedWorkouts?.find((lw) => {
      if (!lw.startedAt) return false
      const lwDate = parseISO(lw.startedAt)
      return lwDate >= weekStart && lwDate <= weekEnd
    })
    return linked?.id
  }

  return (
    <div className="mx-auto max-w-4xl p-4 md:p-6">
      {/* Header */}
      <div className="mb-6 flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">Dashboard</h1>
          <p className="text-sm text-muted-foreground">
            Your workout history at a glance
          </p>
        </div>
        <Link
          href="/workout/new"
          className="flex h-11 items-center gap-2 rounded-xl bg-primary px-4 font-medium text-primary-foreground transition-colors hover:bg-primary/90"
        >
          <Plus className="h-5 w-5" />
          <span className="hidden sm:inline">New Workout</span>
        </Link>
      </div>

      {/* Quick Stats */}
      <div className="mb-6 grid grid-cols-2 gap-3 md:grid-cols-4">
        <DashboardStatCard
          icon={<Flame className="h-4 w-4 text-orange-500" />}
          iconLabel="This Week"
          value={String(stats?.frequency?.weeklyBreakdown?.[0]?.count ?? 0)}
          label="workouts"
        />
        <DashboardStatCard
          icon={<Dumbbell className="h-4 w-4 text-blue-500" />}
          iconLabel="Total"
          value={String(completedWorkouts.length)}
          label="workouts"
        />
        <DashboardStatCard
          icon={<Trophy className="h-4 w-4 text-yellow-500" />}
          iconLabel="PRs"
          value={String(
            stats?.personalRecords?.reduce(
              (t: number, g: { records: unknown[] }) => t + g.records.length,
              0,
            ) ?? 0
          )}
          label="personal records"
        />
        <DashboardStatCard
          icon={<Clock className="h-4 w-4 text-green-500" />}
          iconLabel="Avg Duration"
          value={
            stats && stats.volumeOverTime.length > 0
              ? formatDuration(
                  Math.round(
                    stats.volumeOverTime.reduce(
                      (t, w) => t + (w.durationSec ?? 0),
                      0,
                    ) / stats.volumeOverTime.length,
                  ),
                )
              : "—"
          }
          label="per workout"
        />
      </div>

      {/* This Week's Program */}
      {activeProgram &&
        currentWeekNumber !== null &&
        currentWeekNumber >= 1 &&
        currentWeekNumber <= activeProgram.weeks && (
          <ProgramWeekStrip
            activeProgram={activeProgram}
            currentWeekNumber={currentWeekNumber}
            weekDays={weekDays}
            getProgramWorkoutForDay={getProgramWorkoutForDay}
            getLinkedWorkoutStatus={getLinkedWorkoutStatus}
            getLinkedWorkoutId={getLinkedWorkoutId}
            startWorkoutMutation={startWorkoutMutation}
          />
        )}

      {/* Planned Workouts */}
      {plannedWorkouts.length > 0 && (
        <div className="mb-6">
          <div className="mb-3 flex items-center gap-2">
            <CalendarClock className="h-4 w-4 text-muted-foreground" />
            <h2 className="text-sm font-semibold">Planned Workouts</h2>
          </div>
          <div className="space-y-2">
            {plannedWorkouts.map((pw) => (
              <div
                key={pw.id}
                className="flex items-center gap-3 rounded-xl border border-border bg-card p-4"
              >
                <div className="flex-1">
                  <h3 className="font-semibold">{pw.name}</h3>
                  <p className="text-xs text-muted-foreground">
                    {pw.exercises.length} exercise{pw.exercises.length !== 1 ? "s" : ""}
                  </p>
                </div>
                <button
                  onClick={() => router.push(`/workout/${pw.id}/edit`)}
                  className="flex h-9 items-center gap-1.5 rounded-lg border border-border px-3 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
                >
                  <Pencil className="h-3.5 w-3.5" />
                  Edit
                </button>
                <button
                  onClick={() => {
                    fetch(`/api/workouts/${pw.id}`, {
                      method: "PUT",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({ status: "in_progress" }),
                    }).then((res) => {
                      if (res.ok) router.push(`/workout/${pw.id}/live`);
                    });
                  }}
                  className="flex h-9 items-center gap-1.5 rounded-lg bg-green-600 px-3 text-sm font-semibold text-white transition-colors hover:bg-green-500"
                >
                  <Play className="h-3.5 w-3.5" />
                  Start
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* View Toggle */}
      <div className="mb-4 flex gap-1 rounded-xl bg-secondary p-1">
        <button
          onClick={() => setView("list")}
          className={cn(
            "flex flex-1 items-center justify-center gap-2 rounded-lg py-2.5 text-sm font-medium transition-colors",
            view === "list"
              ? "bg-card text-foreground shadow"
              : "text-muted-foreground hover:text-foreground",
          )}
        >
          <List className="h-4 w-4" />
          List
        </button>
        <button
          onClick={() => setView("calendar")}
          className={cn(
            "flex flex-1 items-center justify-center gap-2 rounded-lg py-2.5 text-sm font-medium transition-colors",
            view === "calendar"
              ? "bg-card text-foreground shadow"
              : "text-muted-foreground hover:text-foreground",
          )}
        >
          <Calendar className="h-4 w-4" />
          Calendar
        </button>
      </div>

      {/* List View */}
      {view === "list" && (
        <div className="space-y-3">
          {isLoading ? (
            <div className="flex justify-center py-12">
              <div className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
            </div>
          ) : completedWorkouts.length === 0 ? (
            <div className="flex flex-col items-center py-16 text-center">
              <Dumbbell className="mb-4 h-12 w-12 text-muted-foreground/30" />
              <h3 className="text-lg font-semibold">No workouts yet</h3>
              <p className="mt-1 text-sm text-muted-foreground">
                Start your first workout to see your history here
              </p>
              <Link
                href="/workout/new"
                className="mt-4 flex h-11 items-center gap-2 rounded-xl bg-primary px-6 font-medium text-primary-foreground"
              >
                <Plus className="h-5 w-5" />
                Start Workout
              </Link>
            </div>
          ) : (
            completedWorkouts.map((workout) => (
              <WorkoutListCard
                key={workout.id}
                workout={workout}
                onClick={() => router.push(`/workout/${workout.id}`)}
              />
            ))
          )}
        </div>
      )}

      {/* Calendar View */}
      {view === "calendar" && (
        <CalendarView
          currentMonth={currentMonth}
          onPrevMonth={() => setCurrentMonth(subMonths(currentMonth, 1))}
          onNextMonth={() => setCurrentMonth(addMonths(currentMonth, 1))}
          completedWorkouts={completedWorkouts}
          onWorkoutClick={(id) => router.push(`/workout/${id}`)}
        />
      )}

      {/* Active Workout Banner */}
      {workouts.some((w) => w.status === "in_progress") && (
        <div className="fixed bottom-20 left-4 right-4 z-40 md:bottom-4 md:left-auto md:right-6 md:w-80">
          <button
            onClick={() => {
              const active = workouts.find((w) => w.status === "in_progress")
              if (active) router.push(`/workout/${active.id}/live`)
            }}
            className="flex w-full items-center gap-3 rounded-xl bg-primary p-4 shadow-lg shadow-primary/20"
          >
            <div className="flex h-10 w-10 items-center justify-center rounded-full bg-white/20">
              <Dumbbell className="h-5 w-5 text-white" />
            </div>
            <div className="flex-1 text-left">
              <p className="font-semibold text-white">Workout in progress</p>
              <p className="text-sm text-white/70">Tap to continue</p>
            </div>
            <ChevronRight className="h-5 w-5 text-white/70" />
          </button>
        </div>
      )}
    </div>
  )
}
