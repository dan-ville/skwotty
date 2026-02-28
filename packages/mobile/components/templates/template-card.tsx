import { View, Text, Pressable, ScrollView, Alert } from "react-native";
import { Play, Trash2 } from "lucide-react-native";

interface TemplateExercise {
  id: string;
  exerciseId: string;
  order: number;
  exercise: {
    id: string;
    name: string;
    category: string;
  } | null;
  sets: { id: string }[];
}

interface Template {
  id: string;
  name: string;
  description: string;
  lastUsedAt: string | null;
  exercises: TemplateExercise[];
}

interface TemplateCardProps {
  template: Template;
  onStartWorkout: (templateId: string) => void;
  onDelete: (templateId: string) => void;
}

function formatLastUsed(dateStr: string | null): string {
  if (!dateStr) return "Never used";
  const date = new Date(dateStr);
  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));

  if (diffDays === 0) return "Used today";
  if (diffDays === 1) return "Used yesterday";
  if (diffDays < 7) return `Used ${diffDays} days ago`;

  return `Used ${date.toLocaleDateString("en-US", { month: "short", day: "numeric" })}`;
}

export function TemplateCard({ template, onStartWorkout, onDelete }: TemplateCardProps) {
  const handleDelete = () => {
    Alert.alert(
      "Delete Template",
      `Are you sure you want to delete "${template.name}"? This cannot be undone.`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: () => onDelete(template.id),
        },
      ]
    );
  };

  return (
    <View className="bg-card rounded-xl border border-border p-4 mb-3">
      {/* Template name */}
      <Text className="text-foreground text-lg font-semibold" numberOfLines={1}>
        {template.name}
      </Text>

      {/* Description */}
      {template.description ? (
        <Text className="text-muted-foreground text-sm mt-1" numberOfLines={2}>
          {template.description}
        </Text>
      ) : null}

      {/* Exercise pills */}
      {template.exercises.length > 0 && (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          className="mt-3"
          contentContainerStyle={{ gap: 8 }}
        >
          {template.exercises.map((ex) => (
            <View
              key={ex.id}
              className="bg-background border border-border rounded-lg px-3 py-1.5"
            >
              <Text className="text-muted-foreground text-xs" numberOfLines={1}>
                {ex.exercise?.name ?? "Unknown"} {"\u00B7"} {ex.sets.length}{" "}
                {ex.sets.length === 1 ? "set" : "sets"}
              </Text>
            </View>
          ))}
        </ScrollView>
      )}

      {/* Last used */}
      <Text className="text-muted-foreground text-xs mt-3">
        {formatLastUsed(template.lastUsedAt)}
      </Text>

      {/* Action row */}
      <View className="flex-row items-center mt-3 gap-3">
        <Pressable
          onPress={() => onStartWorkout(template.id)}
          className="flex-1 flex-row items-center justify-center bg-primary rounded-lg px-4 py-3 min-h-[44px] active:bg-primary/80"
        >
          <Play size={18} color="#ffffff" />
          <Text className="text-white font-semibold ml-2">Start Workout</Text>
        </Pressable>

        <Pressable
          onPress={handleDelete}
          className="min-w-[44px] min-h-[44px] items-center justify-center rounded-lg active:bg-destructive/10"
        >
          <Trash2 size={20} color="#ef4444" />
        </Pressable>
      </View>
    </View>
  );
}
