"use client";

import { use, useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { format, parseISO } from "date-fns";
import {
  ChevronLeft,
  Clock,
  Dumbbell,
  Trophy,
  Weight,
} from "lucide-react";
import { cn, formatDuration, formatWeight, getRpeColor, calculateVolume } from "@/lib/utils";

export default function WorkoutDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const router = useRouter();

  const { data: workout, isLoading } = useQuery({
    queryKey: ["workout", id],
    queryFn: async () => {
      const res = await fetch(`/api/workouts/${id}`);
      if (!res.ok) throw new Error("Failed");
      return res.json();
    },
  });

  // If workout is in progress, redirect to live page
  useEffect(() => {
    if (workout && workout.status === "in_progress") {
      router.replace(`/workout/${id}/live`);
    }
  }, [workout, id, router]);

  if (isLoading || (workout && workout.status === "in_progress")) {
    return (
      <div className="flex h-[50vh] items-center justify-center">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
      </div>
    );
  }

  if (!workout) return null;

  const totalVolume = workout.exercises.reduce(
    (total: number, ex: { sets: { weight: number | null; reps: number | null; completed: boolean }[] }) =>
      total + calculateVolume(ex.sets),
    0
  );

  const totalSets = workout.exercises.reduce(
    (t: number, e: { sets: { completed: boolean }[] }) =>
      t + e.sets.filter((s: { completed: boolean }) => s.completed).length,
    0
  );

  return (
    <div className="mx-auto max-w-3xl p-4 md:p-6">
      <div className="mb-4 flex items-center gap-3">
        <button
          onClick={() => router.push("/dashboard")}
          className="flex h-10 w-10 items-center justify-center rounded-lg hover:bg-secondary"
        >
          <ChevronLeft className="h-5 w-5" />
        </button>
        <div>
          <h1 className="text-xl font-bold">{workout.name}</h1>
          <p className="text-sm text-muted-foreground">
            {format(parseISO(workout.startedAt), "EEEE, MMMM d, yyyy 'at' h:mm a")}
          </p>
        </div>
      </div>

      {/* Summary Stats */}
      <div className="mb-6 grid grid-cols-3 gap-3">
        <div className="rounded-xl bg-card border border-border p-3 text-center">
          <Clock className="mx-auto mb-1 h-5 w-5 text-blue-500" />
          <p className="text-lg font-bold">
            {workout.durationSec ? formatDuration(workout.durationSec) : "—"}
          </p>
          <p className="text-xs text-muted-foreground">Duration</p>
        </div>
        <div className="rounded-xl bg-card border border-border p-3 text-center">
          <Weight className="mx-auto mb-1 h-5 w-5 text-green-500" />
          <p className="text-lg font-bold">
            {totalVolume > 0 ? `${(totalVolume / 1000).toFixed(1)}k` : "—"}
          </p>
          <p className="text-xs text-muted-foreground">Volume (lbs)</p>
        </div>
        <div className="rounded-xl bg-card border border-border p-3 text-center">
          <Dumbbell className="mx-auto mb-1 h-5 w-5 text-purple-500" />
          <p className="text-lg font-bold">{totalSets}</p>
          <p className="text-xs text-muted-foreground">Sets</p>
        </div>
      </div>

      {/* Exercises */}
      <div className="space-y-4">
        {workout.exercises
          .sort((a: { order: number }, b: { order: number }) => a.order - b.order)
          .map(
            (ex: {
              id: string;
              exercise: { name: string; equipment: string };
              sets: SetDisplay[];
              notes: string;
            }) => (
              <div
                key={ex.id}
                className="rounded-xl border border-border bg-card p-4"
              >
                <h3 className="font-semibold">{ex.exercise.name}</h3>
                <p className="text-xs text-muted-foreground capitalize">
                  {ex.exercise.equipment}
                </p>

                <div className="mt-3">
                  <div className="flex gap-4 border-b border-border pb-2 text-xs font-medium text-muted-foreground">
                    <span className="w-10">Set</span>
                    <span className="w-20">Weight</span>
                    <span className="w-12">Reps</span>
                    <span className="w-12">RPE</span>
                  </div>
                  {ex.sets
                    .filter((s: SetDisplay) => s.completed)
                    .map((set: SetDisplay) => (
                      <div
                        key={set.id}
                        className="flex gap-4 border-b border-border/50 py-2 text-sm"
                      >
                        <span className="w-10 text-muted-foreground">
                          {set.setType === "warmup" ? "W" : set.setNumber}
                        </span>
                        <span className="w-20 font-mono font-medium">
                          {set.weight ? formatWeight(set.weight) : "BW"}
                        </span>
                        <span className="w-12 font-mono">{set.reps}</span>
                        <span
                          className={cn(
                            "w-12 font-mono",
                            set.rpe ? getRpeColor(set.rpe) : "text-muted-foreground"
                          )}
                        >
                          {set.rpe ? `@${set.rpe}` : "—"}
                        </span>
                      </div>
                    ))}
                </div>

                {ex.notes && (
                  <p className="mt-2 text-sm text-muted-foreground italic">
                    {ex.notes}
                  </p>
                )}
              </div>
            )
          )}
      </div>
    </div>
  );
}

type SetDisplay = {
  id: string;
  setNumber: number;
  setType: string;
  weight: number | null;
  reps: number | null;
  rpe: number | null;
  completed: boolean;
};
