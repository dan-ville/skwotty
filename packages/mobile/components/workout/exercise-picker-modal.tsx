import { useState, useCallback, useMemo } from "react";
import {
  View,
  Text,
  TextInput,
  FlatList,
  Pressable,
  Modal,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Search, X, Dumbbell } from "lucide-react-native";
import { useExercises } from "../../hooks/use-exercises";

interface ExercisePickerModalProps {
  visible: boolean;
  onClose: () => void;
  onSelect: (exerciseId: string) => void;
}

export function ExercisePickerModal({
  visible,
  onClose,
  onSelect,
}: ExercisePickerModalProps) {
  const [searchText, setSearchText] = useState("");

  const searchQuery = useMemo(
    () => (searchText.trim().length > 0 ? searchText.trim() : undefined),
    [searchText]
  );

  const { data: exercises, isLoading } = useExercises({ search: searchQuery });

  const handleSelect = useCallback(
    (exerciseId: string) => {
      onSelect(exerciseId);
      setSearchText("");
    },
    [onSelect]
  );

  const handleClose = useCallback(() => {
    setSearchText("");
    onClose();
  }, [onClose]);

  const renderItem = useCallback(
    ({ item }: { item: any }) => {
      let subtitle = "";
      try {
        const muscles = JSON.parse(item.primaryMuscles);
        if (Array.isArray(muscles) && muscles.length > 0) {
          const equipment =
            item.equipment.charAt(0).toUpperCase() + item.equipment.slice(1);
          subtitle = [equipment, muscles.join(", ")].filter(Boolean).join(" \u00B7 ");
        }
      } catch {
        // ignore
      }

      return (
        <Pressable
          onPress={() => handleSelect(item.id)}
          className="flex-row items-center px-4 py-3 min-h-[60px] active:bg-card/80"
        >
          <View className="w-10 h-10 rounded-lg bg-card border border-border items-center justify-center mr-3">
            <Dumbbell size={18} color="#a1a1aa" />
          </View>
          <View className="flex-1">
            <Text
              className="text-foreground text-base font-medium"
              numberOfLines={1}
            >
              {item.name}
            </Text>
            {subtitle ? (
              <Text
                className="text-muted-foreground text-sm mt-0.5"
                numberOfLines={1}
              >
                {subtitle}
              </Text>
            ) : null}
          </View>
        </Pressable>
      );
    },
    [handleSelect]
  );

  const keyExtractor = useCallback((item: any) => item.id, []);

  const renderSeparator = useCallback(
    () => <View className="h-px bg-border mx-4" />,
    []
  );

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={handleClose}
    >
      <SafeAreaView className="flex-1 bg-background">
        {/* Header */}
        <View className="flex-row items-center px-4 py-3 border-b border-border">
          <Text className="flex-1 text-foreground text-lg font-semibold">
            Add Exercise
          </Text>
          <Pressable
            onPress={handleClose}
            className="min-w-[44px] min-h-[44px] items-center justify-center"
          >
            <X size={24} color="#e4e4e7" />
          </Pressable>
        </View>

        {/* Search */}
        <View className="px-4 pt-3 pb-2">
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
              autoFocus
            />
          </View>
        </View>

        {/* Exercise list */}
        <FlatList
          data={exercises}
          renderItem={renderItem}
          keyExtractor={keyExtractor}
          ItemSeparatorComponent={renderSeparator}
          contentContainerStyle={{ paddingBottom: 40 }}
          keyboardShouldPersistTaps="handled"
          ListEmptyComponent={
            !isLoading ? (
              <View className="items-center justify-center py-20">
                <Text className="text-muted-foreground text-base">
                  {searchQuery ? "No exercises match your search" : "No exercises available"}
                </Text>
              </View>
            ) : null
          }
        />
      </SafeAreaView>
    </Modal>
  );
}
