"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  Search,
  Plus,
  Filter,
  Dumbbell,
  ChevronRight,
} from "lucide-react";
import { cn, getMuscleGroups } from "@/lib/utils";
import { CreateExerciseModal } from "@/components/exercises/create-exercise-modal";

type Exercise = {
  id: string;
  name: string;
  category: string;
  primaryMuscles: string;
  secondaryMuscles: string;
  equipment: string;
  instructions: string;
  isCustom: boolean;
  isBodyweight: boolean;
};

export default function ExercisesPage() {
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [muscleFilter, setMuscleFilter] = useState("");
  const [showCreate, setShowCreate] = useState(false);
  const [showFilters, setShowFilters] = useState(false);

  const { data: exercises = [], isLoading } = useQuery<Exercise[]>({
    queryKey: ["exercises", search, categoryFilter, muscleFilter],
    queryFn: async () => {
      const params = new URLSearchParams();
      if (search) params.set("search", search);
      if (categoryFilter) params.set("category", categoryFilter);
      if (muscleFilter) params.set("muscle", muscleFilter);
      const res = await fetch(`/api/exercises?${params}`);
      if (!res.ok) throw new Error("Failed to fetch");
      return res.json();
    },
  });

  const muscleGroups = getMuscleGroups();

  return (
    <div className="mx-auto max-w-4xl p-4 md:p-6">
      <div className="mb-6 flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">Exercises</h1>
          <p className="text-sm text-muted-foreground">
            Browse or create custom exercises
          </p>
        </div>
        <button
          onClick={() => setShowCreate(true)}
          className="flex h-11 items-center gap-2 rounded-xl bg-primary px-4 font-medium text-primary-foreground transition-colors hover:bg-primary/90"
        >
          <Plus className="h-5 w-5" />
          <span className="hidden sm:inline">Create</span>
        </button>
      </div>

      {/* Search & Filter */}
      <div className="mb-4 flex gap-2">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-muted-foreground" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search exercises..."
            className="h-12 w-full rounded-xl border border-border bg-secondary pl-10 pr-4 text-foreground outline-none focus:border-primary"
          />
        </div>
        <button
          onClick={() => setShowFilters(!showFilters)}
          className={cn(
            "flex h-12 w-12 items-center justify-center rounded-xl border border-border transition-colors",
            showFilters ? "bg-primary text-white" : "bg-secondary"
          )}
        >
          <Filter className="h-5 w-5" />
        </button>
      </div>

      {/* Filters */}
      {showFilters && (
        <div className="mb-4 rounded-xl border border-border bg-card p-4 space-y-3">
          <div>
            <label className="mb-1.5 block text-xs font-medium text-muted-foreground">
              Category
            </label>
            <div className="flex flex-wrap gap-2">
              {["", "compound", "isolation", "cardio", "bodyweight"].map(
                (cat) => (
                  <button
                    key={cat}
                    onClick={() => setCategoryFilter(cat)}
                    className={cn(
                      "rounded-lg px-3 py-1.5 text-sm font-medium transition-colors",
                      categoryFilter === cat
                        ? "bg-primary text-white"
                        : "bg-secondary text-secondary-foreground hover:bg-secondary/80"
                    )}
                  >
                    {cat || "All"}
                  </button>
                )
              )}
            </div>
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-medium text-muted-foreground">
              Muscle Group
            </label>
            <div className="flex flex-wrap gap-2">
              <button
                onClick={() => setMuscleFilter("")}
                className={cn(
                  "rounded-lg px-3 py-1.5 text-sm font-medium transition-colors",
                  muscleFilter === ""
                    ? "bg-primary text-white"
                    : "bg-secondary text-secondary-foreground"
                )}
              >
                All
              </button>
              {muscleGroups.map((m) => (
                <button
                  key={m}
                  onClick={() => setMuscleFilter(m)}
                  className={cn(
                    "rounded-lg px-3 py-1.5 text-sm font-medium transition-colors",
                    muscleFilter === m
                      ? "bg-primary text-white"
                      : "bg-secondary text-secondary-foreground"
                  )}
                >
                  {m}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Exercise List */}
      <div className="space-y-2">
        {isLoading ? (
          <div className="flex justify-center py-12">
            <div className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
          </div>
        ) : exercises.length === 0 ? (
          <div className="flex flex-col items-center py-16 text-center">
            <Dumbbell className="mb-4 h-12 w-12 text-muted-foreground/30" />
            <h3 className="text-lg font-semibold">No exercises found</h3>
            <p className="mt-1 text-sm text-muted-foreground">
              {search
                ? "Try a different search term or create a custom exercise"
                : "Create your first custom exercise"}
            </p>
            <button
              onClick={() => setShowCreate(true)}
              className="mt-4 inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90"
            >
              <Plus className="h-4 w-4" />
              Create Exercise
            </button>
          </div>
        ) : (
          exercises.map((ex) => {
            const muscles = JSON.parse(ex.primaryMuscles) as string[];
            return (
              <div
                key={ex.id}
                className="flex items-center gap-3 rounded-xl border border-border bg-card p-4 transition-colors hover:border-primary/30"
              >
                <div className="flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-xl bg-primary/10">
                  <Dumbbell className="h-5 w-5 text-primary" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <h3 className="font-medium truncate">{ex.name}</h3>
                    {ex.isCustom && (
                      <span className="shrink-0 rounded bg-primary/10 px-1.5 py-0.5 text-[10px] font-medium text-primary">
                        Custom
                      </span>
                    )}
                  </div>
                  <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                    <span className="capitalize">{ex.equipment}</span>
                    <span>·</span>
                    <span>{muscles.join(", ")}</span>
                  </div>
                </div>
                <ChevronRight className="h-5 w-5 flex-shrink-0 text-muted-foreground" />
              </div>
            );
          })
        )}
      </div>

      <CreateExerciseModal
        open={showCreate}
        onClose={() => setShowCreate(false)}
      />
    </div>
  );
}
