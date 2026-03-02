import { useState } from "react"
import { View, Text, ScrollView, Pressable, ActivityIndicator, Alert } from "react-native"
import { RefreshCw, Wifi, WifiOff, AlertCircle, Cloud, Camera } from "lucide-react-native"
import { router } from "expo-router"
import { useSync } from "../../lib/sync-context"
import { logoutFromSyncServer } from "../../lib/sync-account"
import { SyncLoginModal } from "../../components/sync/sync-login-modal"
import type { SyncAccount } from "@skwotty/core"

function formatTimeAgo(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime()
  const seconds = Math.floor(diff / 1000)
  if (seconds < 60) return "Just now"
  const minutes = Math.floor(seconds / 60)
  if (minutes < 60) return `${minutes}m ago`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `${hours}h ago`
  return `${Math.floor(hours / 24)}d ago`
}

export default function SettingsScreen() {
  const { state, account, isEnabled, lastSyncTime, syncNow, connect, disconnect } = useSync()
  const [showLogin, setShowLogin] = useState(false)
  const [syncing, setSyncing] = useState(false)

  const handleSyncNow = async () => {
    setSyncing(true)
    try {
      await syncNow()
    } finally {
      setSyncing(false)
    }
  }

  const handleDisconnect = () => {
    Alert.alert(
      "Disconnect Sync",
      "Your local data will be kept, but syncing will stop. You can reconnect later.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Disconnect",
          style: "destructive",
          onPress: async () => {
            await logoutFromSyncServer()
            await disconnect()
          },
        },
      ]
    )
  }

  const handleLoginSuccess = async (newAccount: SyncAccount) => {
    setShowLogin(false)
    await connect(newAccount)
  }

  // Sync status indicator
  const StatusIcon = () => {
    switch (state) {
      case "syncing":
        return <RefreshCw color="#3b82f6" size={20} />
      case "error":
        return <AlertCircle color="#ef4444" size={20} />
      case "offline":
        return <WifiOff color="#a1a1aa" size={20} />
      default:
        return <Wifi color="#22c55e" size={20} />
    }
  }

  const stateLabel = {
    idle: "Connected",
    syncing: "Syncing...",
    error: "Sync Error",
    offline: "Offline",
  }

  const stateColor = {
    idle: "text-green-500",
    syncing: "text-primary",
    error: "text-destructive",
    offline: "text-muted-foreground",
  }

  return (
    <ScrollView className="flex-1 bg-background">
      <View className="p-4 gap-6">
        {/* Sync Section */}
        <View>
          <Text className="text-muted-foreground text-sm font-semibold uppercase tracking-wider mb-3">
            Sync
          </Text>

          {isEnabled ? (
            <View className="bg-card rounded-xl border border-border overflow-hidden">
              {/* Status Row */}
              <View className="flex-row items-center justify-between p-4 border-b border-border">
                <View className="flex-row items-center gap-3">
                  <StatusIcon />
                  <View>
                    <Text className={`font-medium ${stateColor[state]}`}>
                      {stateLabel[state]}
                    </Text>
                    {lastSyncTime && (
                      <Text className="text-muted-foreground text-xs mt-0.5">
                        Last synced: {formatTimeAgo(lastSyncTime)}
                      </Text>
                    )}
                  </View>
                </View>

                <Pressable
                  onPress={handleSyncNow}
                  disabled={syncing || state === "syncing"}
                  className="bg-secondary rounded-lg px-4 py-2"
                  style={{ opacity: syncing || state === "syncing" ? 0.5 : 1 }}
                >
                  {syncing || state === "syncing" ? (
                    <ActivityIndicator color="#3b82f6" size="small" />
                  ) : (
                    <Text className="text-foreground text-sm font-medium">Sync Now</Text>
                  )}
                </Pressable>
              </View>

              {/* Server Info */}
              <View className="p-4 border-b border-border">
                <Text className="text-muted-foreground text-xs">Server</Text>
                <Text className="text-foreground text-sm mt-0.5">{account?.serverUrl}</Text>
              </View>

              {/* Account Info */}
              <View className="p-4 border-b border-border">
                <Text className="text-muted-foreground text-xs">Account</Text>
                <Text className="text-foreground text-sm mt-0.5">{account?.userId?.slice(0, 8)}...</Text>
              </View>

              {/* Disconnect */}
              <Pressable onPress={handleDisconnect} className="p-4">
                <Text className="text-destructive font-medium">Disconnect</Text>
              </Pressable>
            </View>
          ) : (
            <Pressable
              onPress={() => setShowLogin(true)}
              className="bg-card rounded-xl border border-border p-4 flex-row items-center gap-3"
            >
              <Cloud color="#3b82f6" size={24} />
              <View className="flex-1">
                <Text className="text-foreground font-medium">Connect to Sync Server</Text>
                <Text className="text-muted-foreground text-sm mt-0.5">
                  Sync your workouts across devices
                </Text>
              </View>
            </Pressable>
          )}
        </View>

        {/* Photos Section */}
        <View>
          <Text className="text-muted-foreground text-sm font-semibold uppercase tracking-wider mb-3">
            Photos
          </Text>
          <Pressable
            onPress={() => router.push("/photos")}
            className="bg-card rounded-xl border border-border p-4 flex-row items-center gap-3"
          >
            <Camera color="#3b82f6" size={24} />
            <View className="flex-1">
              <Text className="text-foreground font-medium">Progress Photos</Text>
              <Text className="text-muted-foreground text-sm mt-0.5">
                Track your physique over time
              </Text>
            </View>
          </Pressable>
        </View>

        {/* About Section */}
        <View>
          <Text className="text-muted-foreground text-sm font-semibold uppercase tracking-wider mb-3">
            About
          </Text>

          <View className="bg-card rounded-xl border border-border overflow-hidden">
            <View className="p-4 border-b border-border">
              <Text className="text-muted-foreground text-xs">Version</Text>
              <Text className="text-foreground text-sm mt-0.5">0.1.0</Text>
            </View>
            <View className="p-4">
              <Text className="text-muted-foreground text-xs">App</Text>
              <Text className="text-foreground text-sm mt-0.5">Skwotty</Text>
            </View>
          </View>
        </View>
      </View>

      {/* Login Modal */}
      <SyncLoginModal
        visible={showLogin}
        onClose={() => setShowLogin(false)}
        onSuccess={handleLoginSuccess}
      />
    </ScrollView>
  )
}
