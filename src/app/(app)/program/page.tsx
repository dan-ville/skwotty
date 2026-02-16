"use client";

import { useState, useMemo } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import {
  ChevronLeft,
  ChevronRight,
  CalendarDays,
  Play,
  Check,
  Dumbbell,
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
  };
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

  // Find the active program assigned to this user as client
  const activeProgram = programs.find((p) => p.status === "active");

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

  if (!activeProgram) {
    return (
      <div className="mx-auto max-w-4xl p-4 md:p-6">
        <div className="flex flex-col items-center py-16 text-center">
          <CalendarDays className="mb-4 h-12 w-12 text-muted-foreground/30" />
          <h1 className="text-2xl font-bold">My Program</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            No active program assigned to you yet. Ask your coach to create and
            activate a program for you.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-4xl p-4 md:p-6">
      {/* Header */}
      <div className="mb-6">
        <h1 className="text-2xl font-bold">{activeProgram.name}</h1>
        <p className="text-sm text-muted-foreground">
          Coach: {activeProgram.coach.name || activeProgram.coach.email} — Week{" "}
          {programWeekNumber} of {activeProgram.weeks}
        </p>
      </div>

      {/* Week Navigation */}
      <div className="mb-4 flex items-center justify-between">
        <button
          onClick={() => setCurrentWeekStart(subWeeks(currentWeekStart, 1))}
          className="flex h-10 w-10 items-center justify-center rounded-lg border border-border hover:bg-secondary"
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
          className="flex h-10 w-10 items-center justify-center rounded-lg border border-border hover:bg-secondary"
        >
          <ChevronRight className="h-5 w-5" />
        </button>
      </div>

      {/* Weekly Calendar */}
      <div className="space-y-3">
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
                              {w.template.exercises
                                .slice(0, 5)
                                .map((e, i) => (
                                  <span
                                    key={i}
                                    className="rounded-lg bg-secondary px-2 py-0.5 text-[11px] font-medium text-secondary-foreground"
                                  >
                                    {e.exercise.name}
                                  </span>
                                ))}
                              {w.template.exercises.length > 5 && (
                                <span className="rounded-lg bg-secondary px-2 py-0.5 text-[11px] text-muted-foreground">
                                  +{w.template.exercises.length - 5} more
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
    </div>
  );
}
