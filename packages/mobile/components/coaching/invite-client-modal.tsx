import { useState } from "react"
import { Modal, View, Text, TextInput, Pressable, ActivityIndicator, KeyboardAvoidingView, Platform } from "react-native"

interface Props {
  visible: boolean
  onClose: () => void
  onInvite: (email: string) => void
  loading: boolean
  error: string | null
}

export function InviteClientModal({ visible, onClose, onInvite, loading, error }: Props) {
  const [email, setEmail] = useState("")

  const handleSend = () => {
    const trimmed = email.trim()
    if (!trimmed) return
    onInvite(trimmed)
  }

  const handleClose = () => {
    setEmail("")
    onClose()
  }

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet">
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        className="flex-1 bg-background"
      >
        <View className="flex-1 p-6 pt-12">
          {/* Header */}
          <Text className="text-foreground text-2xl font-bold mb-2">
            Invite Client
          </Text>
          <Text className="text-muted-foreground mb-8">
            Invites work when connected to sync server
          </Text>

          {/* Email input */}
          <View>
            <Text className="text-muted-foreground text-sm mb-1">Client Email</Text>
            <TextInput
              className="bg-secondary text-foreground border border-border rounded-lg p-3"
              value={email}
              onChangeText={setEmail}
              placeholder="client@example.com"
              placeholderTextColor="#71717a"
              keyboardType="email-address"
              autoCapitalize="none"
              autoCorrect={false}
            />
          </View>

          {/* Error */}
          {error && (
            <Text className="text-destructive mt-4">{error}</Text>
          )}

          {/* Send button */}
          <Pressable
            onPress={handleSend}
            disabled={loading || !email.trim()}
            className="bg-primary rounded-lg p-4 mt-6 items-center"
            style={{ opacity: loading || !email.trim() ? 0.5 : 1 }}
          >
            {loading ? (
              <ActivityIndicator color="white" />
            ) : (
              <Text className="text-white font-semibold text-base">Send Invite</Text>
            )}
          </Pressable>

          {/* Cancel */}
          <Pressable onPress={handleClose} className="mt-6 items-center">
            <Text className="text-muted-foreground">Cancel</Text>
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  )
}
