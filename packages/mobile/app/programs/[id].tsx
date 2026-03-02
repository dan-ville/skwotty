import { useState } from "react"
import {
  View,
  Text,
  ScrollView,
  Pressable,
  ActivityIndicator,
} from "react-native"
import { SafeAreaView } from "react-native-safe-area-context"
import { Stack, useLocalSearchParams, router } from "expo-router"
import { useProgram } from "../../hooks/use-program"
import { ProgramWeek } from "../../components/programs/program-week"

export default function ProgramDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const { data: program, isLoading, startWorkout } = useProgram(id!)
  const [selectedWeek, setSelectedWeek] = useState(1)

  const handleStartWorkout = async (programWorkoutId: string) => {
    try {
      const workout = await startWorkout.mutateAsync(programWorkoutId)
      // Navigate to the live workout screen
      router.push(`/workout/${(workout as any).id}/live`)
    } catch (e) {
      console.error("Failed to start workout:", e)
    }
  }

  if (isLoading || !program) {
    return (
      <SafeAreaView className="flex-1 bg-background items-center justify-center">
        <Stack.Screen
          options={{
            title: "Program",
            headerStyle: { backgroundColor: "#09090b" },
            headerTintColor: "#fafafa",
          }}
        />
        <ActivityIndicator size="large" color="#3b82f6" />
      </SafeAreaView>
    )
  }

  const p = program as any
  const totalWeeks = p.weeks || 4
  const weekNumbers = Array.from({ length: totalWeeks }, (_, i) => i + 1)

  // Filter workouts for selected week
  const weekWorkouts = (p.workouts ?? []).filter(
    (w: any) => w.week_number === selectedWeek
  )

  // Status badge colors
  const statusColors: Record<string, string> = {
    draft: "bg-secondary",
    active: "bg-green-500/20",
    completed: "bg-blue-500/20",
  }
  const statusTextColors: Record<string, string> = {
    draft: "text-muted-foreground",
    active: "text-green-500",
    completed: "text-blue-500",
  }

  // Format date
  const formatDate = (iso: string) => {
    if (!iso) return ""
    const d = new Date(iso)
    return d.toLocaleDateString(undefined, {
      month: "short",
      day: "numeric",
      year: "numeric",
    })
  }

  return (
    <SafeAreaView className="flex-1 bg-background" edges={["bottom"]}>
      <Stack.Screen
        options={{
          title: p.name || "Program",
          headerStyle: { backgroundColor: "#09090b" },
          headerTintColor: "#fafafa",
        }}
      />

      <ScrollView
        className="flex-1"
        contentContainerStyle={{ paddingBottom: 32 }}
      >
        {/* Header Card */}
        <View className="mx-4 mt-4 bg-card rounded-xl border border-border p-4">
          <View className="flex-row items-center gap-2 mb-2">
            <Text
              className="text-foreground text-xl font-bold flex-1"
              numberOfLines={2}
            >
              {p.name}
            </Text>
            <View
              className={`px-2.5 py-1 rounded-full ${statusColors[p.status] || statusColors.draft}`}
            >
              <Text
                className={`text-xs font-medium capitalize ${statusTextColors[p.status] || statusTextColors.draft}`}
              >
                {p.status || "draft"}
              </Text>
            </View>
          </View>

          {p.description ? (
            <Text className="text-muted-foreground text-sm mb-3">
              {p.description}
            </Text>
          ) : null}

          <View className="flex-row gap-4">
            <View>
              <Text className="text-muted-foreground text-xs">Duration</Text>
              <Text className="text-foreground text-sm font-medium">
                {totalWeeks} weeks
              </Text>
            </View>
            {p.start_date && (
              <View>
                <Text className="text-muted-foreground text-xs">Start</Text>
                <Text className="text-foreground text-sm font-medium">
                  {formatDate(p.start_date)}
                </Text>
              </View>
            )}
            {p.client && (
              <View>
                <Text className="text-muted-foreground text-xs">Client</Text>
                <Text className="text-foreground text-sm font-medium">
                  {p.client.name || p.client.email}
                </Text>
              </View>
            )}
          </View>
        </View>

        {/* Week Tabs */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{
            paddingHorizontal: 16,
            paddingVertical: 12,
            gap: 8,
          }}
        >
          {weekNumbers.map((week) => (
            <Pressable
              key={week}
              onPress={() => setSelectedWeek(week)}
              className={`px-4 py-2 rounded-lg ${
                selectedWeek === week
                  ? "bg-primary"
                  : "bg-card border border-border"
              }`}
            >
              <Text
                className={`text-sm font-medium ${
                  selectedWeek === week
                    ? "text-white"
                    : "text-muted-foreground"
                }`}
              >
                Week {week}
              </Text>
            </Pressable>
          ))}
        </ScrollView>

        {/* Week Content */}
        <View className="px-4">
          <ProgramWeek
            weekNumber={selectedWeek}
            workouts={weekWorkouts}
            onStartWorkout={handleStartWorkout}
          />
        </View>
      </ScrollView>
    </SafeAreaView>
  )
}
