import { useState, useCallback } from "react";
import { View, Text, Pressable } from "react-native";
import { ChevronDown, ChevronUp, Plus, Trash2 } from "lucide-react-native";
import { usePreviousExercise } from "../../hooks/use-previous-exercise";
import { LiveSetRow } from "./live-set-row";

interface SetData {
  id: string;
  setNumber: number;
  setType: string;
  weight: number | null;
  reps: number | null;
  rpe: number | null;
  rir: number | null;
  completed: boolean;
}

interface WorkoutExerciseData {
  id: string;
  exerciseId: string;
  exercise: {
    id: string;
    name: string;
    equipment: string;
    primaryMuscles: string;
    isBodyweight: boolean;
  };
  sets: SetData[];
  notes: string | null;
}

interface LiveExerciseCardProps {
  exercise: WorkoutExerciseData;
  workoutId: string;
  onStartRest: (seconds?: number | null) => void;
  onUpdateSet: (args: {
    exerciseId: string;
    setId: string;
    data: any;
  }) => void;
  onAddSet: (args: { exerciseId: string }) => void;
  onDeleteSet: (args: { exerciseId: string; setId: string }) => void;
  onRemove: () => void;
}

function formatMuscles(musclesJson: string): string {
  try {
    const arr = JSON.parse(musclesJson);
    if (Array.isArray(arr) && arr.length > 0) {
      return arr.join(", ");
    }
  } catch {
    if (musclesJson && musclesJson !== "[]") {
      return musclesJson;
    }
  }
  return "";
}

function formatEquipment(equipment: string): string {
  return equipment.charAt(0).toUpperCase() + equipment.slice(1);
}

export function LiveExerciseCard({
  exercise,
  workoutId,
  onStartRest,
  onUpdateSet,
  onAddSet,
  onDeleteSet,
  onRemove,
}: LiveExerciseCardProps) {
  const [expanded, setExpanded] = useState(true);

  const { data: previousSets } = usePreviousExercise(exercise.exerciseId);

  const sets = exercise.sets ?? [];
  const completedCount = sets.filter((s) => s.completed).length;

  const muscles = formatMuscles(exercise.exercise.primaryMuscles);
  const equipment = formatEquipment(exercise.exercise.equipment);
  const subtitle = [equipment, muscles].filter(Boolean).join(" \u00B7 ");

  const handleSetUpdate = useCallback(
    (setId: string, data: any) => {
      onUpdateSet({ exerciseId: exercise.id, setId, data });
    },
    [exercise.id, onUpdateSet]
  );

  const handleSetComplete = useCallback(
    (setId: string, weight: number | null, reps: number | null) => {
      onUpdateSet({
        exerciseId: exercise.id,
        setId,
        data: { completed: true, weight, reps },
      });
      onStartRest(null);
    },
    [exercise.id, onUpdateSet, onStartRest]
  );

  const handleDeleteSet = useCallback(
    (setId: string) => {
      onDeleteSet({ exerciseId: exercise.id, setId });
    },
    [exercise.id, onDeleteSet]
  );

  const handleAddSet = useCallback(() => {
    onAddSet({ exerciseId: exercise.id });
  }, [exercise.id, onAddSet]);

  return (
    <View className="bg-card rounded-xl border border-border p-4 mb-3">
      {/* Header */}
      <Pressable
        onPress={() => setExpanded((v) => !v)}
        className="flex-row items-center min-h-[44px]"
      >
        <View className="flex-1 mr-2">
          <Text
            className="text-foreground text-lg font-semibold"
            numberOfLines={1}
          >
            {exercise.exercise.name}
          </Text>
          {subtitle ? (
            <Text
              className="text-muted-foreground text-xs mt-0.5"
              numberOfLines={1}
            >
              {subtitle}
            </Text>
          ) : null}
        </View>

        {/* Completion badge */}
        <View className="bg-primary/20 px-2 py-1 rounded mr-2">
          <Text className="text-primary text-xs font-mono font-medium">
            {completedCount}/{sets.length}
          </Text>
        </View>

        {/* Collapse toggle */}
        {expanded ? (
          <ChevronUp size={20} color="#a1a1aa" />
        ) : (
          <ChevronDown size={20} color="#a1a1aa" />
        )}
      </Pressable>

      {/* Expanded content */}
      {expanded && (
        <View className="mt-3">
          {/* Column headers */}
          <View className="flex-row items-center mb-2 px-1">
            <Text className="text-muted-foreground text-xs font-medium w-8 text-center">
              Set
            </Text>
            <Text className="text-muted-foreground text-xs font-medium w-14 text-center">
              Prev
            </Text>
            <Text className="text-muted-foreground text-xs font-medium flex-1 text-center">
              {exercise.exercise.isBodyweight ? "+" : "Weight"}
            </Text>
            <Text className="text-muted-foreground text-xs font-medium flex-1 text-center">
              Reps
            </Text>
            <View className="w-10" />
          </View>

          {/* Set rows */}
          {sets.map((set, index) => {
            const prevSet = previousSets?.[index] ?? undefined;
            return (
              <LiveSetRow
                key={set.id}
                set={set}
                exerciseId={exercise.id}
                previousSet={prevSet}
                isBodyweight={exercise.exercise.isBodyweight}
                onUpdate={(data) => handleSetUpdate(set.id, data)}
                onComplete={() =>
                  handleSetComplete(set.id, set.weight, set.reps)
                }
                onDelete={() => handleDeleteSet(set.id)}
              />
            );
          })}

          {/* Add Set button */}
          <Pressable
            onPress={handleAddSet}
            className="flex-row items-center justify-center min-h-[44px] mt-1"
          >
            <Plus size={16} color="#3b82f6" />
            <Text className="text-primary text-sm font-medium ml-1">
              Add Set
            </Text>
          </Pressable>

          {/* Remove Exercise button */}
          <Pressable
            onPress={onRemove}
            className="flex-row items-center justify-center min-h-[44px] mt-1"
          >
            <Trash2 size={14} color="#ef4444" />
            <Text className="text-destructive text-sm ml-1">
              Remove Exercise
            </Text>
          </Pressable>
        </View>
      )}
    </View>
  );
}
