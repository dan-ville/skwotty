"use client";

import { useState, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Plus,
  X,
  ChevronDown,
  ChevronUp,
  Save,
  CalendarDays,
  Search,
  Trash2,
} from "lucide-react";
import { cn } from "@/lib/utils";

type Exercise = {
  id: string;
  name: string;
  category: string;
  equipment: string;
};

type Template = {
  id: string;
  name: string;
  exercises: {
    exercise: { name: string };
  }[];
};

type Client = {
  id: string;
  client: { id: string; name: string | null; email: string };
};

type ProgramWorkoutDraft = {
  uid: string;
  name: string;
  dayOfWeek: number;
  weekNumber: number;
  order: number;
  templateId: string;
  templateName: string;
};

type NewTemplateExercise = {
  uid: string;
  exerciseId: string;
  name: string;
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

  // New template creation state
  const [pickerTab, setPickerTab] = useState<"existing" | "new">("existing");
  const [newTemplateName, setNewTemplateName] = useState("");
  const [newTemplateExercises, setNewTemplateExercises] = useState<NewTemplateExercise[]>([]);
  const [exerciseSearchQuery, setExerciseSearchQuery] = useState("");
  const [showExerciseSearch, setShowExerciseSearch] = useState(false);

  const { data: templates = [] } = useQuery<Template[]>({
    queryKey: ["templates"],
    queryFn: async () => {
      const res = await fetch("/api/templates");
      if (!res.ok) throw new Error("Failed to fetch");
      return res.json();
    },
  });

  const { data: clients = [] } = useQuery<Client[]>({
    queryKey: ["coaching", "clients"],
    queryFn: async () => {
      const res = await fetch("/api/coaching/clients");
      if (!res.ok) throw new Error("Failed to fetch");
      return res.json();
    },
  });

  const { data: searchResults = [] } = useQuery<Exercise[]>({
    queryKey: ["exercises", "search", exerciseSearchQuery],
    queryFn: async () => {
      const res = await fetch(
        `/api/exercises?search=${encodeURIComponent(exerciseSearchQuery)}`
      );
      if (!res.ok) throw new Error("Failed to fetch");
      return res.json();
    },
    enabled: exerciseSearchQuery.length >= 2,
  });

  const createMutation = useMutation({
    mutationFn: async () => {
      const res = await fetch("/api/programs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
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
            templateId: w.templateId,
          })),
        }),
      });
      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || "Failed to create");
      }
      return res.json();
    },
    onSuccess: (program) => {
      router.push(`/coaching/programs/${program.id}`);
    },
  });

  const createTemplateMutation = useMutation({
    mutationFn: async () => {
      const res = await fetch("/api/templates", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: newTemplateName,
          exercises: newTemplateExercises.map((ex, i) => ({
            exerciseId: ex.exerciseId,
            order: i,
            targetSets: 3,
          })),
        }),
      });
      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || "Failed to create template");
      }
      return res.json();
    },
    onSuccess: (template) => {
      if (showTemplatePicker) {
        addWorkout(showTemplatePicker.weekNumber, showTemplatePicker.dayOfWeek, {
          id: template.id,
          name: template.name,
          exercises: template.exercises,
        });
      }
      queryClient.invalidateQueries({ queryKey: ["templates"] });
      resetNewTemplateState();
    },
  });

  function resetNewTemplateState() {
    setNewTemplateName("");
    setNewTemplateExercises([]);
    setExerciseSearchQuery("");
    setShowExerciseSearch(false);
    setPickerTab("existing");
  }

  function addWorkout(weekNumber: number, dayOfWeek: number, template: Template) {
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
        templateId: template.id,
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

  // Reset new template state when modal closes
  useEffect(() => {
    if (!showTemplatePicker) {
      resetNewTemplateState();
    }
  }, [showTemplatePicker]);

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
            <input
              type="number"
              min={1}
              max={52}
              value={weeks}
              onChange={(e) => setWeeks(Number(e.target.value))}
              className="h-11 w-full rounded-xl border border-border bg-secondary px-4 text-sm focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
            />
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

            {/* Tabs */}
            <div className="mb-4 flex gap-1 rounded-xl bg-secondary p-1">
              <button
                onClick={() => setPickerTab("existing")}
                className={cn(
                  "flex flex-1 items-center justify-center rounded-lg py-2 text-sm font-medium transition-colors",
                  pickerTab === "existing"
                    ? "bg-card text-foreground shadow"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                From Template
              </button>
              <button
                onClick={() => setPickerTab("new")}
                className={cn(
                  "flex flex-1 items-center justify-center rounded-lg py-2 text-sm font-medium transition-colors",
                  pickerTab === "new"
                    ? "bg-card text-foreground shadow"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                Create New
              </button>
            </div>

            {/* Tab 1: From Template */}
            {pickerTab === "existing" && (
              <>
                {templates.length === 0 ? (
                  <p className="py-8 text-center text-sm text-muted-foreground">
                    No templates found. Use &quot;Create New&quot; to build one.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {templates.map((t) => (
                      <button
                        key={t.id}
                        onClick={() =>
                          addWorkout(
                            showTemplatePicker.weekNumber,
                            showTemplatePicker.dayOfWeek,
                            t
                          )
                        }
                        className="w-full rounded-xl border border-border bg-card p-3 text-left transition-colors hover:border-primary/30 hover:bg-secondary"
                      >
                        <p className="font-medium">{t.name}</p>
                        <p className="mt-0.5 truncate text-xs text-muted-foreground">
                          {t.exercises.map((e) => e.exercise.name).join(", ")}
                        </p>
                      </button>
                    ))}
                  </div>
                )}
              </>
            )}

            {/* Tab 2: Create New */}
            {pickerTab === "new" && (
              <div className="space-y-4">
                <div>
                  <label className="mb-1 block text-sm font-medium">
                    Template Name
                  </label>
                  <input
                    type="text"
                    value={newTemplateName}
                    onChange={(e) => setNewTemplateName(e.target.value)}
                    placeholder="e.g. Upper Body A"
                    className="h-11 w-full rounded-xl border border-border bg-secondary px-4 text-sm placeholder:text-muted-foreground focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
                  />
                </div>

                {/* Exercise search */}
                <div>
                  <label className="mb-1 block text-sm font-medium">
                    Exercises
                  </label>
                  <div className="relative">
                    <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                    <input
                      type="text"
                      value={exerciseSearchQuery}
                      onChange={(e) => {
                        setExerciseSearchQuery(e.target.value);
                        setShowExerciseSearch(true);
                      }}
                      onFocus={() => setShowExerciseSearch(true)}
                      placeholder="Search exercises..."
                      className="h-11 w-full rounded-xl border border-border bg-secondary pl-10 pr-4 text-sm placeholder:text-muted-foreground focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
                    />
                  </div>

                  {/* Search results dropdown */}
                  {showExerciseSearch && exerciseSearchQuery.length >= 2 && searchResults.length > 0 && (
                    <div className="mt-1 max-h-40 overflow-y-auto rounded-xl border border-border bg-card">
                      {searchResults
                        .filter(
                          (ex) =>
                            !newTemplateExercises.some(
                              (te) => te.exerciseId === ex.id
                            )
                        )
                        .map((ex) => (
                          <button
                            key={ex.id}
                            onClick={() => {
                              setNewTemplateExercises((prev) => [
                                ...prev,
                                {
                                  uid: crypto.randomUUID(),
                                  exerciseId: ex.id,
                                  name: ex.name,
                                },
                              ]);
                              setExerciseSearchQuery("");
                              setShowExerciseSearch(false);
                            }}
                            className="flex w-full items-center justify-between px-3 py-2 text-left text-sm hover:bg-secondary"
                          >
                            <span>{ex.name}</span>
                            <span className="text-xs text-muted-foreground">
                              {ex.equipment}
                            </span>
                          </button>
                        ))}
                    </div>
                  )}
                </div>

                {/* Added exercises list */}
                {newTemplateExercises.length > 0 && (
                  <div className="space-y-1.5">
                    {newTemplateExercises.map((ex, i) => (
                      <div
                        key={ex.uid}
                        className="flex items-center justify-between rounded-lg bg-secondary px-3 py-2"
                      >
                        <div className="flex items-center gap-2">
                          <span className="flex h-5 w-5 items-center justify-center rounded-full bg-primary/10 text-[10px] font-bold text-primary">
                            {i + 1}
                          </span>
                          <span className="text-sm font-medium">{ex.name}</span>
                        </div>
                        <button
                          onClick={() =>
                            setNewTemplateExercises((prev) =>
                              prev.filter((e) => e.uid !== ex.uid)
                            )
                          }
                          className="flex h-6 w-6 items-center justify-center rounded text-muted-foreground hover:text-destructive"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))}
                    <p className="text-xs text-muted-foreground">
                      Each exercise gets 3 working sets by default
                    </p>
                  </div>
                )}

                <button
                  onClick={() => createTemplateMutation.mutate()}
                  disabled={
                    createTemplateMutation.isPending ||
                    !newTemplateName.trim() ||
                    newTemplateExercises.length === 0
                  }
                  className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-primary font-medium text-primary-foreground transition-colors hover:bg-primary/90 disabled:opacity-50"
                >
                  <Save className="h-4 w-4" />
                  {createTemplateMutation.isPending
                    ? "Saving..."
                    : "Save & Add to Day"}
                </button>
                {createTemplateMutation.isError && (
                  <p className="text-center text-sm text-destructive">
                    {(createTemplateMutation.error as Error).message}
                  </p>
                )}
              </div>
            )}
          </div>
        </div>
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
