import { View, Text, Pressable } from "react-native"

interface Props {
  invite: any
  direction: "sent" | "received"
  onAccept?: () => void
  onDecline?: () => void
}

const statusColors: Record<string, { bg: string; text: string }> = {
  pending: { bg: "bg-yellow-500/20", text: "text-yellow-500" },
  accepted: { bg: "bg-green-500/20", text: "text-green-500" },
  declined: { bg: "bg-red-500/20", text: "text-red-500" },
}

export function InviteCard({ invite, direction, onAccept, onDecline }: Props) {
  const status = invite.status ?? "pending"
  const colors = statusColors[status] ?? statusColors.pending

  if (direction === "received") {
    return (
      <View className="bg-card rounded-xl border border-border p-4">
        <Text className="text-foreground font-medium text-base">
          {invite.coachName || invite.coachEmail || "Unknown Coach"}
        </Text>
        {invite.coachEmail && invite.coachName && (
          <Text className="text-muted-foreground text-sm mt-0.5">
            {invite.coachEmail}
          </Text>
        )}

        {status === "pending" && (
          <View className="flex-row gap-3 mt-3">
            <Pressable
              onPress={onAccept}
              className="flex-1 bg-primary rounded-lg py-2.5 items-center"
            >
              <Text className="text-white font-semibold">Accept</Text>
            </Pressable>
            <Pressable
              onPress={onDecline}
              className="flex-1 rounded-lg py-2.5 items-center border border-border"
            >
              <Text className="text-destructive font-semibold">Decline</Text>
            </Pressable>
          </View>
        )}
      </View>
    )
  }

  // Sent invite
  return (
    <View className="bg-card rounded-xl border border-border p-4">
      <View className="flex-row items-center justify-between">
        <View className="flex-1">
          <Text className="text-foreground font-medium text-base">
            {invite.clientEmail || invite.email || "Unknown"}
          </Text>
        </View>
        <View className={`${colors.bg} rounded-full px-3 py-1`}>
          <Text className={`${colors.text} text-xs font-semibold capitalize`}>
            {status}
          </Text>
        </View>
      </View>
    </View>
  )
}
