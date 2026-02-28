import { useState, useEffect, useCallback } from "react";
import { View, Text, TextInput, Pressable } from "react-native";
import { Check, X } from "lucide-react-native";
import * as Haptics from "expo-haptics";

interface SetData {
  id: string;
  setNumber: number;
  setType: string;
  weight: number | null;
  reps: number | null;
  rpe: number | null;
  rir: number | null;
  completed: boolean;
}

interface LiveSetRowProps {
  set: SetData;
  exerciseId: string;
  previousSet?: { weight: number | null; reps: number | null };
  isBodyweight: boolean;
  onUpdate: (data: Partial<SetData>) => void;
  onComplete: () => void;
  onDelete: () => void;
}

const SET_TYPE_LABELS: Record<string, string> = {
  warmup: "W",
  working: "",
  drop: "D",
  failure: "F",
};

export function LiveSetRow({
  set,
  exerciseId,
  previousSet,
  isBodyweight,
  onUpdate,
  onComplete,
  onDelete,
}: LiveSetRowProps) {
  const [weight, setWeight] = useState(
    set.weight != null ? String(set.weight) : ""
  );
  const [reps, setReps] = useState(
    set.reps != null ? String(set.reps) : ""
  );

  // Sync from server data when it changes
  useEffect(() => {
    setWeight(set.weight != null ? String(set.weight) : "");
  }, [set.weight]);

  useEffect(() => {
    setReps(set.reps != null ? String(set.reps) : "");
  }, [set.reps]);

  const handleWeightBlur = useCallback(() => {
    const parsed = weight.trim() === "" ? null : parseFloat(weight);
    if (parsed !== set.weight) {
      onUpdate({ weight: parsed });
    }
  }, [weight, set.weight, onUpdate]);

  const handleRepsBlur = useCallback(() => {
    const parsed = reps.trim() === "" ? null : parseInt(reps, 10);
    if (parsed !== set.reps) {
      onUpdate({ reps: parsed });
    }
  }, [reps, set.reps, onUpdate]);

  const handleFillFromPrevious = useCallback(() => {
    if (!previousSet) return;
    if (previousSet.weight != null) {
      setWeight(String(previousSet.weight));
    }
    if (previousSet.reps != null) {
      setReps(String(previousSet.reps));
    }
    // Sync to server
    onUpdate({
      weight: previousSet.weight ?? undefined,
      reps: previousSet.reps ?? undefined,
    });
  }, [previousSet, onUpdate]);

  const handleToggleComplete = useCallback(() => {
    if (set.completed) {
      // Un-complete the set
      onUpdate({ completed: false });
    } else {
      // Complete: sync weight/reps and mark complete
      const parsedWeight = weight.trim() === "" ? null : parseFloat(weight);
      const parsedReps = reps.trim() === "" ? null : parseInt(reps, 10);
      onUpdate({
        completed: true,
        weight: parsedWeight,
        reps: parsedReps,
      });
      onComplete();
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    }
  }, [set.completed, weight, reps, onUpdate, onComplete]);

  const typeLabel = SET_TYPE_LABELS[set.setType] ?? "";

  return (
    <View
      className={`flex-row items-center py-1.5 px-1 rounded-lg mb-1 ${
        set.completed ? "bg-green-500/10" : ""
      }`}
    >
      {/* Set number + type */}
      <View className="w-8 items-center justify-center">
        <Text className="text-muted-foreground text-sm font-mono font-medium">
          {typeLabel || set.setNumber}
        </Text>
      </View>

      {/* Previous set button */}
      <Pressable
        onPress={handleFillFromPrevious}
        disabled={!previousSet}
        className="w-14 items-center justify-center min-h-[44px]"
      >
        {previousSet ? (
          <Text
            className="text-muted-foreground text-xs font-mono text-center"
            numberOfLines={1}
          >
            {previousSet.weight ?? "-"}x{previousSet.reps ?? "-"}
          </Text>
        ) : (
          <Text className="text-muted-foreground/40 text-xs">--</Text>
        )}
      </Pressable>

      {/* Weight input */}
      <View className="flex-1 mx-1">
        <TextInput
          value={weight}
          onChangeText={setWeight}
          onBlur={handleWeightBlur}
          keyboardType="numeric"
          placeholder={isBodyweight ? "+0" : "0"}
          placeholderTextColor="#52525b"
          editable={!set.completed}
          className={`text-center font-mono text-base min-h-[44px] rounded-lg border ${
            set.completed
              ? "bg-green-500/5 border-green-500/20 text-green-400"
              : "bg-background border-border text-foreground"
          }`}
        />
      </View>

      {/* Reps input */}
      <View className="flex-1 mx-1">
        <TextInput
          value={reps}
          onChangeText={setReps}
          onBlur={handleRepsBlur}
          keyboardType="numeric"
          placeholder="0"
          placeholderTextColor="#52525b"
          editable={!set.completed}
          className={`text-center font-mono text-base min-h-[44px] rounded-lg border ${
            set.completed
              ? "bg-green-500/5 border-green-500/20 text-green-400"
              : "bg-background border-border text-foreground"
          }`}
        />
      </View>

      {/* Complete checkbox */}
      <Pressable
        onPress={handleToggleComplete}
        className={`w-10 h-10 rounded-full items-center justify-center border ${
          set.completed
            ? "bg-green-500 border-green-500"
            : "border-border bg-background"
        }`}
      >
        {set.completed ? (
          <Check size={18} color="#ffffff" strokeWidth={3} />
        ) : (
          <Check size={18} color="#52525b" />
        )}
      </Pressable>
    </View>
  );
}
