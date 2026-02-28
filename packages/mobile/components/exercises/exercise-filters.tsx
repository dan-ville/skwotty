import { View, Text, ScrollView, Pressable } from "react-native";
import { EXERCISE_CATEGORIES } from "@skwotty/core";

const MUSCLE_GROUPS = [
  "Chest",
  "Back",
  "Lats",
  "Shoulders",
  "Biceps",
  "Triceps",
  "Quadriceps",
  "Hamstrings",
  "Glutes",
  "Core",
  "Calves",
  "Traps",
  "Forearms",
  "Abs",
] as const;

interface ExerciseFiltersProps {
  category: string | undefined;
  muscle: string | undefined;
  onCategoryChange: (category: string | undefined) => void;
  onMuscleChange: (muscle: string | undefined) => void;
}

function Pill({
  label,
  selected,
  onPress,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      className={`min-h-[44px] px-4 rounded-full items-center justify-center mr-2 ${
        selected ? "bg-primary" : "bg-card border border-border"
      }`}
    >
      <Text
        className={`text-sm font-medium capitalize ${
          selected ? "text-white" : "text-muted-foreground"
        }`}
      >
        {label}
      </Text>
    </Pressable>
  );
}

export function ExerciseFilters({
  category,
  muscle,
  onCategoryChange,
  onMuscleChange,
}: ExerciseFiltersProps) {
  return (
    <View className="gap-3 pb-3">
      {/* Category pills */}
      <View>
        <Text className="text-muted-foreground text-xs font-medium mb-2 px-4">
          Category
        </Text>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ paddingHorizontal: 16 }}
        >
          <Pill
            label="All"
            selected={category === undefined}
            onPress={() => onCategoryChange(undefined)}
          />
          {EXERCISE_CATEGORIES.map((cat) => (
            <Pill
              key={cat}
              label={cat}
              selected={category === cat}
              onPress={() =>
                onCategoryChange(category === cat ? undefined : cat)
              }
            />
          ))}
        </ScrollView>
      </View>

      {/* Muscle group pills */}
      <View>
        <Text className="text-muted-foreground text-xs font-medium mb-2 px-4">
          Muscle Group
        </Text>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ paddingHorizontal: 16 }}
        >
          <Pill
            label="All"
            selected={muscle === undefined}
            onPress={() => onMuscleChange(undefined)}
          />
          {MUSCLE_GROUPS.map((m) => (
            <Pill
              key={m}
              label={m}
              selected={muscle === m}
              onPress={() => onMuscleChange(muscle === m ? undefined : m)}
            />
          ))}
        </ScrollView>
      </View>
    </View>
  );
}
