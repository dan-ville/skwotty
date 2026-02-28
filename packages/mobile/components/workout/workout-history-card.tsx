import { View, Text, Pressable } from "react-native";
import { Clock } from "lucide-react-native";
import { formatDuration } from "../../lib/format";

interface WorkoutExercise {
  id: string;
  exerciseId: string;
  exercise: { name: string } | null;
  sets: { weight: number | null; reps: number | null; completed: boolean }[];
}

export interface WorkoutData {
  id: string;
  name: string;
  status: string;
  startedAt: string | null;
  completedAt: string | null;
  durationSec: number | null;
  exercises: WorkoutExercise[];
}

interface WorkoutHistoryCardProps {
  workout: WorkoutData;
  onPress: () => void;
}

function formatShortDate(dateStr: string | null): string {
  if (!dateStr) return "";
  const date = new Date(dateStr);
  return date.toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
  });
}

function formatVolume(totalVolume: number): string {
  if (totalVolume >= 1000) {
    return `${(totalVolume / 1000).toFixed(1).replace(/\.0$/, "")}k lbs`;
  }
  return `${totalVolume} lbs`;
}

function formatDurationPill(durationSec: number | null): string {
  if (durationSec == null || durationSec <= 0) return "--";
  const minutes = Math.round(durationSec / 60);
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  const remaining = minutes % 60;
  return remaining > 0 ? `${hours}h ${remaining}m` : `${hours}h`;
}

export function WorkoutHistoryCard({ workout, onPress }: WorkoutHistoryCardProps) {
  const exerciseNames = workout.exercises
    .map((e) => e.exercise?.name ?? "Unknown")
    .filter(Boolean);
  const displayNames = exerciseNames.slice(0, 3);
  const remaining = exerciseNames.length - displayNames.length;

  const totalSets = workout.exercises.reduce(
    (sum, e) => sum + e.sets.filter((s) => s.completed).length,
    0
  );
  const totalVolume = workout.exercises.reduce(
    (sum, e) =>
      sum +
      e.sets.reduce(
        (setSum, s) =>
          setSum +
          (s.completed && s.weight != null && s.reps != null
            ? s.weight * s.reps
            : 0),
        0
      ),
    0
  );

  return (
    <Pressable
      onPress={onPress}
      className="bg-card rounded-xl border border-border p-4 mb-3 active:bg-card/80"
    >
      {/* Name + date */}
      <View className="flex-row items-center justify-between mb-2">
        <Text
          className="text-foreground text-base font-semibold flex-1"
          numberOfLines={1}
        >
          {workout.name}
        </Text>
        <Text className="text-muted-foreground text-xs ml-2">
          {formatShortDate(workout.completedAt ?? workout.startedAt)}
        </Text>
      </View>

      {/* Duration pill + exercise pills */}
      <View className="flex-row flex-wrap gap-1.5 mb-3">
        {workout.durationSec != null && workout.durationSec > 0 && (
          <View className="flex-row items-center bg-primary/10 border border-primary/20 rounded-lg px-2.5 py-1 gap-1">
            <Clock size={10} color="#3b82f6" />
            <Text className="text-primary text-xs font-mono">
              {formatDurationPill(workout.durationSec)}
            </Text>
          </View>
        )}
        {displayNames.map((name, i) => (
          <View
            key={i}
            className="bg-background border border-border rounded-lg px-2.5 py-1"
          >
            <Text className="text-muted-foreground text-xs" numberOfLines={1}>
              {name}
            </Text>
          </View>
        ))}
        {remaining > 0 && (
          <View className="bg-background border border-border rounded-lg px-2.5 py-1">
            <Text className="text-muted-foreground text-xs">
              +{remaining} more
            </Text>
          </View>
        )}
      </View>

      {/* Stats row */}
      <Text className="text-muted-foreground text-xs">
        <Text className="font-mono">{workout.exercises.length}</Text>
        {" exercises \u00B7 "}
        <Text className="font-mono">{totalSets}</Text>
        {" sets"}
        {totalVolume > 0 && (
          <>
            {" \u00B7 "}
            <Text className="font-mono">{formatVolume(totalVolume)}</Text>
            {" volume"}
          </>
        )}
      </Text>
    </Pressable>
  );
}
