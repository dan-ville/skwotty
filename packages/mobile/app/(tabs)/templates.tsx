import { useCallback } from "react";
import {
  View,
  Text,
  FlatList,
  Pressable,
  ActivityIndicator,
  RefreshControl,
  Alert,
} from "react-native";
import { useRouter } from "expo-router";
import { Plus, ClipboardList } from "lucide-react-native";
import { useTemplates } from "../../hooks/use-templates";
import { TemplateCard } from "../../components/templates/template-card";

export default function TemplatesScreen() {
  const router = useRouter();
  const { data: templates, isLoading, error, remove, startWorkout } =
    useTemplates();

  const handleStartWorkout = useCallback(
    (templateId: string) => {
      startWorkout.mutate(templateId, {
        onSuccess: (data) => {
          router.push(`/workout/${data.id}/live`);
        },
      });
    },
    [startWorkout, router]
  );

  const handleDelete = useCallback(
    (templateId: string) => {
      remove.mutate(templateId);
    },
    [remove]
  );

  const renderItem = useCallback(
    ({ item }: { item: any }) => (
      <TemplateCard
        template={item}
        onStartWorkout={handleStartWorkout}
        onDelete={handleDelete}
      />
    ),
    [handleStartWorkout, handleDelete]
  );

  const keyExtractor = useCallback((item: any) => item.id, []);

  const renderEmpty = useCallback(() => {
    if (isLoading) return null;
    return (
      <View className="items-center justify-center py-20">
        <ClipboardList size={48} color="#a1a1aa" />
        <Text className="text-muted-foreground text-base mt-4">
          No templates yet
        </Text>
        <Text className="text-muted-foreground text-sm mt-1 text-center px-8">
          Templates let you quickly start workouts with pre-defined exercises
          and sets.
        </Text>
      </View>
    );
  }, [isLoading]);

  const handleFabPress = () => {
    Alert.alert(
      "Coming Soon",
      "Template builder coming in Phase 3",
      [{ text: "OK" }]
    );
  };

  return (
    <View className="flex-1 bg-background">
      {/* Header */}
      <View className="px-4 pt-2 pb-3">
        <Text className="text-foreground text-2xl font-bold">Templates</Text>
      </View>

      {/* Loading state */}
      {isLoading && templates.length === 0 ? (
        <View className="flex-1 items-center justify-center">
          <ActivityIndicator size="large" color="#3b82f6" />
        </View>
      ) : error ? (
        <View className="flex-1 items-center justify-center px-4">
          <Text className="text-destructive text-base text-center">
            Failed to load templates. Pull down to retry.
          </Text>
        </View>
      ) : (
        <FlatList
          data={templates}
          renderItem={renderItem}
          keyExtractor={keyExtractor}
          ListEmptyComponent={renderEmpty}
          contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 100 }}
          refreshControl={
            <RefreshControl
              refreshing={false}
              tintColor="#3b82f6"
              colors={["#3b82f6"]}
            />
          }
        />
      )}

      {/* FAB */}
      <Pressable
        onPress={handleFabPress}
        className="absolute bottom-6 right-6 w-14 h-14 rounded-full bg-primary items-center justify-center shadow-lg active:bg-primary/80"
        style={{
          shadowColor: "#3b82f6",
          shadowOffset: { width: 0, height: 4 },
          shadowOpacity: 0.3,
          shadowRadius: 8,
          elevation: 8,
        }}
      >
        <Plus size={28} color="#ffffff" />
      </Pressable>
    </View>
  );
}
