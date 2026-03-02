import { View, Text } from "react-native"
import { ProgramWorkoutCard } from "./program-workout-card"

const DAY_NAMES = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
]

interface Props {
  weekNumber: number
  workouts: any[]
  onStartWorkout: (programWorkoutId: string) => void
}

export function ProgramWeek({ weekNumber, workouts, onStartWorkout }: Props) {
  // Group workouts by day_of_week
  const byDay: Record<number, any[]> = {}
  for (const w of workouts) {
    const day = w.day_of_week ?? 0
    if (!byDay[day]) byDay[day] = []
    byDay[day].push(w)
  }

  // Sort each day's workouts by order
  for (const day of Object.keys(byDay)) {
    byDay[Number(day)].sort(
      (a: any, b: any) => (a.order ?? 0) - (b.order ?? 0)
    )
  }

  return (
    <View className="gap-4">
      {DAY_NAMES.map((dayName, dayIndex) => {
        const dayWorkouts = byDay[dayIndex] ?? []
        return (
          <View key={dayIndex}>
            <Text className="text-muted-foreground text-sm font-medium mb-2">
              {dayName}
            </Text>
            {dayWorkouts.length === 0 ? (
              <View className="bg-card/50 rounded-lg border border-border/50 p-3">
                <Text className="text-muted-foreground/60 text-sm text-center">
                  Rest
                </Text>
              </View>
            ) : (
              <View className="gap-2">
                {dayWorkouts.map((workout: any) => (
                  <ProgramWorkoutCard
                    key={workout.id}
                    workout={workout}
                    onStart={() => onStartWorkout(workout.id)}
                  />
                ))}
              </View>
            )}
          </View>
        )
      })}
    </View>
  )
}
