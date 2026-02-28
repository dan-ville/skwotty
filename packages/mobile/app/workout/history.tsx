import { useMemo } from "react";
import { View, Text, FlatList, ActivityIndicator } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { Dumbbell } from "lucide-react-native";
import { useWorkouts } from "../../hooks/use-workouts";
import {
  WorkoutHistoryCard,
  type WorkoutData,
} from "../../components/workout/workout-history-card";

export default function WorkoutHistoryScreen() {
  const router = useRouter();
  const { data: workouts, isLoading } = useWorkouts();

  const completed = useMemo(
    () =>
      (workouts ?? [])
        .filter((w: WorkoutData) => w.status === "completed")
        .sort(
          (a: WorkoutData, b: WorkoutData) =>
            new Date(b.completedAt ?? b.startedAt ?? 0).getTime() -
            new Date(a.completedAt ?? a.startedAt ?? 0).getTime()
        ),
    [workouts]
  );

  if (isLoading) {
    return (
      <SafeAreaView className="flex-1 bg-background" edges={["top"]}>
        <View className="flex-1 items-center justify-center">
          <ActivityIndicator size="large" color="#3b82f6" />
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView className="flex-1 bg-background" edges={["top"]}>
      {/* Header */}
      <View className="px-4 pt-4 pb-3">
        <Text className="text-foreground text-2xl font-bold">
          Workout History
        </Text>
        <Text className="text-muted-foreground text-sm mt-1">
          {completed.length} completed {completed.length === 1 ? "workout" : "workouts"}
        </Text>
      </View>

      {completed.length === 0 ? (
        <View className="flex-1 items-center justify-center px-8">
          <Dumbbell size={48} color="#a1a1aa" />
          <Text className="text-muted-foreground text-base mt-4 text-center">
            No completed workouts yet.{"\n"}Start your first workout from the
            dashboard!
          </Text>
        </View>
      ) : (
        <FlatList
          data={completed}
          keyExtractor={(item) => item.id}
          contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 32 }}
          renderItem={({ item }) => (
            <WorkoutHistoryCard
              workout={item}
              onPress={() => router.push(`/workout/${item.id}`)}
            />
          )}
        />
      )}
    </SafeAreaView>
  );
}
