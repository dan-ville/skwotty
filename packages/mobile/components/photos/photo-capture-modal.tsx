import { useState } from "react"
import { Modal, View, Text, TextInput, Pressable, Image, ActivityIndicator, KeyboardAvoidingView, Platform } from "react-native"
import * as ImagePicker from "expo-image-picker"

interface Props {
  visible: boolean
  onClose: () => void
  onSave: (uri: string, note?: string) => void
}

export function PhotoCaptureModal({ visible, onClose, onSave }: Props) {
  const [imageUri, setImageUri] = useState<string | null>(null)
  const [note, setNote] = useState("")
  const [saving, setSaving] = useState(false)

  const pickImage = async (useCamera: boolean) => {
    const options: ImagePicker.ImagePickerOptions = {
      quality: 0.8,
      allowsEditing: true,
      aspect: [3, 4],
    }

    const result = useCamera
      ? await ImagePicker.launchCameraAsync(options)
      : await ImagePicker.launchImageLibraryAsync(options)

    if (!result.canceled && result.assets[0]) {
      setImageUri(result.assets[0].uri)
    }
  }

  const handleSave = async () => {
    if (!imageUri) return
    setSaving(true)
    onSave(imageUri, note.trim() || undefined)
    // Reset
    setImageUri(null)
    setNote("")
    setSaving(false)
  }

  const handleClose = () => {
    setImageUri(null)
    setNote("")
    onClose()
  }

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet">
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        className="flex-1 bg-background"
      >
        <View className="flex-1 p-6 pt-12">
          <Text className="text-foreground text-2xl font-bold mb-6">
            Add Progress Photo
          </Text>

          {imageUri ? (
            // Preview mode
            <View className="flex-1">
              <Image
                source={{ uri: imageUri }}
                className="flex-1 rounded-xl"
                resizeMode="contain"
              />

              <View className="mt-4">
                <Text className="text-muted-foreground text-sm mb-1">Note (optional)</Text>
                <TextInput
                  className="bg-secondary text-foreground border border-border rounded-lg p-3"
                  value={note}
                  onChangeText={setNote}
                  placeholder="e.g., Week 4 front pose"
                  placeholderTextColor="#71717a"
                  multiline
                />
              </View>

              <View className="flex-row gap-3 mt-4">
                <Pressable
                  onPress={() => setImageUri(null)}
                  className="flex-1 bg-secondary rounded-lg p-4 items-center"
                >
                  <Text className="text-foreground font-medium">Retake</Text>
                </Pressable>
                <Pressable
                  onPress={handleSave}
                  disabled={saving}
                  className="flex-1 bg-primary rounded-lg p-4 items-center"
                  style={{ opacity: saving ? 0.5 : 1 }}
                >
                  {saving ? (
                    <ActivityIndicator color="white" />
                  ) : (
                    <Text className="text-white font-semibold">Save</Text>
                  )}
                </Pressable>
              </View>
            </View>
          ) : (
            // Capture mode
            <View className="flex-1 justify-center gap-4">
              <Pressable
                onPress={() => pickImage(true)}
                className="bg-primary rounded-xl p-5 items-center"
              >
                <Text className="text-white font-semibold text-lg">Take Photo</Text>
                <Text className="text-white/70 text-sm mt-1">Use your camera</Text>
              </Pressable>

              <Pressable
                onPress={() => pickImage(false)}
                className="bg-card border border-border rounded-xl p-5 items-center"
              >
                <Text className="text-foreground font-semibold text-lg">Choose from Library</Text>
                <Text className="text-muted-foreground text-sm mt-1">Pick an existing photo</Text>
              </Pressable>
            </View>
          )}

          <Pressable onPress={handleClose} className="mt-4 items-center py-2">
            <Text className="text-muted-foreground">Cancel</Text>
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  )
}
