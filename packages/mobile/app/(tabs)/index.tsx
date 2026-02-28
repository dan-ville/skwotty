import { View, Text, ScrollView } from "react-native";
import { useQuery } from "@tanstack/react-query";
import { getServices } from "../../lib/services";
import { getOrCreateDeviceUserId } from "../../lib/device-user";

export default function Dashboard() {
  const { data: workouts, isLoading } = useQuery({
    queryKey: ["workouts", "list"],
    queryFn: async () => {
      const userId = await getOrCreateDeviceUserId();
      return getServices().workouts.list(userId, {});
    },
  });

  const { data: exercises } = useQuery({
    queryKey: ["exercises", "list"],
    queryFn: async () => {
      const userId = await getOrCreateDeviceUserId();
      return getServices().exercises.list(userId, {});
    },
  });

  return (
    <ScrollView className="flex-1 bg-background p-4">
      <Text className="text-foreground text-2xl font-bold mb-4">Skwotty</Text>

      <View className="bg-card rounded-xl border border-border p-4 mb-4">
        <Text className="text-muted-foreground text-sm">Exercises</Text>
        <Text className="text-foreground text-3xl font-mono">
          {isLoading ? "..." : exercises?.length ?? 0}
        </Text>
      </View>

      <View className="bg-card rounded-xl border border-border p-4 mb-4">
        <Text className="text-muted-foreground text-sm">Workouts</Text>
        <Text className="text-foreground text-3xl font-mono">
          {isLoading ? "..." : workouts?.length ?? 0}
        </Text>
      </View>

      <View className="bg-card rounded-xl border border-border p-4">
        <Text className="text-foreground text-lg font-semibold mb-2">Status</Text>
        <Text className="text-green-400">
          Database initialized. Core services connected.
        </Text>
      </View>
    </ScrollView>
  );
}
