import { useState, useCallback } from "react";
import {
  View,
  Text,
  ScrollView,
  Pressable,
  Alert,
  ActivityIndicator,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useLocalSearchParams, router } from "expo-router";
import { useKeepAwake } from "expo-keep-awake";
import { ArrowLeft, Clock, CheckCircle } from "lucide-react-native";
import { useWorkout } from "../../../hooks/use-workout";
import { useTimer } from "../../../hooks/use-timer";
import { useRestTimer } from "../../../hooks/use-rest-timer";
import { formatDuration } from "../../../lib/format";
import { LiveExerciseCard } from "../../../components/workout/live-exercise-card";
import { RestTimerBanner } from "../../../components/workout/rest-timer-banner";
import { ExercisePickerModal } from "../../../components/workout/exercise-picker-modal";

export default function LiveWorkoutScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  useKeepAwake();

  const [showExercisePicker, setShowExercisePicker] = useState(false);

  const workout = useWorkout(id!, {
    onComplete: () => router.replace("/(tabs)"),
  });

  const { isResting, restSeconds, startRest, skipRest } = useRestTimer();

  const startTime = workout.data?.startedAt
    ? new Date(workout.data.startedAt).getTime()
    : Date.now();
  const elapsed = Math.floor((Date.now() - startTime) / 1000);
  const { seconds: timerSeconds } = useTimer(
    workout.data?.status === "in_progress",
    elapsed
  );

  const handleFinish = useCallback(() => {
    Alert.alert(
      "Finish Workout",
      "Are you sure you want to finish this workout?",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Finish",
          onPress: () => workout.complete.mutate(),
        },
      ]
    );
  }, [workout.complete]);

  const handleCancel = useCallback(() => {
    Alert.alert(
      "Cancel Workout",
      "This will delete the workout and all recorded sets. This cannot be undone.",
      [
        { text: "Keep Going", style: "cancel" },
        {
          text: "Cancel Workout",
          style: "destructive",
          onPress: () => {
            workout.cancel.mutate();
            router.replace("/(tabs)");
          },
        },
      ]
    );
  }, [workout.cancel]);

  const handleAddExercise = useCallback(
    (exerciseId: string) => {
      workout.addExercise.mutate({ exerciseId });
      setShowExercisePicker(false);
    },
    [workout.addExercise]
  );

  const handleRemoveExercise = useCallback(
    (exerciseId: string) => {
      Alert.alert(
        "Remove Exercise",
        "Remove this exercise and all its sets from the workout?",
        [
          { text: "Cancel", style: "cancel" },
          {
            text: "Remove",
            style: "destructive",
            onPress: () => workout.removeExercise.mutate(exerciseId),
          },
        ]
      );
    },
    [workout.removeExercise]
  );

  // Loading state
  if (workout.isLoading) {
    return (
      <SafeAreaView className="flex-1 bg-background items-center justify-center">
        <ActivityIndicator size="large" color="#3b82f6" />
      </SafeAreaView>
    );
  }

  // Error state
  if (workout.error || !workout.data) {
    return (
      <SafeAreaView className="flex-1 bg-background items-center justify-center px-4">
        <Text className="text-destructive text-base text-center">
          Failed to load workout.
        </Text>
        <Pressable
          onPress={() => router.back()}
          className="mt-4 px-4 py-2 bg-card rounded-lg border border-border min-h-[44px] justify-center"
        >
          <Text className="text-foreground text-base">Go Back</Text>
        </Pressable>
      </SafeAreaView>
    );
  }

  const exercises = workout.data.exercises ?? [];

  return (
    <SafeAreaView className="flex-1 bg-background">
      {/* Header */}
      <View className="flex-row items-center px-4 py-3 border-b border-border">
        {/* Back button */}
        <Pressable
          onPress={() => router.back()}
          className="min-w-[44px] min-h-[44px] items-center justify-center mr-2"
          hitSlop={8}
        >
          <ArrowLeft size={24} color="#e4e4e7" />
        </Pressable>

        {/* Workout name */}
        <Text
          className="flex-1 text-foreground text-lg font-semibold"
          numberOfLines={1}
        >
          {workout.data.name || "Workout"}
        </Text>

        {/* Timer */}
        <View className="flex-row items-center mr-3">
          <Clock size={16} color="#a1a1aa" />
          <Text className="text-muted-foreground font-mono text-sm ml-1">
            {formatDuration(timerSeconds)}
          </Text>
        </View>

        {/* Finish button */}
        <Pressable
          onPress={handleFinish}
          disabled={workout.complete.isPending}
          className="flex-row items-center bg-primary px-4 min-h-[44px] rounded-lg active:bg-primary/80"
        >
          <CheckCircle size={18} color="#ffffff" />
          <Text className="text-white font-semibold ml-1.5">Finish</Text>
        </Pressable>
      </View>

      {/* Rest Timer Banner */}
      {isResting && (
        <RestTimerBanner seconds={restSeconds} onSkip={skipRest} />
      )}

      {/* Exercise list */}
      <ScrollView
        className="flex-1"
        contentContainerStyle={{ padding: 16, paddingBottom: 100 }}
        keyboardShouldPersistTaps="handled"
      >
        {exercises.map((exercise: any) => (
          <LiveExerciseCard
            key={exercise.id}
            exercise={exercise}
            workoutId={id!}
            onStartRest={startRest}
            onUpdateSet={({ exerciseId, setId, data }) =>
              workout.updateSet.mutate({ exerciseId, setId, data })
            }
            onAddSet={({ exerciseId }) =>
              workout.addSet.mutate({ exerciseId })
            }
            onDeleteSet={({ exerciseId, setId }) =>
              workout.deleteSet.mutate({ exerciseId, setId })
            }
            onRemove={() => handleRemoveExercise(exercise.id)}
          />
        ))}

        {/* Add Exercise button */}
        <Pressable
          onPress={() => setShowExercisePicker(true)}
          className="min-h-[48px] items-center justify-center bg-card border border-dashed border-border rounded-xl mt-2 active:bg-card/80"
        >
          <Text className="text-primary text-base font-semibold">
            + Add Exercise
          </Text>
        </Pressable>

        {/* Cancel Workout button */}
        <Pressable
          onPress={handleCancel}
          className="min-h-[44px] items-center justify-center mt-6 mb-4"
        >
          <Text className="text-destructive text-sm">Cancel Workout</Text>
        </Pressable>
      </ScrollView>

      {/* Exercise Picker Modal */}
      <ExercisePickerModal
        visible={showExercisePicker}
        onClose={() => setShowExercisePicker(false)}
        onSelect={handleAddExercise}
      />
    </SafeAreaView>
  );
}
