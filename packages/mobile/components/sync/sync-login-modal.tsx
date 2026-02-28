import { useState } from "react"
import { Modal, View, Text, TextInput, Pressable, ActivityIndicator, KeyboardAvoidingView, Platform } from "react-native"
import type { SyncAccount } from "@skwotty/core"
import { loginToSyncServer, signupToSyncServer } from "../../lib/sync-account"

interface Props {
  visible: boolean
  onClose: () => void
  onSuccess: (account: SyncAccount) => void
}

export function SyncLoginModal({ visible, onClose, onSuccess }: Props) {
  const [mode, setMode] = useState<"login" | "signup">("login")
  const [serverUrl, setServerUrl] = useState("https://sync.skwotty.app")
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const handleSubmit = async () => {
    setError(null)
    setLoading(true)
    try {
      const fn = mode === "login" ? loginToSyncServer : signupToSyncServer
      const account = await fn(serverUrl.replace(/\/+$/, ""), email.trim(), password)
      onSuccess(account)
      // Reset form
      setEmail("")
      setPassword("")
      setError(null)
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong")
    } finally {
      setLoading(false)
    }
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
            {mode === "login" ? "Connect to Sync" : "Create Sync Account"}
          </Text>
          <Text className="text-muted-foreground mb-8">
            Sync your workouts across devices
          </Text>

          {/* Form */}
          <View className="gap-4">
            <View>
              <Text className="text-muted-foreground text-sm mb-1">Server URL</Text>
              <TextInput
                className="bg-secondary text-foreground border border-border rounded-lg p-3"
                value={serverUrl}
                onChangeText={setServerUrl}
                placeholder="https://sync.skwotty.app"
                placeholderTextColor="#71717a"
                autoCapitalize="none"
                autoCorrect={false}
              />
            </View>

            <View>
              <Text className="text-muted-foreground text-sm mb-1">Email</Text>
              <TextInput
                className="bg-secondary text-foreground border border-border rounded-lg p-3"
                value={email}
                onChangeText={setEmail}
                placeholder="you@example.com"
                placeholderTextColor="#71717a"
                keyboardType="email-address"
                autoCapitalize="none"
                autoCorrect={false}
              />
            </View>

            <View>
              <Text className="text-muted-foreground text-sm mb-1">Password</Text>
              <TextInput
                className="bg-secondary text-foreground border border-border rounded-lg p-3"
                value={password}
                onChangeText={setPassword}
                placeholder="••••••••"
                placeholderTextColor="#71717a"
                secureTextEntry
              />
            </View>
          </View>

          {/* Error */}
          {error && (
            <Text className="text-destructive mt-4">{error}</Text>
          )}

          {/* Submit */}
          <Pressable
            onPress={handleSubmit}
            disabled={loading || !email || !password}
            className="bg-primary rounded-lg p-4 mt-6 items-center"
            style={{ opacity: loading || !email || !password ? 0.5 : 1 }}
          >
            {loading ? (
              <ActivityIndicator color="white" />
            ) : (
              <Text className="text-white font-semibold text-base">
                {mode === "login" ? "Login" : "Create Account"}
              </Text>
            )}
          </Pressable>

          {/* Toggle mode */}
          <Pressable
            onPress={() => { setMode(mode === "login" ? "signup" : "login"); setError(null) }}
            className="mt-4 items-center"
          >
            <Text className="text-primary">
              {mode === "login" ? "Don't have an account? Create one" : "Already have an account? Login"}
            </Text>
          </Pressable>

          {/* Cancel */}
          <Pressable onPress={onClose} className="mt-6 items-center">
            <Text className="text-muted-foreground">Cancel</Text>
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  )
}
