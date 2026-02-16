"use client";

import { use, useState, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  CalendarDays,
  Play,
  Check,
  Users,
  Plus,
  X,
  Save,
  ChevronDown,
  ChevronUp,
  Pencil,
  Search,
  Trash2,
} from "lucide-react";
import { format, parseISO } from "date-fns";
import { cn } from "@/lib/utils";

type Exercise = {
  id: string;
  name: string;
  category: string;
  equipment: string;
};

type ProgramWorkout = {
  id: string;
  name: string;
  dayOfWeek: number;
  weekNumber: number;
  order: number;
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
  coachId: string;
  coach: { id: string; name: string | null; email: string };
  client: { id: string; name: string | null; email: string } | null;
  workouts: ProgramWorkout[];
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

type WorkoutDraft = {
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

export default function ProgramDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const router = useRouter();
  const queryClient = useQueryClient();

  const [editing, setEditing] = useState(false);

  // Edit form state
  const [editName, setEditName] = useState("");
  const [editDescription, setEditDescription] = useState("");
  const [editStartDate, setEditStartDate] = useState("");
  const [editWeeks, setEditWeeks] = useState(4);
  const [editClientId, setEditClientId] = useState<string | null>(null);
  const [editWorkouts, setEditWorkouts] = useState<WorkoutDraft[]>([]);
  const [expandedWeek, setExpandedWeek] = useState<number>(1);
  const [showTemplatePicker, setShowTemplatePicker] = useState<{
    weekNumber: number;
    dayOfWeek: number;
  } | null>(null);

  // Inline template creation state
  const [pickerTab, setPickerTab] = useState<"existing" | "new">("existing");
  const [newTemplateName, setNewTemplateName] = useState("");
  const [newTemplateExercises, setNewTemplateExercises] = useState<NewTemplateExercise[]>([]);
  const [exerciseSearchQuery, setExerciseSearchQuery] = useState("");
  const [showExerciseSearch, setShowExerciseSearch] = useState(false);

  const { data: program, isLoading } = useQuery<Program>({
    queryKey: ["programs", id],
    queryFn: async () => {
      const res = await fetch(`/api/programs/${id}`);
      if (!res.ok) throw new Error("Failed to fetch");
      return res.json();
    },
  });

  const { data: templates = [] } = useQuery<Template[]>({
    queryKey: ["templates"],
    queryFn: async () => {
      const res = await fetch("/api/templates");
      if (!res.ok) throw new Error("Failed to fetch");
      return res.json();
    },
    enabled: editing,
  });

  const { data: clients = [] } = useQuery<Client[]>({
    queryKey: ["coaching", "clients"],
    queryFn: async () => {
      const res = await fetch("/api/coaching/clients");
      if (!res.ok) throw new Error("Failed to fetch");
      return res.json();
    },
    enabled: editing,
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

  const activateMutation = useMutation({
    mutationFn: async () => {
      const res = await fetch(`/api/programs/${id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "active" }),
      });
      if (!res.ok) throw new Error("Failed");
      return res.json();
    },
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: ["programs", id] }),
  });

  const updateMutation = useMutation({
    mutationFn: async () => {
      const res = await fetch(`/api/programs/${id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: editName,
          description: editDescription,
          startDate: editStartDate,
          weeks: editWeeks,
          clientId: editClientId,
          workouts: editWorkouts.map((w) => ({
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
        throw new Error(data.error || "Failed to update");
      }
      return res.json();
    },
    onSuccess: () => {
      setEditing(false);
      queryClient.invalidateQueries({ queryKey: ["programs", id] });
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

  function enterEditMode() {
    if (!program) return;
    setEditName(program.name);
    setEditDescription(program.description);
    setEditStartDate(program.startDate.split("T")[0]);
    setEditWeeks(program.weeks);
    setEditClientId(program.client?.id || null);
    setEditWorkouts(
      program.workouts.map((w) => ({
        uid: crypto.randomUUID(),
        name: w.name,
        dayOfWeek: w.dayOfWeek,
        weekNumber: w.weekNumber,
        order: w.order,
        templateId: w.template.id,
        templateName: w.template.name,
      }))
    );
    setExpandedWeek(1);
    setEditing(true);
  }

  function addWorkout(weekNumber: number, dayOfWeek: number, template: Template) {
    const existing = editWorkouts.filter(
      (w) => w.weekNumber === weekNumber && w.dayOfWeek === dayOfWeek
    );
    setEditWorkouts((prev) => [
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
    setEditWorkouts((prev) => prev.filter((w) => w.uid !== uid));
  }

  function getEditWorkoutsForSlot(weekNumber: number, dayOfWeek: number) {
    return editWorkouts.filter(
      (w) => w.weekNumber === weekNumber && w.dayOfWeek === dayOfWeek
    );
  }

  // Reset inline template state when modal closes
  useEffect(() => {
    if (!showTemplatePicker) {
      resetNewTemplateState();
    }
  }, [showTemplatePicker]);

  if (isLoading) {
    return (
      <div className="flex justify-center py-20">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
      </div>
    );
  }

  if (!program) {
    return (
      <div className="mx-auto max-w-4xl p-4 md:p-6">
        <p className="text-muted-foreground">Program not found.</p>
      </div>
    );
  }

  // Group workouts by week for read-only view
  const weekGroups = new Map<number, ProgramWorkout[]>();
  program.workouts.forEach((w) => {
    const list = weekGroups.get(w.weekNumber) || [];
    list.push(w);
    weekGroups.set(w.weekNumber, list);
  });

  // ── EDIT MODE ──
  if (editing) {
    return (
      <div className="mx-auto max-w-4xl p-4 md:p-6">
        {/* Header */}
        <div className="mb-6 flex items-center gap-3">
          <button
            onClick={() => setEditing(false)}
            className="flex h-10 w-10 items-center justify-center rounded-lg border border-border hover:bg-secondary"
          >
            <ArrowLeft className="h-5 w-5" />
          </button>
          <div>
            <h1 className="text-2xl font-bold">Edit Program</h1>
            <p className="text-sm text-muted-foreground">
              Modify program details and schedule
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
              value={editName}
              onChange={(e) => setEditName(e.target.value)}
              placeholder="e.g. 8-Week Hypertrophy Block"
              className="h-11 w-full rounded-xl border border-border bg-secondary px-4 text-sm placeholder:text-muted-foreground focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
            />
          </div>

          <div>
            <label className="mb-1 block text-sm font-medium">
              Description
            </label>
            <textarea
              value={editDescription}
              onChange={(e) => setEditDescription(e.target.value)}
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
                value={editStartDate}
                onChange={(e) => setEditStartDate(e.target.value)}
                className="h-11 w-full rounded-xl border border-border bg-secondary px-4 text-sm focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
              />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium">Weeks</label>
              <input
                type="number"
                min={1}
                max={52}
                value={editWeeks}
                onChange={(e) => setEditWeeks(Number(e.target.value))}
                className="h-11 w-full rounded-xl border border-border bg-secondary px-4 text-sm focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-sm font-medium">
              Assign to Client
            </label>
            <select
              value={editClientId || ""}
              onChange={(e) => setEditClientId(e.target.value || null)}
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
            {Array.from({ length: editWeeks }, (_, i) => i + 1).map((weekNum) => {
              const isExpanded = expandedWeek === weekNum;
              const weekWorkoutCount = editWorkouts.filter(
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
                          const slotWorkouts = getEditWorkoutsForSlot(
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

        {/* Save / Cancel */}
        <div className="sticky bottom-20 flex gap-3 md:bottom-4">
          <button
            onClick={() => setEditing(false)}
            className="flex h-12 flex-1 items-center justify-center rounded-xl border border-border font-semibold transition-colors hover:bg-secondary"
          >
            Cancel
          </button>
          <button
            onClick={() => updateMutation.mutate()}
            disabled={
              updateMutation.isPending || !editName.trim() || !editStartDate
            }
            className="flex h-12 flex-[2] items-center justify-center gap-2 rounded-xl bg-primary font-semibold text-primary-foreground shadow-lg shadow-primary/20 transition-colors hover:bg-primary/90 disabled:opacity-50"
          >
            <Save className="h-5 w-5" />
            {updateMutation.isPending ? "Saving..." : "Save Changes"}
          </button>
        </div>
        {updateMutation.isError && (
          <p className="mt-2 text-center text-sm text-destructive">
            {(updateMutation.error as Error).message}
          </p>
        )}
      </div>
    );
  }

  // ── READ-ONLY VIEW ──
  return (
    <div className="mx-auto max-w-4xl p-4 md:p-6">
      {/* Header */}
      <div className="mb-6">
        <div className="mb-3 flex items-center gap-3">
          <button
            onClick={() => router.push("/coaching")}
            className="flex h-10 w-10 items-center justify-center rounded-lg border border-border hover:bg-secondary"
          >
            <ArrowLeft className="h-5 w-5" />
          </button>
          <div className="flex-1">
            <div className="flex items-center gap-2">
              <h1 className="text-2xl font-bold">{program.name}</h1>
              <span
                className={cn(
                  "rounded-full px-2 py-0.5 text-[10px] font-medium uppercase",
                  program.status === "active" &&
                    "bg-green-500/10 text-green-500",
                  program.status === "draft" &&
                    "bg-yellow-500/10 text-yellow-500",
                  program.status === "completed" &&
                    "bg-muted text-muted-foreground"
                )}
              >
                {program.status}
              </span>
            </div>
            {program.description && (
              <p className="mt-0.5 text-sm text-muted-foreground">
                {program.description}
              </p>
            )}
          </div>
          <button
            onClick={enterEditMode}
            className="flex h-10 items-center gap-2 rounded-xl border border-border px-3 text-sm font-medium transition-colors hover:bg-secondary"
          >
            <Pencil className="h-4 w-4" />
            Edit
          </button>
        </div>

        <div className="flex flex-wrap gap-3 text-sm text-muted-foreground">
          <span className="flex items-center gap-1">
            <CalendarDays className="h-4 w-4" />
            {program.weeks} weeks starting{" "}
            {format(parseISO(program.startDate), "MMM d, yyyy")}
          </span>
          <span className="flex items-center gap-1">
            <Users className="h-4 w-4" />
            Coach: {program.coach.name || program.coach.email}
          </span>
          {program.client ? (
            <span className="flex items-center gap-1">
              Client: {program.client.name || program.client.email}
            </span>
          ) : (
            <span className="flex items-center gap-1 text-yellow-500">
              Unassigned
            </span>
          )}
        </div>

        <div className="mt-3 flex gap-2">
          {program.status === "draft" && (
            <button
              onClick={() => activateMutation.mutate()}
              disabled={activateMutation.isPending}
              className="flex h-10 items-center gap-2 rounded-xl bg-green-600 px-4 text-sm font-medium text-white hover:bg-green-700 disabled:opacity-50"
            >
              <Play className="h-4 w-4" />
              {activateMutation.isPending ? "Activating..." : "Activate Program"}
            </button>
          )}
        </div>
      </div>

      {/* Weekly Schedule */}
      <div className="space-y-4">
        {Array.from({ length: program.weeks }, (_, i) => i + 1).map(
          (weekNum) => {
            const weekWorkouts = weekGroups.get(weekNum) || [];
            return (
              <div
                key={weekNum}
                className="rounded-xl border border-border bg-card p-4"
              >
                <h3 className="mb-3 font-semibold">Week {weekNum}</h3>
                <div className="grid grid-cols-7 gap-2">
                  {DAYS.map((day, dayIdx) => {
                    const dayWorkouts = weekWorkouts.filter(
                      (w) => w.dayOfWeek === dayIdx
                    );
                    return (
                      <div key={dayIdx} className="min-h-[60px]">
                        <p className="mb-1.5 text-center text-xs font-medium text-muted-foreground">
                          {day}
                        </p>
                        <div className="space-y-1">
                          {dayWorkouts.map((w) => {
                            const hasCompleted = w.linkedWorkouts.some(
                              (lw) => lw.status === "completed"
                            );
                            return (
                              <div
                                key={w.id}
                                className={cn(
                                  "rounded-lg px-2 py-1.5",
                                  hasCompleted
                                    ? "bg-green-500/10"
                                    : "bg-primary/10"
                                )}
                              >
                                <div className="flex items-center gap-1">
                                  {hasCompleted && (
                                    <Check className="h-3 w-3 text-green-500" />
                                  )}
                                  <p
                                    className={cn(
                                      "truncate text-[11px] font-medium",
                                      hasCompleted
                                        ? "text-green-500"
                                        : "text-primary"
                                    )}
                                  >
                                    {w.name}
                                  </p>
                                </div>
                              </div>
                            );
                          })}
                          {dayWorkouts.length === 0 && (
                            <div className="flex h-8 items-center justify-center text-[10px] text-muted-foreground/30">
                              Rest
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          }
        )}
      </div>
    </div>
  );
}
