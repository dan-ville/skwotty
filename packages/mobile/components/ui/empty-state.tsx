import { View, Text } from "react-native"
import type { LucideIcon } from "lucide-react-native"

interface Props {
  icon?: LucideIcon
  title: string
  subtitle?: string
}

export function EmptyState({ icon: Icon, title, subtitle }: Props) {
  return (
    <View className="flex-1 items-center justify-center px-6 py-20">
      {Icon && <Icon size={48} color="#52525b" />}
      <Text className="text-muted-foreground text-base font-medium mt-4">{title}</Text>
      {subtitle && (
        <Text className="text-muted-foreground text-sm text-center mt-1 opacity-70">{subtitle}</Text>
      )}
    </View>
  )
}
