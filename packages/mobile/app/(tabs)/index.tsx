import { View, Text, ScrollView, Pressable, Alert, ActivityIndicator } from "react-native";
import { useRouter } from "expo-router";
import {
  Dumbbell,
  Trophy,
  Clock,
  Calendar,
  Play,
  ClipboardList,
} from "lucide-react-native";
import { useWorkouts } from "../../hooks/use-workouts";
import { useAnalytics } from "../../hooks/use-analytics";
import type { ReactNode } from "react";

// ── Helpers ──

function isThisWeek(dateStr: string | null): boolean {
  if (!dateStr) return false;
  const date = new Date(dateStr);
  const now = new Date();
  const startOfWeek = new Date(now);
  startOfWeek.setDate(now.getDate() - now.getDay());
  startOfWeek.setHours(0, 0, 0, 0);
  return date >= startOfWeek;
}

function formatDuration(totalSeconds: number): string {
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = Math.floor(totalSeconds % 60);
  return `${minutes}:${seconds.toString().padStart(2, "0")}`;
}

function formatDate(dateStr: string | null): string {
  if (!dateStr) return "";
  const date = new Date(dateStr);
  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));

  if (diffDays === 0) return "Today";
  if (diffDays === 1) return "Yesterday";
  if (diffDays < 7) return `${diffDays} days ago`;

  return date.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

function formatTodayDate(): string {
  return new Date().toLocaleDateString("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
  });
}

// ── Stat Card ──

function StatCard({
  label,
  value,
  icon,
}: {
  label: string;
  value: string;
  icon: ReactNode;
}) {
  return (
    <View className="flex-1 bg-card rounded-xl border border-border p-4">
      <View className="flex-row items-center gap-2 mb-1">
        {icon}
        <Text className="text-muted-foreground text-xs">{label}</Text>
      </View>
      <Text className="text-foreground text-2xl font-mono font-bold">
        {value}
      </Text>
    </View>
  );
}

// ── Workout Card ──

interface WorkoutExercise {
  id: string;
  exerciseId: string;
  exercise: { name: string } | null;
  sets: { weight: number | null; reps: number | null; completed: boolean }[];
}

interface Workout {
  id: string;
  name: string;
  status: string;
  startedAt: string | null;
  durationSec: number | null;
  exercises: WorkoutExercise[];
}

function RecentWorkoutCard({ workout }: { workout: Workout }) {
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
      onPress={() =>
        Alert.alert(
          "Coming Soon",
          "Workout detail view coming in Phase 4"
        )
      }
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
          {formatDate(workout.startedAt)}
        </Text>
      </View>

      {/* Exercise pills */}
      <View className="flex-row flex-wrap gap-1.5 mb-3">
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
            <Text className="font-mono">
              {totalVolume.toLocaleString()}
            </Text>
            {" lbs volume"}
          </>
        )}
      </Text>
    </Pressable>
  );
}

// ── Dashboard ──

export default function Dashboard() {
  const router = useRouter();
  const { data: workouts, isLoading: workoutsLoading, create } = useWorkouts();
  const { data: analytics, isLoading: analyticsLoading } = useAnalytics();

  const isLoading = workoutsLoading || analyticsLoading;

  // Computed stats
  const completedWorkouts = (workouts ?? []).filter(
    (w: Workout) => w.status === "completed"
  );
  const thisWeekCount = completedWorkouts.filter((w: Workout) =>
    isThisWeek(w.startedAt)
  ).length;
  const totalCount = completedWorkouts.length;

  const prCount =
    analytics?.personalRecords?.reduce(
      (sum: number, group: { records: unknown[] }) =>
        sum + group.records.length,
      0
    ) ?? 0;

  const avgDurationSec =
    completedWorkouts.length > 0
      ? completedWorkouts.reduce(
          (sum: number, w: Workout) => sum + (w.durationSec ?? 0),
          0
        ) / completedWorkouts.filter((w: Workout) => w.durationSec != null).length
      : 0;

  const recentWorkouts = [...completedWorkouts]
    .sort(
      (a: Workout, b: Workout) =>
        new Date(b.startedAt ?? 0).getTime() -
        new Date(a.startedAt ?? 0).getTime()
    )
    .slice(0, 5);

  const handleStartWorkout = () => {
    create.mutate(
      {},
      {
        onSuccess: () => {
          Alert.alert("Coming Soon", "Live workout view coming in Phase 3");
        },
        onError: () => {
          Alert.alert("Error", "Failed to create workout");
        },
      }
    );
  };

  if (isLoading) {
    return (
      <View className="flex-1 bg-background items-center justify-center">
        <ActivityIndicator size="large" color="#3b82f6" />
      </View>
    );
  }

  return (
    <ScrollView
      className="flex-1 bg-background"
      contentContainerStyle={{ padding: 16, paddingBottom: 32 }}
    >
      {/* Header */}
      <View className="mb-6">
        <Text className="text-foreground text-2xl font-bold">Skwotty</Text>
        <Text className="text-muted-foreground text-sm mt-1">
          {formatTodayDate()}
        </Text>
      </View>

      {/* Stat Cards - 2x2 grid */}
      <View className="flex-row gap-3 mb-3">
        <StatCard
          label="This Week"
          value={String(thisWeekCount)}
          icon={<Calendar size={14} color="#a1a1aa" />}
        />
        <StatCard
          label="Total Workouts"
          value={String(totalCount)}
          icon={<Dumbbell size={14} color="#a1a1aa" />}
        />
      </View>
      <View className="flex-row gap-3 mb-6">
        <StatCard
          label="PRs"
          value={String(prCount)}
          icon={<Trophy size={14} color="#a1a1aa" />}
        />
        <StatCard
          label="Avg Duration"
          value={
            avgDurationSec > 0 && !isNaN(avgDurationSec)
              ? formatDuration(avgDurationSec)
              : "--:--"
          }
          icon={<Clock size={14} color="#a1a1aa" />}
        />
      </View>

      {/* Quick Actions */}
      <View className="mb-6 gap-3">
        <Pressable
          onPress={handleStartWorkout}
          disabled={create.isPending}
          className="flex-row items-center justify-center bg-primary rounded-xl px-4 py-4 min-h-[52px] active:bg-primary/80"
        >
          <Play size={20} color="#ffffff" />
          <Text className="text-white font-semibold text-base ml-2">
            {create.isPending ? "Creating..." : "Start Workout"}
          </Text>
        </Pressable>

        <Pressable
          onPress={() => router.navigate("/(tabs)/templates")}
          className="flex-row items-center justify-center bg-card border border-border rounded-xl px-4 py-4 min-h-[52px] active:bg-card/80"
        >
          <ClipboardList size={20} color="#a1a1aa" />
          <Text className="text-muted-foreground font-semibold text-base ml-2">
            From Template
          </Text>
        </Pressable>
      </View>

      {/* Recent Workouts */}
      <View>
        <Text className="text-foreground text-lg font-semibold mb-3">
          Recent Workouts
        </Text>

        {recentWorkouts.length === 0 ? (
          <View className="bg-card rounded-xl border border-border p-6 items-center">
            <Dumbbell size={32} color="#a1a1aa" />
            <Text className="text-muted-foreground text-sm mt-3 text-center">
              No completed workouts yet.{"\n"}Start your first workout above!
            </Text>
          </View>
        ) : (
          recentWorkouts.map((workout: Workout) => (
            <RecentWorkoutCard key={workout.id} workout={workout} />
          ))
        )}
      </View>
    </ScrollView>
  );
}
