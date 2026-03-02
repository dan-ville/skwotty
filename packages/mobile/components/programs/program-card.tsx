import { View, Text, Pressable } from "react-native"

interface Props {
  program: any
  onPress: () => void
}

const STATUS_STYLES: Record<string, { bg: string; text: string; label: string }> = {
  draft: { bg: "bg-secondary", text: "text-muted-foreground", label: "Draft" },
  active: { bg: "bg-green-500/20", text: "text-green-500", label: "Active" },
  completed: { bg: "bg-blue-500/20", text: "text-blue-500", label: "Completed" },
}

function formatDate(iso: string | null | undefined): string {
  if (!iso) return ""
  const d = new Date(iso)
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })
}

export function ProgramCard({ program, onPress }: Props) {
  const status = STATUS_STYLES[program.status] ?? STATUS_STYLES.draft
  const weeks = program.weeks ?? program.durationWeeks ?? 0
  const workoutCount = program.workouts?.length ?? 0

  return (
    <Pressable
      onPress={onPress}
      className="bg-card rounded-xl border border-border p-4"
    >
      <View className="flex-row items-center justify-between mb-1">
        <Text className="text-foreground font-bold text-base flex-1 mr-2" numberOfLines={1}>
          {program.name}
        </Text>
        <View className={`${status.bg} rounded-full px-2.5 py-0.5`}>
          <Text className={`${status.text} text-xs font-medium`}>{status.label}</Text>
        </View>
      </View>

      <Text className="text-muted-foreground text-sm">
        {weeks} week{weeks !== 1 ? "s" : ""} · {workoutCount} workout{workoutCount !== 1 ? "s" : ""}
      </Text>

      {program.client?.name && (
        <Text className="text-muted-foreground text-sm mt-1">
          {program.client.name}
        </Text>
      )}

      {program.startDate && (
        <Text className="text-muted-foreground text-xs mt-1">
          Starts {formatDate(program.startDate)}
        </Text>
      )}
    </Pressable>
  )
}
