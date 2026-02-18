"use client";

import { useState, useMemo } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  ChevronLeft,
  ChevronRight,
  CalendarDays,
  Play,
  Check,
  Dumbbell,
  Plus,
  Pencil,
} from "lucide-react";
import {
  addWeeks,
  subWeeks,
  startOfWeek,
  addDays,
  format,
  isSameDay,
  parseISO,
  differenceInWeeks,
} from "date-fns";
import { cn } from "@/lib/utils";

type ProgramWorkout = {
  id: string;
  name: string;
  dayOfWeek: number;
  weekNumber: number;
  template: {
    id: string;
    name: string;
    exercises: {
      exercise: { name: string; equipment: string };
    }[];
  } | null;
  sourceWorkout: {
    id: string;
    name: string;
    exercises: {
      exercise: { name: string; equipment?: string };
    }[];
  } | null;
  linkedWorkouts: {
    id: string;
    status: string;
    startedAt: string;
    completedAt: string | null;
  }[];
};

type Program = {
  id: string;
  name: string;
  description: string;
  startDate: string;
  weeks: number;
  status: string;
  coach: { id: string; name: string | null; email: string };
  workouts: ProgramWorkout[];
};

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export default function ProgramCalendarPage() {
  const router = useRouter();
  const [currentWeekStart, setCurrentWeekStart] = useState(() =>
    startOfWeek(new Date())
  );

  const { data: programs = [], isLoading } = useQuery<Program[]>({
    queryKey: ["programs"],
    queryFn: async () => {
      const res = await fetch("/api/programs");
      if (!res.ok) throw new Error("Failed to fetch");
      return res.json();
    },
  });

  // Find the active program
  const activeProgram = programs.find((p) => p.status === "active");
  const otherPrograms = programs.filter((p) => p.id !== activeProgram?.id);

  const startWorkoutMutation = useMutation({
    mutationFn: async ({
      programId,
      programWorkoutId,
    }: {
      programId: string;
      programWorkoutId: string;
    }) => {
      const res = await fetch(`/api/programs/${programId}/start-workout`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ programWorkoutId }),
      });
      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || "Failed to start");
      }
      return res.json();
    },
    onSuccess: (workout) => {
      router.push(`/workout/${workout.id}/live`);
    },
  });

  // Calculate which program week we're in
  const programWeekNumber = useMemo(() => {
    if (!activeProgram) return 1;
    const programStart = startOfWeek(parseISO(activeProgram.startDate));
    const diff = differenceInWeeks(currentWeekStart, programStart) + 1;
    return Math.max(1, Math.min(diff, activeProgram.weeks));
  }, [activeProgram, currentWeekStart]);

  // Get workouts for current week
  const currentWeekWorkouts = useMemo(() => {
    if (!activeProgram) return [];
    return activeProgram.workouts.filter(
      (w) => w.weekNumber === programWeekNumber
    );
  }, [activeProgram, programWeekNumber]);

  // Generate week days
  const weekDays = Array.from({ length: 7 }, (_, i) =>
    addDays(currentWeekStart, i)
  );

  if (isLoading) {
    return (
      <div className="flex justify-center py-20">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
      </div>
    );
  }

  if (programs.length === 0) {
    return (
      <div className="mx-auto max-w-4xl p-4 md:p-6">
        <div className="flex flex-col items-center py-16 text-center">
          <CalendarDays className="mb-4 h-12 w-12 text-muted-foreground/30" />
          <h1 className="text-2xl font-bold">My Programs</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Create a multi-week training program to plan your workouts.
          </p>
          <Link
            href="/program/new"
            className="mt-6 flex h-11 items-center gap-2 rounded-xl bg-primary px-5 font-medium text-primary-foreground hover:bg-primary/90"
          >
            <Plus className="h-4 w-4" />
            Create Program
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-4xl p-4 md:p-6">
      {/* Header */}
      <div className="mb-6 flex items-center justify-between">
        <h1 className="text-2xl font-bold">My Programs</h1>
        <Link
          href="/program/new"
          className="flex h-10 items-center gap-2 rounded-xl bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary/90"
        >
          <Plus className="h-4 w-4" />
          New Program
        </Link>
      </div>

      {/* Active Program Calendar */}
      {activeProgram && (
        <>
          <div className="mb-4 flex items-start justify-between">
            <div>
              <Link
                href={`/program/${activeProgram.id}`}
                className="text-lg font-semibold hover:text-primary"
              >
                {activeProgram.name}
              </Link>
              <p className="text-sm text-muted-foreground">
                Week {programWeekNumber} of {activeProgram.weeks}
              </p>
            </div>
            <Link
              href={`/program/${activeProgram.id}?edit=true`}
              className="flex h-9 items-center gap-1.5 rounded-xl border border-border px-3 text-sm font-medium text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
            >
              <Pencil className="h-3.5 w-3.5" />
              Edit
            </Link>
          </div>

          {/* Week Navigation */}
          <div className="mb-4 flex items-center justify-between">
            <button
              onClick={() => setCurrentWeekStart(subWeeks(currentWeekStart, 1))}
              disabled={programWeekNumber <= 1}
              className="flex h-10 w-10 items-center justify-center rounded-lg border border-border hover:bg-secondary disabled:opacity-30 disabled:hover:bg-transparent"
            >
              <ChevronLeft className="h-5 w-5" />
            </button>
            <div className="text-center">
              <p className="font-semibold">Week {programWeekNumber}</p>
              <p className="text-xs text-muted-foreground">
                {format(weekDays[0], "MMM d")} — {format(weekDays[6], "MMM d")}
              </p>
            </div>
            <button
              onClick={() => setCurrentWeekStart(addWeeks(currentWeekStart, 1))}
              disabled={programWeekNumber >= activeProgram.weeks}
              className="flex h-10 w-10 items-center justify-center rounded-lg border border-border hover:bg-secondary disabled:opacity-30 disabled:hover:bg-transparent"
            >
              <ChevronRight className="h-5 w-5" />
            </button>
          </div>

          {/* Weekly Calendar */}
          <div className="mb-8 space-y-3">
            {weekDays.map((day, dayIdx) => {
              const dayWorkouts = currentWeekWorkouts.filter(
                (w) => w.dayOfWeek === dayIdx
              );
              const isToday = isSameDay(day, new Date());

              return (
                <div
                  key={dayIdx}
                  className={cn(
                    "rounded-xl border bg-card p-4",
                    isToday ? "border-primary/50" : "border-border"
                  )}
                >
                  <div className="mb-2 flex items-center gap-2">
                    <span
                      className={cn(
                        "text-sm font-semibold",
                        isToday && "text-primary"
                      )}
                    >
                      {DAYS[dayIdx]}
                    </span>
                    <span className="text-xs text-muted-foreground">
                      {format(day, "MMM d")}
                    </span>
                    {isToday && (
                      <span className="rounded-full bg-primary px-2 py-0.5 text-[10px] font-medium text-primary-foreground">
                        Today
                      </span>
                    )}
                  </div>

                  {dayWorkouts.length === 0 ? (
                    <p className="text-sm text-muted-foreground/50">Rest Day</p>
                  ) : (
                    <div className="space-y-2">
                      {dayWorkouts.map((w) => {
                        const completed = w.linkedWorkouts.some(
                          (lw) => lw.status === "completed"
                        );
                        const inProgress = w.linkedWorkouts.some(
                          (lw) => lw.status === "in_progress"
                        );

                        return (
                          <div
                            key={w.id}
                            className={cn(
                              "rounded-xl border p-4",
                              completed
                                ? "border-green-500/30 bg-green-500/5"
                                : "border-border"
                            )}
                          >
                            <div className="flex items-start justify-between">
                              <div className="flex-1">
                                <div className="flex items-center gap-2">
                                  {completed ? (
                                    <Check className="h-4 w-4 text-green-500" />
                                  ) : (
                                    <Dumbbell className="h-4 w-4 text-primary" />
                                  )}
                                  <h3
                                    className={cn(
                                      "font-semibold",
                                      completed && "text-green-500"
                                    )}
                                  >
                                    {w.name}
                                  </h3>
                                </div>
                                <div className="mt-1.5 flex flex-wrap gap-1.5">
                                  {(w.sourceWorkout ?? w.template)?.exercises
                                    .slice(0, 5)
                                    .map((e, i) => (
                                      <span
                                        key={i}
                                        className="rounded-lg bg-secondary px-2 py-0.5 text-[11px] font-medium text-secondary-foreground"
                                      >
                                        {e.exercise.name}
                                      </span>
                                    ))}
                                  {((w.sourceWorkout ?? w.template)?.exercises.length ?? 0) > 5 && (
                                    <span className="rounded-lg bg-secondary px-2 py-0.5 text-[11px] text-muted-foreground">
                                      +{((w.sourceWorkout ?? w.template)?.exercises.length ?? 0) - 5} more
                                    </span>
                                  )}
                                </div>
                              </div>
                              {!completed && (
                                <button
                                  onClick={() =>
                                    inProgress
                                      ? router.push(
                                          `/workout/${w.linkedWorkouts.find((lw) => lw.status === "in_progress")!.id}/live`
                                        )
                                      : startWorkoutMutation.mutate({
                                          programId: activeProgram.id,
                                          programWorkoutId: w.id,
                                        })
                                  }
                                  disabled={startWorkoutMutation.isPending}
                                  className="ml-3 flex h-10 items-center gap-2 rounded-xl bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary/90 disabled:opacity-50"
                                >
                                  <Play className="h-4 w-4" />
                                  {inProgress ? "Continue" : "Start"}
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </>
      )}

      {/* Other Programs List */}
      {otherPrograms.length > 0 && (
        <div>
          <h2 className="mb-3 text-lg font-semibold">
            {activeProgram ? "Other Programs" : "All Programs"}
          </h2>
          <div className="space-y-3">
            {otherPrograms.map((p) => (
              <Link
                key={p.id}
                href={`/program/${p.id}`}
                className="block rounded-xl border border-border bg-card p-4 transition-colors hover:border-primary/30 hover:bg-secondary"
              >
                <div className="flex items-center justify-between">
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="font-semibold">{p.name}</h3>
                      <span
                        className={cn(
                          "rounded-full px-2 py-0.5 text-[10px] font-medium uppercase",
                          p.status === "active" &&
                            "bg-green-500/10 text-green-500",
                          p.status === "draft" &&
                            "bg-yellow-500/10 text-yellow-500",
                          p.status === "completed" &&
                            "bg-muted text-muted-foreground"
                        )}
                      >
                        {p.status}
                      </span>
                    </div>
                    <p className="mt-0.5 text-sm text-muted-foreground">
                      {p.weeks} weeks — {format(parseISO(p.startDate), "MMM d, yyyy")}
                    </p>
                  </div>
                  <ChevronRight className="h-5 w-5 text-muted-foreground" />
                </div>
              </Link>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
