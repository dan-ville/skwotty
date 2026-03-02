import { View, Text, Pressable } from "react-native"
import { Play, CheckCircle } from "lucide-react-native"

interface Props {
  workout: any
  onStart: () => void
}

export function ProgramWorkoutCard({ workout, onStart }: Props) {
  // Check if there's a completed linked workout
  const completedWorkout = (workout.linked_workouts ?? []).find(
    (w: any) => w.status === "completed"
  )
  const isCompleted = !!completedWorkout

  // Get exercise preview from source workout
  const exercises = workout.source_workout?.exercises ?? []
  const exerciseNames = exercises
    .slice(0, 3)
    .map((e: any) => e.exercise_name || e.name)

  return (
    <View className="bg-card rounded-xl border border-border p-4">
      <View className="flex-row items-center justify-between mb-2">
        <Text
          className="text-foreground font-semibold text-base flex-1"
          numberOfLines={1}
        >
          {workout.name}
        </Text>
        {isCompleted ? (
          <View className="flex-row items-center gap-1 bg-green-500/20 px-2.5 py-1 rounded-full">
            <CheckCircle size={14} color="#22c55e" />
            <Text className="text-green-500 text-xs font-medium">Done</Text>
          </View>
        ) : (
          <Pressable
            onPress={onStart}
            className="flex-row items-center gap-1.5 bg-primary px-3 py-1.5 rounded-lg active:bg-primary/80"
          >
            <Play size={14} color="white" />
            <Text className="text-white text-sm font-medium">Start</Text>
          </Pressable>
        )}
      </View>

      {exerciseNames.length > 0 && (
        <View className="gap-0.5">
          {exerciseNames.map((name: string, i: number) => (
            <Text key={i} className="text-muted-foreground text-sm">
              {name}
            </Text>
          ))}
          {exercises.length > 3 && (
            <Text className="text-muted-foreground text-xs">
              +{exercises.length - 3} more
            </Text>
          )}
        </View>
      )}
    </View>
  )
}
