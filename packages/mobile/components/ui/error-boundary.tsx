import { View, Text, Pressable } from "react-native"
import { AlertTriangle } from "lucide-react-native"

interface Props {
  error: Error
  retry?: () => void
}

export function ErrorFallback({ error, retry }: Props) {
  return (
    <View className="flex-1 bg-background items-center justify-center px-6">
      <AlertTriangle size={48} color="#ef4444" />
      <Text className="text-foreground text-lg font-semibold mt-4">Something went wrong</Text>
      <Text className="text-muted-foreground text-sm text-center mt-2 mb-6">
        {error.message || "An unexpected error occurred"}
      </Text>
      {retry && (
        <Pressable onPress={retry} className="bg-primary px-6 py-3 rounded-lg">
          <Text className="text-white font-semibold">Try Again</Text>
        </Pressable>
      )}
    </View>
  )
}
