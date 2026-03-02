import { View, Text, FlatList, ActivityIndicator } from "react-native"
import { SafeAreaView } from "react-native-safe-area-context"
import { Stack, router } from "expo-router"
import { usePrograms } from "../../hooks/use-programs"
import { ProgramCard } from "../../components/programs/program-card"

export default function ProgramsScreen() {
  const { data: programs, isLoading } = usePrograms()

  return (
    <SafeAreaView className="flex-1 bg-background" edges={["bottom"]}>
      <Stack.Screen options={{
        title: "Programs",
        headerStyle: { backgroundColor: "#09090b" },
        headerTintColor: "#fafafa",
      }} />

      {isLoading ? (
        <View className="flex-1 items-center justify-center">
          <ActivityIndicator size="large" color="#3b82f6" />
        </View>
      ) : programs.length === 0 ? (
        <View className="flex-1 items-center justify-center px-4">
          <Text className="text-muted-foreground text-base">No programs yet</Text>
          <Text className="text-muted-foreground text-sm mt-1 text-center">
            Programs will appear here when assigned by a coach or created by you
          </Text>
        </View>
      ) : (
        <FlatList
          data={programs}
          keyExtractor={(item: any) => item.id}
          contentContainerStyle={{ padding: 16, gap: 12 }}
          renderItem={({ item }) => (
            <ProgramCard
              program={item}
              onPress={() => router.push(`/programs/${item.id}`)}
            />
          )}
        />
      )}
    </SafeAreaView>
  )
}
