
import { Search, X, Plus } from "lucide-react";
import type { Exercise } from "@/lib/api";

export function ExercisePickerModal({
  open,
  searchQuery,
  onSearchChange,
  exercises,
  onSelect,
  onClose,
  onCreateNew,
}: {
  open: boolean;
  searchQuery: string;
  onSearchChange: (query: string) => void;
  exercises: Exercise[];
  onSelect: (exercise: Exercise) => void;
  onClose: () => void;
  onCreateNew?: () => void;
}) {
  if (!open) return null;

  const CreateButton = () => (
    <button
      type="button"
      onClick={onCreateNew}
      className="mt-3 w-full flex min-h-[44px] items-center gap-2 rounded-xl bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90 justify-center"
    >
      <Plus className="h-4 w-4" />
      Create Exercise
    </button>
  )

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 md:items-center">
      <div className="max-h-[80dvh] w-full overflow-hidden rounded-t-2xl bg-card md:max-w-lg md:rounded-2xl">
        <div className="flex items-center gap-2 border-b border-border p-4">
          <Search className="h-5 w-5 text-muted-foreground" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Search exercises..."
            className="flex-1 bg-transparent outline-none"
            autoFocus
          />
          <button
            type="button"
            onClick={onClose}
            className="flex h-10 w-10 items-center justify-center rounded-lg hover:bg-secondary"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        <div
          className="overflow-y-auto p-2"
          style={{ minHeight: "40dvh", maxHeight: onCreateNew ? "calc(60dvh - 60px)" : "60dvh" }}
        >
          {exercises.length === 0 ? (
            <div className="flex flex-col items-center py-12 text-center">
              <Search className="mb-3 h-10 w-10 text-muted-foreground/30" />
              <p className="font-medium text-muted-foreground">
                No exercises found
              </p>
              <p className="mt-1 text-sm text-muted-foreground/70">
                Try a different search term or create a custom exercise
              </p>
              {onCreateNew && (
                <button
                  type="button"
                  onClick={onCreateNew}
                  className="mt-4 flex min-h-[44px] items-center gap-2 rounded-xl bg-primary px-6 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90"
                >
                  <Plus className="h-4 w-4" />
                  Create "{searchQuery.trim() || "New Exercise"}"
                </button>
              )}
            </div>
          ) : (
            exercises.map((ex) => (
              <button
                key={ex.id}
                type="button"
                onClick={() => onSelect(ex)}
                className="flex w-full items-center gap-3 rounded-lg p-3 text-left hover:bg-secondary"
              >
                <div className="flex-1">
                  <p className="font-medium">{ex.name}</p>
                  <p className="text-xs text-muted-foreground capitalize">
                    {ex.equipment} · {JSON.parse(ex.primaryMuscles).join(", ")}
                  </p>
                </div>
                <Plus className="h-5 w-5 text-primary" />
              </button>
            ))
          )}
        </div>
        {onCreateNew && (
          <div className="border-t border-border p-2">
            <CreateButton />
          </div>
        )}
      </div>
    </div>
  )
}
