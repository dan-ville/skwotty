"use client";

import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Plus,
  Minus,
  X,
  ChevronDown,
  ChevronUp,
  Save,
  CalendarDays,
  Dumbbell,
  Pencil,
} from "lucide-react";
import {
  useTemplates,
  useCoaching,
  api,
  queryKeys,
} from "@/lib/api";
import { WorkoutBuilder } from "@/components/workout/workout-builder";

type ProgramWorkoutDraft = {
  uid: string;
  name: string;
  dayOfWeek: number;
  weekNumber: number;
  order: number;
  sourceWorkoutId: string;
  templateName: string;
};

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export default function NewProgramPage() {
  const router = useRouter();
  const queryClient = useQueryClient();

  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [startDate, setStartDate] = useState("");
  const [weeks, setWeeks] = useState(4);
  const [clientId, setClientId] = useState<string | null>(null);
  const [workouts, setWorkouts] = useState<ProgramWorkoutDraft[]>([]);
  const [expandedWeek, setExpandedWeek] = useState<number>(1);
  const [showTemplatePicker, setShowTemplatePicker] = useState<{
    weekNumber: number;
    dayOfWeek: number;
  } | null>(null);
  const [showWorkoutBuilder, setShowWorkoutBuilder] = useState<{
    weekNumber: number;
    dayOfWeek: number;
    workoutId?: string;
  } | null>(null);

  const { data: templates } = useTemplates();
  const { clients } = useCoaching();

  const createMutation = useMutation({
    mutationFn: () =>
      api.programs.create({
        name,
        description,
        startDate,
        weeks,
        clientId,
        workouts: workouts.map((w) => ({
          name: w.name,
          dayOfWeek: w.dayOfWeek,
          weekNumber: w.weekNumber,
          order: w.order,
          sourceWorkoutId: w.sourceWorkoutId,
        })),
      }),
    onSuccess: (program) => {
      router.push(`/coaching/programs/${program.id}`);
    },
  });

  function addWorkout(weekNumber: number, dayOfWeek: number, template: { id: string; name: string }) {
    const existing = workouts.filter(
      (w) => w.weekNumber === weekNumber && w.dayOfWeek === dayOfWeek
    );
    setWorkouts((prev) => [
      ...prev,
      {
        uid: crypto.randomUUID(),
        name: template.name,
        dayOfWeek,
        weekNumber,
        order: existing.length,
        sourceWorkoutId: template.id,
        templateName: template.name,
      },
    ]);
    setShowTemplatePicker(null);
  }

  function removeWorkout(uid: string) {
    setWorkouts((prev) => prev.filter((w) => w.uid !== uid));
  }

  function getWorkoutsForSlot(weekNumber: number, dayOfWeek: number) {
    return workouts.filter(
      (w) => w.weekNumber === weekNumber && w.dayOfWeek === dayOfWeek
    );
  }

  return (
    <div className="mx-auto max-w-4xl p-4 md:p-6">
      {/* Header */}
      <div className="mb-6 flex items-center gap-3">
        <button
          onClick={() => router.back()}
          className="flex h-10 w-10 items-center justify-center rounded-lg border border-border hover:bg-secondary"
        >
          <ArrowLeft className="h-5 w-5" />
        </button>
        <div>
          <h1 className="text-2xl font-bold">New Program</h1>
          <p className="text-sm text-muted-foreground">
            Build a multi-week training program
          </p>
        </div>
      </div>

      {/* Program Details */}
      <div className="mb-6 space-y-4 rounded-xl border border-border bg-card p-4">
        <div>
          <label className="mb-1 block text-sm font-medium">
            Program Name
          </label>
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. 8-Week Hypertrophy Block"
            className="h-11 w-full rounded-xl border border-border bg-secondary px-4 text-sm placeholder:text-muted-foreground focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
          />
        </div>

        <div>
          <label className="mb-1 block text-sm font-medium">
            Description
          </label>
          <textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Optional description..."
            rows={2}
            className="w-full rounded-xl border border-border bg-secondary px-4 py-3 text-sm placeholder:text-muted-foreground focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
          />
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="mb-1 block text-sm font-medium">
              Start Date
            </label>
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="h-11 w-full rounded-xl border border-border bg-secondary px-4 text-sm focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
            />
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium">Weeks</label>
            <div className="flex h-11 items-center rounded-xl border border-border bg-secondary">
              <button
                type="button"
                onClick={() => setWeeks((w) => Math.max(1, w - 1))}
                disabled={weeks <= 1}
                className="flex h-full w-11 items-center justify-center rounded-l-xl text-muted-foreground transition-colors hover:text-foreground disabled:opacity-30"
              >
                <Minus className="h-4 w-4" />
              </button>
              <span className="flex-1 text-center text-sm font-medium tabular-nums">{weeks}</span>
              <button
                type="button"
                onClick={() => setWeeks((w) => Math.min(52, w + 1))}
                disabled={weeks >= 52}
                className="flex h-full w-11 items-center justify-center rounded-r-xl text-muted-foreground transition-colors hover:text-foreground disabled:opacity-30"
              >
                <Plus className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>

        <div>
          <label className="mb-1 block text-sm font-medium">
            Assign to Client
          </label>
          <select
            value={clientId || ""}
            onChange={(e) => setClientId(e.target.value || null)}
            className="h-11 w-full rounded-xl border border-border bg-secondary px-4 text-sm focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
          >
            <option value="">Unassigned</option>
            {clients.map((c) => (
              <option key={c.client.id} value={c.client.id}>
                {c.client.name || c.client.email}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Week Builder */}
      <div className="mb-6">
        <h2 className="mb-3 text-lg font-semibold">Weekly Schedule</h2>
        <div className="space-y-3">
          {Array.from({ length: weeks }, (_, i) => i + 1).map((weekNum) => {
            const isExpanded = expandedWeek === weekNum;
            const weekWorkoutCount = workouts.filter(
              (w) => w.weekNumber === weekNum
            ).length;

            return (
              <div
                key={weekNum}
                className="rounded-xl border border-border bg-card"
              >
                <button
                  onClick={() =>
                    setExpandedWeek(isExpanded ? -1 : weekNum)
                  }
                  className="flex w-full items-center justify-between p-4"
                >
                  <div className="flex items-center gap-2">
                    <CalendarDays className="h-4 w-4 text-muted-foreground" />
                    <span className="font-medium">Week {weekNum}</span>
                    {weekWorkoutCount > 0 && (
                      <span className="rounded-full bg-primary/10 px-2 py-0.5 text-xs font-medium text-primary">
                        {weekWorkoutCount} workout
                        {weekWorkoutCount !== 1 ? "s" : ""}
                      </span>
                    )}
                  </div>
                  {isExpanded ? (
                    <ChevronUp className="h-4 w-4 text-muted-foreground" />
                  ) : (
                    <ChevronDown className="h-4 w-4 text-muted-foreground" />
                  )}
                </button>

                {isExpanded && (
                  <div className="border-t border-border px-4 pb-4 pt-3">
                    <div className="grid grid-cols-7 gap-2">
                      {DAYS.map((day, dayIdx) => {
                        const slotWorkouts = getWorkoutsForSlot(
                          weekNum,
                          dayIdx
                        );
                        return (
                          <div key={dayIdx} className="min-h-[80px]">
                            <p className="mb-1.5 text-center text-xs font-medium text-muted-foreground">
                              {day}
                            </p>
                            <div className="space-y-1">
                              {slotWorkouts.map((w) => (
                                <div
                                  key={w.uid}
                                  className="group relative rounded-lg bg-primary/10 px-2 py-1.5"
                                >
                                  <p className="truncate text-[11px] font-medium text-primary">
                                    {w.templateName}
                                  </p>
                                  <button
                                    onClick={() => removeWorkout(w.uid)}
                                    className="absolute -right-1 -top-1 hidden h-4 w-4 items-center justify-center rounded-full bg-destructive text-white group-hover:flex"
                                  >
                                    <X className="h-3 w-3" />
                                  </button>
                                </div>
                              ))}
                              <button
                                onClick={() =>
                                  setShowTemplatePicker({
                                    weekNumber: weekNum,
                                    dayOfWeek: dayIdx,
                                  })
                                }
                                className="flex h-8 w-full items-center justify-center rounded-lg border border-dashed border-border text-muted-foreground transition-colors hover:border-primary hover:text-primary"
                              >
                                <Plus className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Template Picker Modal */}
      {showTemplatePicker && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="max-h-[80vh] w-full max-w-md overflow-y-auto rounded-xl border border-border bg-card p-4">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="font-semibold">
                Add Workout — Week {showTemplatePicker.weekNumber},{" "}
                {DAYS[showTemplatePicker.dayOfWeek]}
              </h3>
              <button
                onClick={() => setShowTemplatePicker(null)}
                className="flex h-8 w-8 items-center justify-center rounded-lg hover:bg-secondary"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {templates && templates.length > 0 ? (
              <div className="space-y-2">
                {templates.map((t) => (
                  <div key={t.id} className="flex items-center gap-2">
                    <button
                      onClick={() =>
                        addWorkout(
                          showTemplatePicker.weekNumber,
                          showTemplatePicker.dayOfWeek,
                          t
                        )
                      }
                      className="min-w-0 flex-1 rounded-xl border border-border bg-card p-3 text-left transition-colors hover:border-primary/30 hover:bg-secondary"
                    >
                      <p className="truncate font-medium">{t.name}</p>
                      <p className="mt-0.5 truncate text-xs text-muted-foreground">
                        {t.exercises.map((e) => e.exercise.name).join(", ")}
                      </p>
                    </button>
                    <button
                      onClick={() => {
                        const slot = showTemplatePicker;
                        setShowTemplatePicker(null);
                        setShowWorkoutBuilder({ ...slot, workoutId: t.id });
                      }}
                      className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-primary/10 hover:text-primary"
                      title="Edit before adding"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            ) : (
              <p className="py-4 text-center text-sm text-muted-foreground">
                No templates yet.
              </p>
            )}

            <button
              onClick={() => {
                const slot = showTemplatePicker;
                setShowTemplatePicker(null);
                setShowWorkoutBuilder(slot);
              }}
              className="mt-3 flex h-11 w-full items-center justify-center gap-2 rounded-xl border-2 border-dashed border-primary/30 font-medium text-primary transition-colors hover:border-primary hover:bg-primary/5"
            >
              <Dumbbell className="h-4 w-4" />
              Create New Workout
            </button>
          </div>
        </div>
      )}

      {/* WorkoutBuilder panel — bottom drawer on mobile, right sidebar on desktop */}
      {showWorkoutBuilder && (
        <>
          <div className="fixed inset-0 z-40 bg-black/60 sm:hidden" />
          <div className="fixed inset-x-0 bottom-0 z-50 flex max-h-[90vh] flex-col rounded-t-2xl border-t border-border bg-background sm:inset-y-0 sm:right-0 sm:left-auto sm:max-h-none sm:w-[520px] sm:rounded-none sm:border-l sm:border-t-0 sm:shadow-xl">
            <div className="flex items-center border-b border-border bg-primary/5 px-4 py-2.5">
              <div className="flex items-center gap-2 text-sm">
                <CalendarDays className="h-4 w-4 text-primary" />
                <span className="text-muted-foreground">
                  Adding to{" "}
                  <span className="font-medium text-foreground">
                    Week {showWorkoutBuilder.weekNumber}, {DAYS[showWorkoutBuilder.dayOfWeek]}
                  </span>
                </span>
              </div>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto">
              <WorkoutBuilder
                workoutId={showWorkoutBuilder.workoutId}
                mode="template"
                onSave={(workout) => {
                  addWorkout(showWorkoutBuilder.weekNumber, showWorkoutBuilder.dayOfWeek, workout);
                  queryClient.invalidateQueries({ queryKey: queryKeys.templates.all });
                  setShowWorkoutBuilder(null);
                }}
                onClose={() => setShowWorkoutBuilder(null)}
              />
            </div>
          </div>
        </>
      )}

      {/* Save Button */}
      <div className="sticky bottom-20 md:bottom-4">
        <button
          onClick={() => createMutation.mutate()}
          disabled={
            createMutation.isPending || !name.trim() || !startDate
          }
          className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-primary font-semibold text-primary-foreground shadow-lg shadow-primary/20 transition-colors hover:bg-primary/90 disabled:opacity-50"
        >
          <Save className="h-5 w-5" />
          {createMutation.isPending ? "Creating..." : "Create Program"}
        </button>
        {createMutation.isError && (
          <p className="mt-2 text-center text-sm text-destructive">
            {(createMutation.error as Error).message}
          </p>
        )}
      </div>
    </div>
  );
}
