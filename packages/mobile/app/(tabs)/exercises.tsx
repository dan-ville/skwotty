import { useState, useMemo, useCallback } from "react";
import {
  View,
  Text,
  TextInput,
  FlatList,
  Pressable,
  ActivityIndicator,
  RefreshControl,
} from "react-native";
import { Search, SlidersHorizontal, Plus } from "lucide-react-native";
import { useExercises } from "../../hooks/use-exercises";
import { ExerciseListItem } from "../../components/exercises/exercise-list-item";
import { ExerciseFilters } from "../../components/exercises/exercise-filters";
import { CreateExerciseModal } from "../../components/exercises/create-exercise-modal";
import type { CreateExerciseDto } from "@skwotty/core";

export default function ExercisesScreen() {
  const [searchText, setSearchText] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<string | undefined>(undefined);
  const [selectedMuscle, setSelectedMuscle] = useState<string | undefined>(undefined);
  const [showFilters, setShowFilters] = useState(false);
  const [showCreateModal, setShowCreateModal] = useState(false);

  // Debounce search: pass raw text to hook; the hook queries on each render
  // but we use the trimmed value so empty spaces don't trigger extra queries.
  const searchQuery = useMemo(
    () => (searchText.trim().length > 0 ? searchText.trim() : undefined),
    [searchText]
  );

  const { data: exercises, isLoading, error, create, remove } = useExercises({
    search: searchQuery,
    category: selectedCategory,
    muscle: selectedMuscle,
  });

  const handleCreate = useCallback(
    (input: CreateExerciseDto) => {
      create.mutate(input);
    },
    [create]
  );

  const handleDelete = useCallback(
    (id: string) => {
      remove.mutate(id);
    },
    [remove]
  );

  const filtersActive = selectedCategory !== undefined || selectedMuscle !== undefined;

  const renderItem = useCallback(
    ({ item }: { item: any }) => (
      <ExerciseListItem exercise={item} onDelete={handleDelete} />
    ),
    [handleDelete]
  );

  const keyExtractor = useCallback((item: any) => item.id, []);

  const renderSeparator = useCallback(
    () => <View className="h-px bg-border mx-4" />,
    []
  );

  const renderEmpty = useCallback(() => {
    if (isLoading) return null;
    return (
      <View className="items-center justify-center py-20">
        <Text className="text-muted-foreground text-base">
          {searchQuery || filtersActive
            ? "No exercises match your filters"
            : "No exercises yet"}
        </Text>
      </View>
    );
  }, [isLoading, searchQuery, filtersActive]);

  return (
    <View className="flex-1 bg-background">
      {/* Search bar */}
      <View className="px-4 pt-2 pb-2">
        <View className="flex-row items-center bg-card border border-border rounded-xl px-3 min-h-[48px]">
          <Search size={18} color="#a1a1aa" />
          <TextInput
            value={searchText}
            onChangeText={setSearchText}
            placeholder="Search exercises..."
            placeholderTextColor="#71717a"
            className="flex-1 ml-2 text-foreground text-base min-h-[48px]"
            returnKeyType="search"
            autoCorrect={false}
            autoCapitalize="none"
          />
        </View>
      </View>

      {/* Filter toggle */}
      <View className="px-4 pb-2">
        <Pressable
          onPress={() => setShowFilters((v) => !v)}
          className={`flex-row items-center self-start min-h-[44px] px-3 py-2 rounded-lg ${
            filtersActive ? "bg-primary/20" : "bg-card border border-border"
          }`}
        >
          <SlidersHorizontal
            size={16}
            color={filtersActive ? "#3b82f6" : "#a1a1aa"}
          />
          <Text
            className={`ml-2 text-sm font-medium ${
              filtersActive ? "text-primary" : "text-muted-foreground"
            }`}
          >
            Filters{filtersActive ? " (active)" : ""}
          </Text>
        </Pressable>
      </View>

      {/* Filter section */}
      {showFilters && (
        <ExerciseFilters
          category={selectedCategory}
          muscle={selectedMuscle}
          onCategoryChange={setSelectedCategory}
          onMuscleChange={setSelectedMuscle}
        />
      )}

      {/* Loading state */}
      {isLoading && exercises.length === 0 ? (
        <View className="flex-1 items-center justify-center">
          <ActivityIndicator size="large" color="#3b82f6" />
        </View>
      ) : error ? (
        <View className="flex-1 items-center justify-center px-4">
          <Text className="text-destructive text-base text-center">
            Failed to load exercises. Pull down to retry.
          </Text>
        </View>
      ) : (
        /* Exercise list */
        <FlatList
          data={exercises}
          renderItem={renderItem}
          keyExtractor={keyExtractor}
          ItemSeparatorComponent={renderSeparator}
          ListEmptyComponent={renderEmpty}
          contentContainerStyle={{ paddingBottom: 100 }}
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
        onPress={() => setShowCreateModal(true)}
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

      {/* Create exercise modal */}
      <CreateExerciseModal
        visible={showCreateModal}
        onClose={() => setShowCreateModal(false)}
        onCreate={handleCreate}
      />
    </View>
  );
}
