import { View, Text } from "react-native"

interface Props {
  client: any
}

function formatDate(iso: string): string {
  const d = new Date(iso)
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })
}

export function ClientCard({ client }: Props) {
  return (
    <View className="bg-card rounded-xl border border-border p-4">
      <View className="flex-row items-center justify-between">
        <View className="flex-1">
          <Text className="text-foreground font-medium text-base">
            {client.name || "Unknown"}
          </Text>
          {client.email && (
            <Text className="text-muted-foreground text-sm mt-0.5">
              {client.email}
            </Text>
          )}
        </View>
        <View className="bg-green-500/20 rounded-full px-3 py-1">
          <Text className="text-green-500 text-xs font-semibold">Accepted</Text>
        </View>
      </View>
      {client.acceptedAt && (
        <Text className="text-muted-foreground text-xs mt-2">
          Since {formatDate(client.acceptedAt)}
        </Text>
      )}
    </View>
  )
}
