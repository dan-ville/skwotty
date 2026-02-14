"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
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
} from "date-fns";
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
} from "lucide-react";
import { cn, formatDuration } from "@/lib/utils";
import Link from "next/link";

type Workout = {
  id: string;
  name: string;
  status: string;
  startedAt: string;
  completedAt: string | null;
  durationSec: number | null;
  exercises: {
    id: string;
    exercise: { name: string };
    sets: { completed: boolean; weight: number | null; reps: number | null }[];
  }[];
};

export default function DashboardPage() {
  const router = useRouter();
  const [view, setView] = useState<"list" | "calendar">("list");
  const [currentMonth, setCurrentMonth] = useState(new Date());

  const { data: workouts = [], isLoading } = useQuery<Workout[]>({
    queryKey: ["workouts"],
    queryFn: async () => {
      const res = await fetch("/api/workouts");
      if (!res.ok) throw new Error("Failed to fetch");
      return res.json();
    },
  });

  const { data: stats } = useQuery({
    queryKey: ["analytics"],
    queryFn: async () => {
      const res = await fetch("/api/analytics");
      if (!res.ok) throw new Error("Failed");
      return res.json();
    },
  });

  const completedWorkouts = workouts.filter((w) => w.status === "completed");

  // Calendar helpers
  const monthStart = startOfMonth(currentMonth);
  const monthEnd = endOfMonth(currentMonth);
  const calStart = startOfWeek(monthStart);
  const calEnd = endOfWeek(monthEnd);
  const calDays = eachDayOfInterval({ start: calStart, end: calEnd });

  function getWorkoutsForDay(day: Date) {
    return completedWorkouts.filter((w) =>
      isSameDay(parseISO(w.startedAt), day)
    );
  }

  function getTotalVolume(workout: Workout) {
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
        <div className="rounded-xl bg-card p-4 border border-border">
          <div className="flex items-center gap-2 text-muted-foreground">
            <Flame className="h-4 w-4 text-orange-500" />
            <span className="text-xs font-medium">This Week</span>
          </div>
          <p className="mt-1 text-2xl font-bold">
            {stats?.frequency?.weeklyBreakdown?.[0]?.count ?? 0}
          </p>
          <p className="text-xs text-muted-foreground">workouts</p>
        </div>
        <div className="rounded-xl bg-card p-4 border border-border">
          <div className="flex items-center gap-2 text-muted-foreground">
            <Dumbbell className="h-4 w-4 text-blue-500" />
            <span className="text-xs font-medium">Total</span>
          </div>
          <p className="mt-1 text-2xl font-bold">{completedWorkouts.length}</p>
          <p className="text-xs text-muted-foreground">workouts</p>
        </div>
        <div className="rounded-xl bg-card p-4 border border-border">
          <div className="flex items-center gap-2 text-muted-foreground">
            <Trophy className="h-4 w-4 text-yellow-500" />
            <span className="text-xs font-medium">PRs</span>
          </div>
          <p className="mt-1 text-2xl font-bold">
            {stats?.personalRecords?.reduce((t: number, g: { records: unknown[] }) => t + g.records.length, 0) ?? 0}
          </p>
          <p className="text-xs text-muted-foreground">personal records</p>
        </div>
        <div className="rounded-xl bg-card p-4 border border-border">
          <div className="flex items-center gap-2 text-muted-foreground">
            <Clock className="h-4 w-4 text-green-500" />
            <span className="text-xs font-medium">Avg Duration</span>
          </div>
          <p className="mt-1 text-2xl font-bold">
            {stats?.volumeOverTime?.length > 0
              ? formatDuration(
                  Math.round(
                    stats.volumeOverTime.reduce((t: number, w: { durationSec: number | null }) => t + (w.durationSec ?? 0), 0) /
                      stats.volumeOverTime.length
                  )
                )
              : "—"}
          </p>
          <p className="text-xs text-muted-foreground">per workout</p>
        </div>
      </div>

      {/* View Toggle */}
      <div className="mb-4 flex gap-1 rounded-xl bg-secondary p-1">
        <button
          onClick={() => setView("list")}
          className={cn(
            "flex flex-1 items-center justify-center gap-2 rounded-lg py-2.5 text-sm font-medium transition-colors",
            view === "list"
              ? "bg-card text-foreground shadow"
              : "text-muted-foreground hover:text-foreground"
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
              : "text-muted-foreground hover:text-foreground"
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
              <button
                key={workout.id}
                onClick={() => router.push(`/workout/${workout.id}`)}
                className="w-full rounded-xl border border-border bg-card p-4 text-left transition-colors hover:border-primary/30 hover:bg-card/80"
              >
                <div className="flex items-start justify-between">
                  <div>
                    <h3 className="font-semibold">{workout.name}</h3>
                    <p className="mt-0.5 text-sm text-muted-foreground">
                      {format(parseISO(workout.startedAt), "EEEE, MMM d 'at' h:mm a")}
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
                      0
                    )}{" "}
                    sets
                  </span>
                  {getTotalVolume(workout) > 0 && (
                    <span>
                      {getTotalVolume(workout).toLocaleString()} lbs volume
                    </span>
                  )}
                </div>
              </button>
            ))
          )}
        </div>
      )}

      {/* Calendar View */}
      {view === "calendar" && (
        <div className="rounded-xl border border-border bg-card p-4">
          <div className="mb-4 flex items-center justify-between">
            <button
              onClick={() => setCurrentMonth(subMonths(currentMonth, 1))}
              className="flex h-10 w-10 items-center justify-center rounded-lg hover:bg-secondary"
            >
              <ChevronLeft className="h-5 w-5" />
            </button>
            <h2 className="text-lg font-semibold">
              {format(currentMonth, "MMMM yyyy")}
            </h2>
            <button
              onClick={() => setCurrentMonth(addMonths(currentMonth, 1))}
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
              const dayWorkouts = getWorkoutsForDay(day);
              const isToday = isSameDay(day, new Date());
              const isCurrentMonth = isSameMonth(day, currentMonth);

              return (
                <button
                  key={day.toISOString()}
                  onClick={() => {
                    if (dayWorkouts.length === 1) {
                      router.push(`/workout/${dayWorkouts[0].id}`);
                    } else if (dayWorkouts.length > 1) {
                      // Could show a popover; for now go to first
                      router.push(`/workout/${dayWorkouts[0].id}`);
                    }
                  }}
                  disabled={dayWorkouts.length === 0}
                  className={cn(
                    "relative flex h-12 flex-col items-center justify-center rounded-lg text-sm transition-colors md:h-16",
                    !isCurrentMonth && "text-muted-foreground/30",
                    isToday && "ring-1 ring-primary",
                    dayWorkouts.length > 0 &&
                      "cursor-pointer hover:bg-secondary",
                    dayWorkouts.length === 0 && "cursor-default"
                  )}
                >
                  <span
                    className={cn(
                      "text-sm",
                      isToday && "font-bold text-primary"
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
              );
            })}
          </div>
        </div>
      )}

      {/* Active Workout Banner */}
      {workouts.some((w) => w.status === "in_progress") && (
        <div className="fixed bottom-20 left-4 right-4 z-40 md:bottom-4 md:left-auto md:right-6 md:w-80">
          <button
            onClick={() => {
              const active = workouts.find((w) => w.status === "in_progress");
              if (active) router.push(`/workout/${active.id}/live`);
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
  );
}
