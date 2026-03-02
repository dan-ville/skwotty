import { useState } from "react"
import { View, Text, Image, FlatList, Pressable, Modal, Alert, Dimensions } from "react-native"
import { Trash2, X } from "lucide-react-native"
import type { ProgressPhoto } from "../../lib/photo-storage"

interface Props {
  photos: ProgressPhoto[]
  onDelete: (id: string) => void
}

const COLUMN_COUNT = 3
const SCREEN_WIDTH = Dimensions.get("window").width
const ITEM_SIZE = (SCREEN_WIDTH - 32 - (COLUMN_COUNT - 1) * 4) / COLUMN_COUNT // 32 = padding, 4 = gap

export function PhotoGallery({ photos, onDelete }: Props) {
  const [selected, setSelected] = useState<ProgressPhoto | null>(null)

  const handleDelete = (photo: ProgressPhoto) => {
    Alert.alert(
      "Delete Photo",
      "This photo will be permanently deleted.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: () => {
            onDelete(photo.id)
            setSelected(null)
          },
        },
      ]
    )
  }

  const formatDate = (iso: string) => {
    const d = new Date(iso)
    return d.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })
  }

  if (photos.length === 0) {
    return (
      <View className="flex-1 items-center justify-center py-20">
        <Text className="text-muted-foreground text-base">No progress photos yet</Text>
        <Text className="text-muted-foreground text-sm mt-1">
          Take your first photo to start tracking
        </Text>
      </View>
    )
  }

  return (
    <>
      <FlatList
        data={photos}
        numColumns={COLUMN_COUNT}
        keyExtractor={(item) => item.id}
        contentContainerStyle={{ padding: 16, gap: 4 }}
        columnWrapperStyle={{ gap: 4 }}
        renderItem={({ item }) => (
          <Pressable onPress={() => setSelected(item)}>
            <View style={{ width: ITEM_SIZE, height: ITEM_SIZE * 1.33 }}>
              <Image
                source={{ uri: item.uri }}
                style={{ width: "100%", height: "100%", borderRadius: 8 }}
                resizeMode="cover"
              />
              <View className="absolute bottom-0 left-0 right-0 bg-black/60 px-1 py-0.5 rounded-b-lg">
                <Text className="text-white text-[10px] text-center">
                  {formatDate(item.date)}
                </Text>
              </View>
            </View>
          </Pressable>
        )}
      />

      {/* Full-screen preview */}
      {selected && (
        <Modal visible animationType="fade" transparent>
          <View className="flex-1 bg-black">
            {/* Close button */}
            <Pressable
              onPress={() => setSelected(null)}
              className="absolute top-12 left-4 z-10 w-10 h-10 items-center justify-center bg-black/50 rounded-full"
            >
              <X size={20} color="white" />
            </Pressable>

            {/* Delete button */}
            <Pressable
              onPress={() => handleDelete(selected)}
              className="absolute top-12 right-4 z-10 w-10 h-10 items-center justify-center bg-black/50 rounded-full"
            >
              <Trash2 size={20} color="#ef4444" />
            </Pressable>

            {/* Photo */}
            <Image
              source={{ uri: selected.uri }}
              className="flex-1"
              resizeMode="contain"
            />

            {/* Info bar */}
            <View className="px-4 py-3 bg-black/80">
              <Text className="text-white font-medium">
                {formatDate(selected.date)}
              </Text>
              {selected.note && (
                <Text className="text-white/70 text-sm mt-1">{selected.note}</Text>
              )}
            </View>
          </View>
        </Modal>
      )}
    </>
  )
}
