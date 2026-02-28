import { View, Text, Pressable, Alert } from "react-native";
import { Dumbbell, ChevronRight, Trash2 } from "lucide-react-native";

interface Exercise {
  id: string;
  name: string;
  category: string;
  primaryMuscles: string;
  secondaryMuscles: string;
  equipment: string;
  isCustom: boolean;
  isBodyweight: boolean;
}

interface ExerciseListItemProps {
  exercise: Exercise;
  onDelete?: (id: string) => void;
}

function formatMuscles(musclesJson: string): string {
  try {
    const arr = JSON.parse(musclesJson);
    if (Array.isArray(arr) && arr.length > 0) {
      return arr.join(", ");
    }
  } catch {
    if (musclesJson && musclesJson !== "[]") {
      return musclesJson;
    }
  }
  return "";
}

function formatEquipment(equipment: string): string {
  return equipment.charAt(0).toUpperCase() + equipment.slice(1);
}

export function ExerciseListItem({ exercise, onDelete }: ExerciseListItemProps) {
  const muscles = formatMuscles(exercise.primaryMuscles);
  const equipment = formatEquipment(exercise.equipment);
  const subtitle = [equipment, muscles].filter(Boolean).join(" \u00B7 ");

  const handleLongPress = () => {
    if (!exercise.isCustom || !onDelete) return;
    Alert.alert(
      "Delete Exercise",
      `Are you sure you want to delete "${exercise.name}"?`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: () => onDelete(exercise.id),
        },
      ]
    );
  };

  return (
    <Pressable
      onLongPress={handleLongPress}
      className="flex-row items-center px-4 py-3 min-h-[60px] active:bg-card/80"
    >
      {/* Icon */}
      <View className="w-10 h-10 rounded-lg bg-card border border-border items-center justify-center mr-3">
        <Dumbbell size={18} color="#a1a1aa" />
      </View>

      {/* Content */}
      <View className="flex-1 mr-2">
        <View className="flex-row items-center gap-2">
          <Text className="text-foreground text-base font-medium" numberOfLines={1}>
            {exercise.name}
          </Text>
          {exercise.isCustom && (
            <View className="bg-primary/20 px-2 py-0.5 rounded">
              <Text className="text-primary text-xs font-medium">Custom</Text>
            </View>
          )}
        </View>
        {subtitle ? (
          <Text className="text-muted-foreground text-sm mt-0.5" numberOfLines={1}>
            {subtitle}
          </Text>
        ) : null}
      </View>

      {/* Actions */}
      {exercise.isCustom && onDelete ? (
        <Pressable
          onPress={() => handleLongPress()}
          hitSlop={8}
          className="p-2 min-w-[44px] min-h-[44px] items-center justify-center"
        >
          <Trash2 size={18} color="#ef4444" />
        </Pressable>
      ) : (
        <ChevronRight size={18} color="#a1a1aa" />
      )}
    </Pressable>
  );
}
