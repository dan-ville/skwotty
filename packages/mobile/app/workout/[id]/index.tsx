import { View, Text, ScrollView, ActivityIndicator, Pressable } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useLocalSearchParams, router } from "expo-router";
import { ArrowLeft, Clock, Dumbbell, BarChart3 } from "lucide-react-native";
import { useWorkout } from "../../../hooks/use-workout";
import { formatDuration } from "../../../lib/format";

// ── Helpers ──

function formatDetailDate(dateStr: string | null): string {
  if (!dateStr) return "";
  const date = new Date(dateStr);
  return date.toLocaleDateString("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
  });
}

function formatVolume(totalVolume: number): string {
  if (totalVolume >= 1000) {
    return `${(totalVolume / 1000).toFixed(1).replace(/\.0$/, "")}k`;
  }
  return String(totalVolume);
}

// ── Stat Card ──

function StatCard({
  label,
  value,
  unit,
  icon,
}: {
  label: string;
  value: string;
  unit?: string;
  icon: React.ReactNode;
}) {
  return (
    <View className="flex-1 bg-card rounded-xl border border-border p-3 items-center">
      <View className="mb-1">{icon}</View>
      <Text className="text-foreground text-lg font-mono font-bold">
        {value}
      </Text>
      {unit && (
        <Text className="text-muted-foreground text-xs">{unit}</Text>
      )}
      <Text className="text-muted-foreground text-xs mt-0.5">{label}</Text>
    </View>
  );
}

// ── Exercise Card ──

interface ExerciseSet {
  id: string;
  setNumber: number;
  weight: number | null;
  reps: number | null;
  rpe: number | null;
  completed: boolean;
  setType: string;
  notes: string | null;
}

interface WorkoutExercise {
  id: string;
  exerciseId: string;
  exercise: {
    name: string;
    equipment: string | null;
    category: string;
  } | null;
  sets: ExerciseSet[];
  notes: string | null;
}

function ExerciseCard({ exercise }: { exercise: WorkoutExercise }) {
  const completedSets = exercise.sets.filter((s) => s.completed);

  return (
    <View className="bg-card rounded-xl border border-border p-4 mb-3">
      {/* Exercise name + equipment */}
      <View className="mb-3">
        <Text className="text-foreground text-base font-semibold">
          {exercise.exercise?.name ?? "Unknown Exercise"}
        </Text>
        {exercise.exercise?.equipment && (
          <Text className="text-muted-foreground text-xs mt-0.5">
            {exercise.exercise.equipment}
          </Text>
        )}
      </View>

      {/* Table header */}
      {completedSets.length > 0 && (
        <>
          <View className="flex-row border-b border-border pb-2 mb-2">
            <Text className="text-muted-foreground text-xs w-10">Set</Text>
            <Text className="text-muted-foreground text-xs flex-1 text-center">
              Weight
            </Text>
            <Text className="text-muted-foreground text-xs flex-1 text-center">
              Reps
            </Text>
            <Text className="text-muted-foreground text-xs w-12 text-right">
              RPE
            </Text>
          </View>

          {/* Set rows */}
          {completedSets.map((set, index) => (
            <View
              key={set.id}
              className={`flex-row py-1.5 ${
                index < completedSets.length - 1
                  ? "border-b border-border/50"
                  : ""
              }`}
            >
              <Text className="text-muted-foreground text-sm font-mono w-10">
                {set.setType === "warmup" ? "W" : `${index + 1}`}
              </Text>
              <Text className="text-foreground text-sm font-mono flex-1 text-center">
                {set.weight != null ? `${set.weight} lbs` : "-"}
              </Text>
              <Text className="text-foreground text-sm font-mono flex-1 text-center">
                {set.reps ?? "-"}
              </Text>
              <Text className="text-muted-foreground text-sm font-mono w-12 text-right">
                {set.rpe != null ? set.rpe : "-"}
              </Text>
            </View>
          ))}
        </>
      )}

      {completedSets.length === 0 && (
        <Text className="text-muted-foreground text-sm italic">
          No completed sets
        </Text>
      )}

      {/* Notes */}
      {exercise.notes && (
        <View className="mt-3 bg-background rounded-lg p-3 border border-border/50">
          <Text className="text-muted-foreground text-xs">{exercise.notes}</Text>
        </View>
      )}
    </View>
  );
}

// ── Screen ──

export default function WorkoutDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data: workout, isLoading } = useWorkout(id!);

  if (isLoading || !workout) {
    return (
      <SafeAreaView className="flex-1 bg-background" edges={["top"]}>
        <View className="flex-1 items-center justify-center">
          <ActivityIndicator size="large" color="#3b82f6" />
        </View>
      </SafeAreaView>
    );
  }

  // Compute stats
  const totalSets = workout.exercises.reduce(
    (sum: number, e: WorkoutExercise) =>
      sum + e.sets.filter((s: ExerciseSet) => s.completed).length,
    0
  );
  const totalVolume = workout.exercises.reduce(
    (sum: number, e: WorkoutExercise) =>
      sum +
      e.sets.reduce(
        (setSum: number, s: ExerciseSet) =>
          setSum +
          (s.completed && s.weight != null && s.reps != null
            ? s.weight * s.reps
            : 0),
        0
      ),
    0
  );

  return (
    <SafeAreaView className="flex-1 bg-background" edges={["top"]}>
      {/* Header */}
      <View className="flex-row items-center px-4 pt-4 pb-3 gap-3">
        <Pressable
          onPress={() => router.back()}
          className="min-w-[44px] min-h-[44px] items-center justify-center rounded-lg active:bg-secondary"
        >
          <ArrowLeft size={24} color="#e4e4e7" />
        </Pressable>
        <View className="flex-1">
          <Text
            className="text-foreground text-xl font-bold"
            numberOfLines={1}
          >
            {workout.name}
          </Text>
          <Text className="text-muted-foreground text-xs mt-0.5">
            {formatDetailDate(workout.completedAt ?? workout.startedAt)}
          </Text>
        </View>
      </View>

      <ScrollView
        className="flex-1"
        contentContainerStyle={{ padding: 16, paddingBottom: 32 }}
      >
        {/* Stat cards row */}
        <View className="flex-row gap-3 mb-6">
          <StatCard
            label="Duration"
            value={
              workout.durationSec
                ? formatDuration(workout.durationSec)
                : "--:--"
            }
            icon={<Clock size={16} color="#3b82f6" />}
          />
          <StatCard
            label="Volume"
            value={formatVolume(totalVolume)}
            unit="lbs"
            icon={<Dumbbell size={16} color="#22c55e" />}
          />
          <StatCard
            label="Sets"
            value={String(totalSets)}
            unit="completed"
            icon={<BarChart3 size={16} color="#f59e0b" />}
          />
        </View>

        {/* Exercise cards */}
        {workout.exercises.map((exercise: WorkoutExercise) => (
          <ExerciseCard key={exercise.id} exercise={exercise} />
        ))}

        {workout.exercises.length === 0 && (
          <View className="bg-card rounded-xl border border-border p-6 items-center">
            <Dumbbell size={32} color="#a1a1aa" />
            <Text className="text-muted-foreground text-sm mt-3 text-center">
              No exercises in this workout.
            </Text>
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}
