import { useState } from "react";
import {
  View,
  Text,
  TextInput,
  Pressable,
  ScrollView,
  Switch,
  Modal,
  KeyboardAvoidingView,
  Platform,
} from "react-native";
import { X } from "lucide-react-native";
import { EXERCISE_CATEGORIES, EQUIPMENT_TYPES } from "@skwotty/core";
import type { CreateExerciseDto } from "@skwotty/core";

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

interface CreateExerciseModalProps {
  visible: boolean;
  onClose: () => void;
  onCreate: (input: CreateExerciseDto) => void;
}

function SelectPill({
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
      className={`min-h-[40px] px-3 py-1.5 rounded-full mr-2 mb-2 items-center justify-center ${
        selected ? "bg-primary" : "bg-card border border-border"
      }`}
    >
      <Text
        className={`text-sm capitalize ${
          selected ? "text-white font-medium" : "text-muted-foreground"
        }`}
      >
        {label}
      </Text>
    </Pressable>
  );
}

export function CreateExerciseModal({
  visible,
  onClose,
  onCreate,
}: CreateExerciseModalProps) {
  const [name, setName] = useState("");
  const [category, setCategory] = useState<(typeof EXERCISE_CATEGORIES)[number]>("compound");
  const [equipment, setEquipment] = useState<(typeof EQUIPMENT_TYPES)[number]>("barbell");
  const [primaryMuscles, setPrimaryMuscles] = useState<string[]>([]);
  const [secondaryMuscles, setSecondaryMuscles] = useState<string[]>([]);
  const [instructions, setInstructions] = useState("");
  const [isBodyweight, setIsBodyweight] = useState(false);

  const canSave = name.trim().length > 0 && primaryMuscles.length > 0;

  function toggleMuscle(
    muscle: string,
    list: string[],
    setList: (v: string[]) => void
  ) {
    if (list.includes(muscle)) {
      setList(list.filter((m) => m !== muscle));
    } else {
      setList([...list, muscle]);
    }
  }

  function handleSave() {
    if (!canSave) return;
    onCreate({
      name: name.trim(),
      category,
      equipment,
      primaryMuscles,
      secondaryMuscles,
      instructions: instructions.trim(),
      isBodyweight,
    });
    resetForm();
    onClose();
  }

  function resetForm() {
    setName("");
    setCategory("compound");
    setEquipment("barbell");
    setPrimaryMuscles([]);
    setSecondaryMuscles([]);
    setInstructions("");
    setIsBodyweight(false);
  }

  function handleClose() {
    resetForm();
    onClose();
  }

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="fullScreen"
      onRequestClose={handleClose}
    >
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        className="flex-1 bg-background"
      >
        {/* Header */}
        <View className="flex-row items-center justify-between px-4 pt-14 pb-4 border-b border-border">
          <Pressable
            onPress={handleClose}
            className="min-w-[44px] min-h-[44px] items-center justify-center"
          >
            <X size={24} color="#fafafa" />
          </Pressable>
          <Text className="text-foreground text-lg font-semibold">
            New Exercise
          </Text>
          <Pressable
            onPress={handleSave}
            disabled={!canSave}
            className={`min-w-[44px] min-h-[44px] items-center justify-center px-3 rounded-lg ${
              canSave ? "bg-primary" : "bg-primary/30"
            }`}
          >
            <Text
              className={`font-semibold ${
                canSave ? "text-white" : "text-white/40"
              }`}
            >
              Save
            </Text>
          </Pressable>
        </View>

        <ScrollView
          className="flex-1"
          contentContainerStyle={{ padding: 16, paddingBottom: 40 }}
          keyboardShouldPersistTaps="handled"
        >
          {/* Name */}
          <View className="mb-5">
            <Text className="text-muted-foreground text-xs font-medium mb-2">
              Name *
            </Text>
            <TextInput
              value={name}
              onChangeText={setName}
              placeholder="e.g. Barbell Curl"
              placeholderTextColor="#71717a"
              className="bg-card border border-border rounded-xl px-4 min-h-[48px] text-foreground text-base"
            />
          </View>

          {/* Category */}
          <View className="mb-5">
            <Text className="text-muted-foreground text-xs font-medium mb-2">
              Category
            </Text>
            <View className="flex-row flex-wrap">
              {EXERCISE_CATEGORIES.map((cat) => (
                <SelectPill
                  key={cat}
                  label={cat}
                  selected={category === cat}
                  onPress={() => setCategory(cat)}
                />
              ))}
            </View>
          </View>

          {/* Equipment */}
          <View className="mb-5">
            <Text className="text-muted-foreground text-xs font-medium mb-2">
              Equipment
            </Text>
            <View className="flex-row flex-wrap">
              {EQUIPMENT_TYPES.map((eq) => (
                <SelectPill
                  key={eq}
                  label={eq}
                  selected={equipment === eq}
                  onPress={() => setEquipment(eq)}
                />
              ))}
            </View>
          </View>

          {/* Primary Muscles */}
          <View className="mb-5">
            <Text className="text-muted-foreground text-xs font-medium mb-2">
              Primary Muscles * (at least 1)
            </Text>
            <View className="flex-row flex-wrap">
              {MUSCLE_GROUPS.map((m) => (
                <SelectPill
                  key={m}
                  label={m}
                  selected={primaryMuscles.includes(m)}
                  onPress={() =>
                    toggleMuscle(m, primaryMuscles, setPrimaryMuscles)
                  }
                />
              ))}
            </View>
          </View>

          {/* Secondary Muscles */}
          <View className="mb-5">
            <Text className="text-muted-foreground text-xs font-medium mb-2">
              Secondary Muscles (optional)
            </Text>
            <View className="flex-row flex-wrap">
              {MUSCLE_GROUPS.map((m) => (
                <SelectPill
                  key={m}
                  label={m}
                  selected={secondaryMuscles.includes(m)}
                  onPress={() =>
                    toggleMuscle(m, secondaryMuscles, setSecondaryMuscles)
                  }
                />
              ))}
            </View>
          </View>

          {/* Instructions */}
          <View className="mb-5">
            <Text className="text-muted-foreground text-xs font-medium mb-2">
              Instructions (optional)
            </Text>
            <TextInput
              value={instructions}
              onChangeText={setInstructions}
              placeholder="Describe how to perform this exercise..."
              placeholderTextColor="#71717a"
              multiline
              numberOfLines={4}
              textAlignVertical="top"
              className="bg-card border border-border rounded-xl px-4 py-3 min-h-[100px] text-foreground text-base"
            />
          </View>

          {/* Is Bodyweight */}
          <View className="flex-row items-center justify-between bg-card border border-border rounded-xl px-4 min-h-[52px]">
            <Text className="text-foreground text-base">Bodyweight Exercise</Text>
            <Switch
              value={isBodyweight}
              onValueChange={setIsBodyweight}
              trackColor={{ false: "#27272a", true: "#3b82f6" }}
              thumbColor="#fafafa"
            />
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </Modal>
  );
}
