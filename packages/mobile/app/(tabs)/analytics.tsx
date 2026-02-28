import { View, Text, ScrollView, ActivityIndicator } from "react-native";
import {
  TrendingUp,
  Calendar,
  Target,
  Trophy,
  Dumbbell,
  BarChart3,
} from "lucide-react-native";
import { useAnalytics } from "../../hooks/use-analytics";
import type { ReactNode } from "react";

// ── Types ──

interface VolumeEntry {
  date: string | null;
  workoutId: string;
  workoutName: string;
  totalVolume: number;
  durationSec: number | null;
}

interface PersonalRecordEntry {
  id: string;
  recordType: string;
  value: number;
  achievedAt: string;
}

interface PRGroup {
  exerciseId: string;
  exerciseName: string;
  records: PersonalRecordEntry[];
}

interface WeeklyBreakdown {
  weekStart: string;
  count: number;
}

interface AnalyticsData {
  volumeOverTime: VolumeEntry[];
  personalRecords: PRGroup[];
  frequency: {
    workoutsPerWeek: number;
    totalWorkouts: number;
    weeklyBreakdown: WeeklyBreakdown[];
  };
  muscleDistribution: Record<string, number>;
}

// ── Colors for muscle groups ──

const MUSCLE_COLORS = [
  "#3b82f6", // blue
  "#8b5cf6", // violet
  "#ec4899", // pink
  "#f97316", // orange
  "#22c55e", // green
  "#06b6d4", // cyan
  "#eab308", // yellow
  "#ef4444", // red
  "#a855f7", // purple
  "#14b8a6", // teal
  "#f59e0b", // amber
  "#6366f1", // indigo
];

// ── Helpers ──

function formatVolume(vol: number): string {
  if (vol >= 1000000) return `${(vol / 1000000).toFixed(1)}M`;
  if (vol >= 1000) return `${(vol / 1000).toFixed(1)}k`;
  return String(Math.round(vol));
}

function formatWeekLabel(dateStr: string): string {
  const d = new Date(dateStr);
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

function formatDate(dateStr: string): string {
  const d = new Date(dateStr);
  return d.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function recordTypeLabel(rt: string): string {
  switch (rt) {
    case "max_weight":
      return "Max Weight";
    case "estimated_1rm":
      return "Est. 1RM";
    case "max_volume":
      return "Max Volume";
    case "max_reps":
      return "Max Reps";
    default:
      return rt;
  }
}

function recordTypeColor(rt: string): string {
  switch (rt) {
    case "max_weight":
      return "#3b82f6";
    case "estimated_1rm":
      return "#8b5cf6";
    case "max_volume":
      return "#f97316";
    case "max_reps":
      return "#22c55e";
    default:
      return "#a1a1aa";
  }
}

function formatRecordValue(rt: string, value: number): string {
  switch (rt) {
    case "max_weight":
    case "estimated_1rm":
      return `${Math.round(value)} lbs`;
    case "max_volume":
      return `${formatVolume(value)} lbs`;
    case "max_reps":
      return `${Math.round(value)} reps`;
    default:
      return String(Math.round(value));
  }
}

// ── Section Header ──

function SectionHeader({
  title,
  icon,
}: {
  title: string;
  icon: ReactNode;
}) {
  return (
    <View className="flex-row items-center gap-2 mb-3">
      {icon}
      <Text className="text-foreground text-lg font-semibold">{title}</Text>
    </View>
  );
}

// ── Empty State ──

function EmptyState({ message }: { message: string }) {
  return (
    <View className="bg-card rounded-xl border border-border p-6 items-center">
      <BarChart3 size={32} color="#a1a1aa" />
      <Text className="text-muted-foreground text-sm mt-3 text-center">
        {message}
      </Text>
    </View>
  );
}

// ── Volume Over Time Section ──

function VolumeSection({ data }: { data: VolumeEntry[] }) {
  if (data.length === 0) {
    return (
      <View className="mb-6">
        <SectionHeader
          title="Volume Over Time"
          icon={<TrendingUp size={18} color="#3b82f6" />}
        />
        <EmptyState message="Complete some workouts to see volume trends" />
      </View>
    );
  }

  const totalVolume = data.reduce((s, d) => s + d.totalVolume, 0);
  const avgVolume = totalVolume / data.length;
  const maxVolume = Math.max(...data.map((d) => d.totalVolume));

  return (
    <View className="mb-6">
      <SectionHeader
        title="Volume Over Time"
        icon={<TrendingUp size={18} color="#3b82f6" />}
      />

      {/* Summary cards */}
      <View className="flex-row gap-3 mb-3">
        <View className="flex-1 bg-card rounded-xl border border-border p-4">
          <Text className="text-muted-foreground text-xs mb-1">
            Total Volume (30d)
          </Text>
          <Text className="text-foreground text-xl font-mono font-bold">
            {formatVolume(totalVolume)} lbs
          </Text>
        </View>
        <View className="flex-1 bg-card rounded-xl border border-border p-4">
          <Text className="text-muted-foreground text-xs mb-1">
            Avg Per Workout
          </Text>
          <Text className="text-foreground text-xl font-mono font-bold">
            {formatVolume(avgVolume)} lbs
          </Text>
        </View>
      </View>

      {/* Simple bar chart */}
      <View className="bg-card rounded-xl border border-border p-4">
        <Text className="text-muted-foreground text-xs mb-3">
          Volume per workout (last 30 days)
        </Text>
        <View className="flex-row items-end gap-1" style={{ height: 120 }}>
          {data.map((entry, i) => {
            const heightPct = maxVolume > 0 ? (entry.totalVolume / maxVolume) * 100 : 0;
            return (
              <View
                key={entry.workoutId || i}
                className="flex-1 items-center justify-end"
                style={{ height: "100%" }}
              >
                <View
                  className="w-full rounded-t-sm"
                  style={{
                    height: `${Math.max(heightPct, 2)}%`,
                    backgroundColor: "#3b82f6",
                    minHeight: 2,
                  }}
                />
              </View>
            );
          })}
        </View>
        {/* X-axis labels (first and last) */}
        <View className="flex-row justify-between mt-2">
          <Text className="text-muted-foreground text-[10px] font-mono">
            {data[0]?.date
              ? new Date(data[0].date).toLocaleDateString("en-US", {
                  month: "short",
                  day: "numeric",
                })
              : ""}
          </Text>
          <Text className="text-muted-foreground text-[10px] font-mono">
            {data[data.length - 1]?.date
              ? new Date(data[data.length - 1].date!).toLocaleDateString(
                  "en-US",
                  { month: "short", day: "numeric" }
                )
              : ""}
          </Text>
        </View>
      </View>
    </View>
  );
}

// ── Weekly Frequency Section ──

function FrequencySection({
  frequency,
}: {
  frequency: AnalyticsData["frequency"];
}) {
  const { weeklyBreakdown, workoutsPerWeek, totalWorkouts } = frequency;

  if (totalWorkouts === 0) {
    return (
      <View className="mb-6">
        <SectionHeader
          title="Weekly Frequency"
          icon={<Calendar size={18} color="#3b82f6" />}
        />
        <EmptyState message="Start working out to track your frequency" />
      </View>
    );
  }

  const maxCount = Math.max(...weeklyBreakdown.map((w) => w.count), 1);
  const reversedBreakdown = [...weeklyBreakdown].reverse();

  return (
    <View className="mb-6">
      <SectionHeader
        title="Weekly Frequency"
        icon={<Calendar size={18} color="#3b82f6" />}
      />

      <View className="bg-card rounded-xl border border-border p-4">
        {/* Summary */}
        <View className="flex-row items-baseline gap-1 mb-4">
          <Text className="text-foreground text-2xl font-mono font-bold">
            {workoutsPerWeek}
          </Text>
          <Text className="text-muted-foreground text-sm">workouts/week avg</Text>
          <Text className="text-muted-foreground text-xs ml-auto">
            {totalWorkouts} total (30d)
          </Text>
        </View>

        {/* Bar chart */}
        <View className="gap-3">
          {reversedBreakdown.map((week, i) => {
            const widthPct = maxCount > 0 ? (week.count / maxCount) * 100 : 0;
            return (
              <View key={i}>
                <View className="flex-row items-center gap-3">
                  <Text className="text-muted-foreground text-xs font-mono w-14">
                    {formatWeekLabel(week.weekStart)}
                  </Text>
                  <View className="flex-1 bg-border/30 rounded-full" style={{ height: 20 }}>
                    <View
                      className="rounded-full items-end justify-center pr-2"
                      style={{
                        width: `${Math.max(widthPct, 8)}%`,
                        height: 20,
                        backgroundColor: "#3b82f6",
                      }}
                    >
                      {week.count > 0 && (
                        <Text className="text-white text-[10px] font-mono font-bold">
                          {week.count}
                        </Text>
                      )}
                    </View>
                  </View>
                </View>
              </View>
            );
          })}
        </View>
      </View>
    </View>
  );
}

// ── Muscle Distribution Section ──

function MuscleDistributionSection({
  distribution,
}: {
  distribution: Record<string, number>;
}) {
  const entries = Object.entries(distribution).sort(([, a], [, b]) => b - a);

  if (entries.length === 0) {
    return (
      <View className="mb-6">
        <SectionHeader
          title="Muscle Distribution"
          icon={<Target size={18} color="#3b82f6" />}
        />
        <EmptyState message="Complete workouts to see muscle distribution" />
      </View>
    );
  }

  const totalSets = entries.reduce((s, [, v]) => s + v, 0);
  const maxSets = entries[0]?.[1] ?? 1;

  return (
    <View className="mb-6">
      <SectionHeader
        title="Muscle Distribution"
        icon={<Target size={18} color="#3b82f6" />}
      />

      <View className="bg-card rounded-xl border border-border p-4">
        <View className="gap-3">
          {entries.map(([muscle, sets], i) => {
            const pct = totalSets > 0 ? Math.round((sets / totalSets) * 100) : 0;
            const widthPct = maxSets > 0 ? (sets / maxSets) * 100 : 0;
            const color = MUSCLE_COLORS[i % MUSCLE_COLORS.length];

            return (
              <View key={muscle}>
                <View className="flex-row items-center justify-between mb-1">
                  <View className="flex-row items-center gap-2">
                    <View
                      className="rounded-full"
                      style={{
                        width: 8,
                        height: 8,
                        backgroundColor: color,
                      }}
                    />
                    <Text className="text-foreground text-sm capitalize">
                      {muscle}
                    </Text>
                  </View>
                  <Text className="text-muted-foreground text-xs font-mono">
                    {sets} sets ({pct}%)
                  </Text>
                </View>
                <View className="bg-border/30 rounded-full" style={{ height: 8 }}>
                  <View
                    className="rounded-full"
                    style={{
                      width: `${Math.max(widthPct, 2)}%`,
                      height: 8,
                      backgroundColor: color,
                    }}
                  />
                </View>
              </View>
            );
          })}
        </View>
      </View>
    </View>
  );
}

// ── Personal Records Section ──

function PersonalRecordsSection({ records }: { records: PRGroup[] }) {
  if (records.length === 0) {
    return (
      <View className="mb-6">
        <SectionHeader
          title="Personal Records"
          icon={<Trophy size={18} color="#eab308" />}
        />
        <EmptyState message="Complete workouts to start tracking PRs" />
      </View>
    );
  }

  return (
    <View className="mb-6">
      <SectionHeader
        title="Personal Records"
        icon={<Trophy size={18} color="#eab308" />}
      />

      {records.map((group) => (
        <View
          key={group.exerciseId}
          className="bg-card rounded-xl border border-border p-4 mb-3"
        >
          <View className="flex-row items-center gap-2 mb-3">
            <Dumbbell size={14} color="#a1a1aa" />
            <Text className="text-foreground text-base font-semibold">
              {group.exerciseName}
            </Text>
          </View>

          <View className="gap-2">
            {group.records.map((record) => (
              <View
                key={record.id}
                className="flex-row items-center justify-between bg-background rounded-lg px-3 py-2.5"
              >
                <View className="flex-row items-center gap-2">
                  <View
                    className="rounded-md px-2 py-0.5"
                    style={{ backgroundColor: `${recordTypeColor(record.recordType)}20` }}
                  >
                    <Text
                      className="text-[10px] font-semibold"
                      style={{ color: recordTypeColor(record.recordType) }}
                    >
                      {recordTypeLabel(record.recordType)}
                    </Text>
                  </View>
                  <Text className="text-foreground text-sm font-mono font-bold">
                    {formatRecordValue(record.recordType, record.value)}
                  </Text>
                </View>
                <Text className="text-muted-foreground text-xs">
                  {formatDate(record.achievedAt)}
                </Text>
              </View>
            ))}
          </View>
        </View>
      ))}
    </View>
  );
}

// ── Main Screen ──

export default function AnalyticsScreen() {
  const { data, isLoading, error } = useAnalytics();

  if (isLoading) {
    return (
      <View className="flex-1 bg-background items-center justify-center">
        <ActivityIndicator size="large" color="#3b82f6" />
      </View>
    );
  }

  if (error) {
    return (
      <View className="flex-1 bg-background items-center justify-center px-6">
        <BarChart3 size={40} color="#a1a1aa" />
        <Text className="text-foreground text-lg font-semibold mt-4">
          Failed to load analytics
        </Text>
        <Text className="text-muted-foreground text-sm mt-1 text-center">
          {error.message}
        </Text>
      </View>
    );
  }

  const analytics = data as AnalyticsData | undefined;

  return (
    <ScrollView
      className="flex-1 bg-background"
      contentContainerStyle={{ padding: 16, paddingBottom: 48 }}
    >
      {/* Header */}
      <View className="mb-6">
        <Text className="text-foreground text-2xl font-bold">Analytics</Text>
        <Text className="text-muted-foreground text-sm mt-1">
          Last 30 days
        </Text>
      </View>

      {/* Volume Over Time */}
      <VolumeSection data={analytics?.volumeOverTime ?? []} />

      {/* Weekly Frequency */}
      <FrequencySection
        frequency={
          analytics?.frequency ?? {
            workoutsPerWeek: 0,
            totalWorkouts: 0,
            weeklyBreakdown: [],
          }
        }
      />

      {/* Muscle Distribution */}
      <MuscleDistributionSection
        distribution={analytics?.muscleDistribution ?? {}}
      />

      {/* Personal Records */}
      <PersonalRecordsSection records={analytics?.personalRecords ?? []} />
    </ScrollView>
  );
}
