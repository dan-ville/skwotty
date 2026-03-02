import { View, Text, Pressable } from "react-native"
import { SafeAreaView } from "react-native-safe-area-context"
import { router } from "expo-router"

export default function NotFoundScreen() {
  return (
    <SafeAreaView className="flex-1 bg-background items-center justify-center px-6">
      <Text className="text-foreground text-6xl font-bold mb-2">404</Text>
      <Text className="text-muted-foreground text-lg mb-6">Page not found</Text>
      <Pressable
        onPress={() => router.replace("/(tabs)")}
        className="bg-primary px-6 py-3 rounded-lg"
      >
        <Text className="text-white font-semibold">Go Home</Text>
      </Pressable>
    </SafeAreaView>
  )
}
