import { useState } from "react"
import { View, Pressable } from "react-native"
import { SafeAreaView } from "react-native-safe-area-context"
import { Stack } from "expo-router"
import { Plus } from "lucide-react-native"
import { useProgressPhotos } from "../hooks/use-progress-photos"
import { PhotoGallery } from "../components/photos/photo-gallery"
import { PhotoCaptureModal } from "../components/photos/photo-capture-modal"

export default function PhotosScreen() {
  const { photos, isLoading, addPhoto, removePhoto } = useProgressPhotos()
  const [showCapture, setShowCapture] = useState(false)

  const handleSave = (uri: string, note?: string) => {
    addPhoto.mutate({ uri, note })
    setShowCapture(false)
  }

  return (
    <SafeAreaView className="flex-1 bg-background" edges={["bottom"]}>
      <Stack.Screen
        options={{
          title: "Progress Photos",
          headerStyle: { backgroundColor: "#09090b" },
          headerTintColor: "#fafafa",
        }}
      />

      <PhotoGallery
        photos={photos}
        onDelete={(id) => removePhoto.mutate(id)}
      />

      {/* FAB */}
      <Pressable
        onPress={() => setShowCapture(true)}
        className="absolute bottom-6 right-6 w-14 h-14 bg-primary rounded-full items-center justify-center shadow-lg"
        style={{ elevation: 5 }}
      >
        <Plus size={28} color="white" />
      </Pressable>

      <PhotoCaptureModal
        visible={showCapture}
        onClose={() => setShowCapture(false)}
        onSave={handleSave}
      />
    </SafeAreaView>
  )
}
