import "../global.css";
import { useEffect, useState } from "react";
import { View, Text, ActivityIndicator } from "react-native";
import { Slot } from "expo-router";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { initDatabase } from "../lib/database";
import { getOrCreateDeviceUserId } from "../lib/device-user";
import { UserIdProvider } from "../lib/user-context";
import { SyncProvider } from "../lib/sync-context";
import { configureNotifications, requestNotificationPermissions } from "../lib/notifications";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { staleTime: 30_000 },
  },
});

export default function RootLayout() {
  const [ready, setReady] = useState(false);
  const [userId, setUserId] = useState<string>("");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    async function init() {
      try {
        configureNotifications();
        requestNotificationPermissions(); // fire-and-forget
        const id = await getOrCreateDeviceUserId();
        await initDatabase(id);
        setUserId(id);
        setReady(true);
      } catch (e) {
        setError(e instanceof Error ? e.message : "Failed to initialize database");
      }
    }
    init();
  }, []);

  if (error) {
    return (
      <View className="flex-1 items-center justify-center bg-background">
        <Text className="text-destructive text-lg">Error: {error}</Text>
      </View>
    );
  }

  if (!ready) {
    return (
      <View className="flex-1 items-center justify-center bg-background">
        <ActivityIndicator size="large" color="#3b82f6" />
        <Text className="text-muted-foreground mt-4">Loading Skwotty...</Text>
      </View>
    );
  }

  return (
    <QueryClientProvider client={queryClient}>
      <UserIdProvider value={userId}>
        <SyncProvider>
          <Slot />
        </SyncProvider>
      </UserIdProvider>
    </QueryClientProvider>
  );
}
