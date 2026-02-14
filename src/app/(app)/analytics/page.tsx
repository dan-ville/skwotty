"use client";

import { useQuery } from "@tanstack/react-query";
import {
  BarChart3,
  Trophy,
  TrendingUp,
  Calendar,
  Dumbbell,
} from "lucide-react";
import { formatWeight } from "@/lib/utils";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  LineChart,
  Line,
} from "recharts";
import { format, parseISO } from "date-fns";

type AnalyticsData = {
  volumeOverTime: {
    date: string;
    workoutName: string;
    totalVolume: number;
    durationSec: number | null;
  }[];
  personalRecords: {
    exerciseId: string;
    exerciseName: string;
    records: {
      id: string;
      recordType: string;
      value: number;
      achievedAt: string;
    }[];
  }[];
  frequency: {
    workoutsPerWeek: number;
    totalWorkouts: number;
    weeklyBreakdown: { weekStart: string; count: number }[];
  };
  muscleDistribution: Record<string, number>;
};

const COLORS = [
  "#3b82f6",
  "#22c55e",
  "#eab308",
  "#ef4444",
  "#a855f7",
  "#ec4899",
  "#14b8a6",
  "#f97316",
];

export default function AnalyticsPage() {
  const { data: analytics, isLoading } = useQuery<AnalyticsData>({
    queryKey: ["analytics"],
    queryFn: async () => {
      const res = await fetch("/api/analytics");
      if (!res.ok) throw new Error("Failed");
      return res.json();
    },
  });

  if (isLoading) {
    return (
      <div className="flex h-[50vh] items-center justify-center">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
      </div>
    );
  }

  if (!analytics) return null;

  // Transform data for charts
  const volumeChartData = analytics.volumeOverTime.map((v) => ({
    date: format(parseISO(v.date), "MMM d"),
    volume: v.totalVolume,
  }));

  const weeklyFrequencyData = (analytics.frequency?.weeklyBreakdown ?? []).map(
    (w) => ({
      week: format(parseISO(w.weekStart), "MMM d"),
      count: w.count,
    })
  );

  const muscleChartData = Object.entries(analytics.muscleDistribution ?? {})
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count);

  const recentPRs = (analytics.personalRecords ?? []).flatMap((group) =>
    group.records.map((r) => ({
      exerciseName: group.exerciseName,
      recordType: r.recordType,
      value: r.value,
      achievedAt: r.achievedAt,
    }))
  );

  const hasData =
    volumeChartData.length > 0 ||
    recentPRs.length > 0 ||
    muscleChartData.length > 0;

  return (
    <div className="mx-auto max-w-4xl p-4 md:p-6">
      <div className="mb-6">
        <h1 className="text-2xl font-bold">Analytics</h1>
        <p className="text-sm text-muted-foreground">
          Track your progress and trends
        </p>
      </div>

      {/* Volume Over Time Chart */}
      {volumeChartData.length > 0 && (
        <div className="mb-6 rounded-xl border border-border bg-card p-4">
          <h2 className="mb-4 flex items-center gap-2 font-semibold">
            <TrendingUp className="h-5 w-5 text-blue-500" />
            Volume Over Time
          </h2>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={volumeChartData}>
                <XAxis
                  dataKey="date"
                  tick={{ fill: "#6b6b80", fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fill: "#6b6b80", fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(v) =>
                    v >= 1000 ? `${(v / 1000).toFixed(0)}k` : String(v)
                  }
                />
                <Tooltip
                  contentStyle={{
                    background: "#141420",
                    border: "1px solid #2a2a3a",
                    borderRadius: 12,
                    fontSize: 13,
                  }}
                  formatter={(value) => [
                    `${Number(value).toLocaleString()} lbs`,
                    "Volume",
                  ]}
                />
                <Bar
                  dataKey="volume"
                  fill="#3b82f6"
                  radius={[6, 6, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      <div className="grid gap-6 md:grid-cols-2">
        {/* Workout Frequency */}
        {weeklyFrequencyData.length > 0 && (
          <div className="rounded-xl border border-border bg-card p-4">
            <h2 className="mb-4 flex items-center gap-2 font-semibold">
              <Calendar className="h-5 w-5 text-green-500" />
              Weekly Frequency
            </h2>
            <div className="h-48">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={weeklyFrequencyData}>
                  <XAxis
                    dataKey="week"
                    tick={{ fill: "#6b6b80", fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    tick={{ fill: "#6b6b80", fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                    allowDecimals={false}
                  />
                  <Tooltip
                    contentStyle={{
                      background: "#141420",
                      border: "1px solid #2a2a3a",
                      borderRadius: 12,
                      fontSize: 13,
                    }}
                  />
                  <Line
                    type="monotone"
                    dataKey="count"
                    stroke="#22c55e"
                    strokeWidth={2}
                    dot={{ fill: "#22c55e", r: 3 }}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>
        )}

        {/* Muscle Distribution */}
        {muscleChartData.length > 0 && (
          <div className="rounded-xl border border-border bg-card p-4">
            <h2 className="mb-4 flex items-center gap-2 font-semibold">
              <Dumbbell className="h-5 w-5 text-purple-500" />
              Muscle Distribution
            </h2>
            <div className="h-48">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={muscleChartData}
                    cx="50%"
                    cy="50%"
                    innerRadius={45}
                    outerRadius={75}
                    dataKey="count"
                    nameKey="name"
                  >
                    {muscleChartData.map((_, index) => (
                      <Cell
                        key={`cell-${index}`}
                        fill={COLORS[index % COLORS.length]}
                      />
                    ))}
                  </Pie>
                  <Tooltip
                    contentStyle={{
                      background: "#141420",
                      border: "1px solid #2a2a3a",
                      borderRadius: 12,
                      fontSize: 13,
                    }}
                  />
                </PieChart>
              </ResponsiveContainer>
            </div>
            <div className="mt-2 flex flex-wrap gap-2">
              {muscleChartData.slice(0, 6).map((m, i) => (
                <span
                  key={m.name}
                  className="flex items-center gap-1.5 text-xs"
                >
                  <span
                    className="h-2 w-2 rounded-full"
                    style={{ background: COLORS[i % COLORS.length] }}
                  />
                  {m.name}
                </span>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Personal Records */}
      {recentPRs.length > 0 && (
        <div className="mt-6 rounded-xl border border-border bg-card p-4">
          <h2 className="mb-4 flex items-center gap-2 font-semibold">
            <Trophy className="h-5 w-5 text-yellow-500" />
            Recent Personal Records
          </h2>
          <div className="space-y-3">
            {recentPRs.map((pr, i) => (
              <div
                key={i}
                className="flex items-center justify-between rounded-lg bg-secondary p-3"
              >
                <div>
                  <p className="font-medium">{pr.exerciseName}</p>
                  <p className="text-xs text-muted-foreground capitalize">
                    {pr.recordType.replace("_", " ")}
                  </p>
                </div>
                <div className="text-right">
                  <p className="font-mono text-lg font-bold text-yellow-500">
                    {pr.recordType === "max_weight"
                      ? formatWeight(pr.value)
                      : pr.recordType === "max_reps"
                        ? `${pr.value} reps`
                        : `${pr.value.toLocaleString()} lbs`}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Empty State */}
      {!hasData && (
        <div className="flex flex-col items-center py-16 text-center">
          <BarChart3 className="mb-4 h-12 w-12 text-muted-foreground/30" />
          <h3 className="text-lg font-semibold">No data yet</h3>
          <p className="mt-1 text-sm text-muted-foreground">
            Complete some workouts to see your analytics
          </p>
        </div>
      )}
    </div>
  );
}
