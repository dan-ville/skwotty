import { View, Text, Pressable } from "react-native";
import { Timer, SkipForward } from "lucide-react-native";
import { formatDuration } from "../../lib/format";

interface RestTimerBannerProps {
  seconds: number;
  onSkip: () => void;
}

export function RestTimerBanner({ seconds, onSkip }: RestTimerBannerProps) {
  return (
    <View className="bg-primary/20 rounded-lg mx-4 my-2 p-3 flex-row items-center">
      <Timer size={20} color="#3b82f6" />

      <Text className="text-primary text-sm font-medium ml-2">Rest</Text>

      <Text className="text-primary font-mono text-lg font-bold ml-auto mr-3">
        {formatDuration(seconds)}
      </Text>

      <Pressable
        onPress={onSkip}
        className="min-w-[44px] min-h-[44px] items-center justify-center bg-primary/20 rounded-lg px-3"
      >
        <SkipForward size={18} color="#3b82f6" />
      </Pressable>
    </View>
  );
}
