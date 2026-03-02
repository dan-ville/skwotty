import { useState } from "react"
import { View, Text, ScrollView, Pressable, ActivityIndicator } from "react-native"
import { SafeAreaView } from "react-native-safe-area-context"
import { Stack } from "expo-router"
import { Plus } from "lucide-react-native"
import { useCoaching } from "../hooks/use-coaching"
import { ClientCard } from "../components/coaching/client-card"
import { InviteCard } from "../components/coaching/invite-card"
import { InviteClientModal } from "../components/coaching/invite-client-modal"

export default function CoachingScreen() {
  const { clients, invites, isLoading, invite, accept, decline } = useCoaching()
  const [showInvite, setShowInvite] = useState(false)
  const [inviteError, setInviteError] = useState<string | null>(null)

  const handleInvite = async (email: string) => {
    setInviteError(null)
    try {
      await invite.mutateAsync(email)
      setShowInvite(false)
    } catch (e) {
      setInviteError(e instanceof Error ? e.message : "Failed to send invite")
    }
  }

  // Separate received invites into pending (actionable)
  const pendingReceived = (invites.received ?? []).filter((i: any) => i.status === "pending")

  return (
    <SafeAreaView className="flex-1 bg-background" edges={["bottom"]}>
      <Stack.Screen options={{
        title: "Coaching",
        headerStyle: { backgroundColor: "#09090b" },
        headerTintColor: "#fafafa",
      }} />

      {isLoading ? (
        <View className="flex-1 items-center justify-center">
          <ActivityIndicator size="large" color="#3b82f6" />
        </View>
      ) : (
        <ScrollView className="flex-1" contentContainerStyle={{ padding: 16 }}>
          {/* Pending received invites */}
          {pendingReceived.length > 0 && (
            <View className="mb-6">
              <Text className="text-muted-foreground text-sm font-semibold uppercase tracking-wider mb-3">
                Received Invites
              </Text>
              <View className="gap-3">
                {pendingReceived.map((inv: any) => (
                  <InviteCard
                    key={inv.id}
                    invite={inv}
                    direction="received"
                    onAccept={() => accept.mutate(inv.id)}
                    onDecline={() => decline.mutate(inv.id)}
                  />
                ))}
              </View>
            </View>
          )}

          {/* My Clients */}
          <View className="mb-6">
            <Text className="text-muted-foreground text-sm font-semibold uppercase tracking-wider mb-3">
              My Clients
            </Text>
            {clients.length === 0 ? (
              <View className="bg-card rounded-xl border border-border p-6 items-center">
                <Text className="text-muted-foreground">No clients yet</Text>
                <Text className="text-muted-foreground text-sm mt-1">
                  Invite clients to start coaching
                </Text>
              </View>
            ) : (
              <View className="gap-3">
                {clients.map((client: any) => (
                  <ClientCard key={client.id} client={client} />
                ))}
              </View>
            )}
          </View>

          {/* Sent Invites */}
          {(invites.sent ?? []).length > 0 && (
            <View className="mb-6">
              <Text className="text-muted-foreground text-sm font-semibold uppercase tracking-wider mb-3">
                Sent Invites
              </Text>
              <View className="gap-3">
                {(invites.sent ?? []).map((inv: any) => (
                  <InviteCard key={inv.id} invite={inv} direction="sent" />
                ))}
              </View>
            </View>
          )}
        </ScrollView>
      )}

      {/* FAB */}
      <Pressable
        onPress={() => setShowInvite(true)}
        className="absolute bottom-6 right-6 w-14 h-14 bg-primary rounded-full items-center justify-center shadow-lg"
        style={{ elevation: 5 }}
      >
        <Plus size={28} color="white" />
      </Pressable>

      <InviteClientModal
        visible={showInvite}
        onClose={() => { setShowInvite(false); setInviteError(null) }}
        onInvite={handleInvite}
        loading={invite.isPending}
        error={inviteError}
      />
    </SafeAreaView>
  )
}
