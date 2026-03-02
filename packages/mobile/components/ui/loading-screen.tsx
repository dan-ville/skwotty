import { View, Text, ActivityIndicator } from "react-native"

interface Props {
  message?: string
}

export function LoadingScreen({ message }: Props) {
  return (
    <View className="flex-1 bg-background items-center justify-center">
      <ActivityIndicator size="large" color="#3b82f6" />
      {message && (
        <Text className="text-muted-foreground mt-4">{message}</Text>
      )}
    </View>
  )
}
