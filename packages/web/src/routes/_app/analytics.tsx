import { useState, useMemo } from "react"
import { createFileRoute } from "@tanstack/react-router"
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
} from "recharts"
import {
  BarChart3,
  TrendingUp,
  Target,
  Trophy,
  Eye,
  EyeOff,
  Filter,
  Pin,
} from "lucide-react"
import { useAnalytics } from "@/lib/api"
import { formatDuration } from "@/lib/utils"

export const Route = createFileRoute("/_app/analytics")({
  component: AnalyticsPage,
})

type WidgetKey = "volume" | "frequency" | "muscles" | "prs"

const WIDGET_LABELS: Record<WidgetKey, { label: string; icon: typeof BarChart3 }> = {
  volume: { label: "Volume", icon: TrendingUp },
  frequency: { label: "Frequency", icon: BarChart3 },
  muscles: { label: "Muscles", icon: Target },
  prs: { label: "PRs", icon: Trophy },
}

const CHART_COLORS = [
  "var(--chart-1, #8884d8)",
  "var(--chart-2, #82ca9d)",
  "var(--chart-3, #ffc658)",
  "var(--chart-4, #ff7c43)",
  "var(--chart-5, #a855f7)",
  "#f472b6",
  "#38bdf8",
  "#34d399",
  "#fb923c",
  "#c084fc",
]

function getStoredWidgets(): Record<WidgetKey, boolean> {
  try {
    const stored = localStorage.getItem("analytics-widgets")
    if (stored) return JSON.parse(stored)
  } catch {}
  return { volume: true, frequency: true, muscles: true, prs: true }
}

function AnalyticsPage() {
  const { data: analytics, isLoading } = useAnalytics()
  const [widgets, setWidgets] = useState(getStoredWidgets)

  function toggleWidget(key: WidgetKey) {
    const next = { ...widgets, [key]: !widgets[key] }
    setWidgets(next)
    localStorage.setItem("analytics-widgets", JSON.stringify(next))
  }

  if (isLoading) {
    return (
      <div className="flex h-[50vh] items-center justify-center">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
      </div>
    )
  }

  if (!analytics) return null

  return (
    <div className="mx-auto max-w-4xl p-4 md:p-6">
      <div className="mb-6">
        <h1 className="text-2xl font-bold">Analytics</h1>
        <p className="text-sm text-muted-foreground">
          Track your progress and trends
        </p>
      </div>

      {/* Widget hotbar */}
      <div className="mb-6 flex flex-wrap gap-2">
        {(Object.keys(WIDGET_LABELS) as WidgetKey[]).map((key) => {
          const { label, icon: Icon } = WIDGET_LABELS[key]
          const active = widgets[key]
          return (
            <button
              key={key}
              onClick={() => toggleWidget(key)}
              className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-medium transition-colors ${
                active
                  ? "bg-primary text-primary-foreground"
                  : "bg-secondary text-muted-foreground hover:text-foreground"
              }`}
            >
              {active ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
              <Icon className="h-3.5 w-3.5" />
              {label}
            </button>
          )
        })}
      </div>

      <div className="space-y-6">
        {widgets.volume && <VolumeChart data={analytics.volumeOverTime} />}
        {widgets.frequency && <FrequencyChart data={analytics.frequency} />}
        {widgets.muscles && <MuscleDistributionChart data={analytics.muscleDistribution} />}
        {widgets.prs && <PersonalRecordsList data={analytics.personalRecords} />}
      </div>
    </div>
  )
}

// ── Volume Over Time ──

function VolumeChart({
  data,
}: {
  data: NonNullable<ReturnType<typeof useAnalytics>["data"]>["volumeOverTime"]
}) {
  const [series, setSeries] = useState({
    volume: true,
    sets: false,
    reps: false,
  })

  const chartData = useMemo(
    () =>
      data.map((d) => ({
        date: d.date ? new Date(d.date).toLocaleDateString("en-US", { month: "short", day: "numeric" }) : "",
        "Volume Load": d.totalVolume,
        "Total Sets": d.totalSets,
        "Total Reps": d.totalReps,
      })),
    [data],
  )

  if (data.length === 0) {
    return (
      <div className="rounded-xl border border-border bg-card p-6 text-center text-sm text-muted-foreground">
        No workout data yet for volume chart
      </div>
    )
  }

  return (
    <div className="rounded-xl border border-border bg-card p-4">
      <div className="mb-4 flex items-center justify-between">
        <h2 className="font-semibold">Volume Over Time</h2>
        <div className="flex gap-1.5">
          {(
            [
              { key: "volume" as const, label: "Volume", color: CHART_COLORS[0] },
              { key: "sets" as const, label: "Sets", color: CHART_COLORS[1] },
              { key: "reps" as const, label: "Reps", color: CHART_COLORS[2] },
            ] as const
          ).map(({ key, label, color }) => (
            <button
              key={key}
              onClick={() => setSeries((s) => ({ ...s, [key]: !s[key] }))}
              className={`rounded-full px-2.5 py-1 text-xs font-medium transition-all ${
                series[key]
                  ? "text-foreground"
                  : "text-muted-foreground/40 line-through"
              }`}
              style={series[key] ? { backgroundColor: `color-mix(in srgb, ${color} 20%, transparent)` } : {}}
            >
              {label}
            </button>
          ))}
        </div>
      </div>
      <ResponsiveContainer width="100%" height={280}>
        <LineChart data={chartData}>
          <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
          <XAxis dataKey="date" tick={{ fontSize: 11 }} stroke="var(--muted-foreground)" />
          <YAxis tick={{ fontSize: 11 }} stroke="var(--muted-foreground)" />
          <Tooltip
            contentStyle={{
              backgroundColor: "var(--card)",
              border: "1px solid var(--border)",
              borderRadius: "8px",
              fontSize: 12,
            }}
          />
          {series.volume && (
            <Line
              type="monotone"
              dataKey="Volume Load"
              stroke={CHART_COLORS[0]}
              strokeWidth={2}
              dot={{ r: 3 }}
            />
          )}
          {series.sets && (
            <Line
              type="monotone"
              dataKey="Total Sets"
              stroke={CHART_COLORS[1]}
              strokeWidth={2}
              dot={{ r: 3 }}
            />
          )}
          {series.reps && (
            <Line
              type="monotone"
              dataKey="Total Reps"
              stroke={CHART_COLORS[2]}
              strokeWidth={2}
              dot={{ r: 3 }}
            />
          )}
        </LineChart>
      </ResponsiveContainer>
    </div>
  )
}

// ── Weekly Frequency ──

function FrequencyChart({
  data,
}: {
  data: NonNullable<ReturnType<typeof useAnalytics>["data"]>["frequency"]
}) {
  const chartData = useMemo(
    () =>
      data.weeklyBreakdown.map((w) => ({
        week: w.weekStart
          ? new Date(w.weekStart + "T12:00:00").toLocaleDateString("en-US", {
              month: "short",
              day: "numeric",
            })
          : "",
        Workouts: w.count,
      })),
    [data.weeklyBreakdown],
  )

  if (chartData.length === 0) {
    return (
      <div className="rounded-xl border border-border bg-card p-6 text-center text-sm text-muted-foreground">
        Not enough data for frequency chart
      </div>
    )
  }

  return (
    <div className="rounded-xl border border-border bg-card p-4">
      <div className="mb-4 flex items-center justify-between">
        <h2 className="font-semibold">Weekly Frequency</h2>
        <span className="text-sm text-muted-foreground">
          {data.workoutsPerWeek.toFixed(1)}/week avg
        </span>
      </div>
      <ResponsiveContainer width="100%" height={200}>
        <LineChart data={chartData}>
          <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
          <XAxis dataKey="week" tick={{ fontSize: 11 }} stroke="var(--muted-foreground)" />
          <YAxis allowDecimals={false} tick={{ fontSize: 11 }} stroke="var(--muted-foreground)" />
          <Tooltip
            contentStyle={{
              backgroundColor: "var(--card)",
              border: "1px solid var(--border)",
              borderRadius: "8px",
              fontSize: 12,
            }}
          />
          <Line
            type="monotone"
            dataKey="Workouts"
            stroke={CHART_COLORS[0]}
            strokeWidth={2}
            dot={{ r: 4 }}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  )
}

// ── Muscle Distribution ──

function MuscleDistributionChart({
  data,
}: {
  data: Record<string, number>
}) {
  const chartData = useMemo(() => {
    return Object.entries(data)
      .map(([name, value]) => ({ name, value }))
      .sort((a, b) => b.value - a.value)
  }, [data])

  const total = chartData.reduce((t, d) => t + d.value, 0)

  if (chartData.length === 0) {
    return (
      <div className="rounded-xl border border-border bg-card p-6 text-center text-sm text-muted-foreground">
        No muscle distribution data yet
      </div>
    )
  }

  return (
    <div className="rounded-xl border border-border bg-card p-4">
      <h2 className="mb-4 font-semibold">Muscle Distribution</h2>
      <div className="flex flex-col items-center gap-4 sm:flex-row">
        <ResponsiveContainer width={200} height={200}>
          <PieChart>
            <Pie
              data={chartData}
              cx="50%"
              cy="50%"
              innerRadius={50}
              outerRadius={80}
              paddingAngle={2}
              dataKey="value"
            >
              {chartData.map((_, i) => (
                <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} />
              ))}
            </Pie>
            <Tooltip
              contentStyle={{
                backgroundColor: "var(--card)",
                border: "1px solid var(--border)",
                borderRadius: "8px",
                fontSize: 12,
              }}
              formatter={(value: number) => [`${value} sets`, ""]}
            />
          </PieChart>
        </ResponsiveContainer>
        <div className="flex-1 space-y-1.5">
          {chartData.map((d, i) => (
            <div key={d.name} className="flex items-center gap-2 text-sm">
              <span
                className="h-3 w-3 rounded-full"
                style={{ backgroundColor: CHART_COLORS[i % CHART_COLORS.length] }}
              />
              <span className="flex-1 text-muted-foreground">{d.name}</span>
              <span className="font-mono text-xs">{d.value} sets</span>
              <span className="text-xs text-muted-foreground">
                ({total > 0 ? Math.round((d.value / total) * 100) : 0}%)
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

// ── Personal Records ──

function PersonalRecordsList({
  data,
}: {
  data: NonNullable<ReturnType<typeof useAnalytics>["data"]>["personalRecords"]
}) {
  const [filterExercise, setFilterExercise] = useState<string | null>(null)
  const [filterType, setFilterType] = useState<string | null>(null)
  const [showFilter, setShowFilter] = useState(false)

  const recordTypeLabels: Record<string, string> = {
    max_weight: "Max Weight",
    estimated_1rm: "Est. 1RM",
    max_volume: "Max Set Volume",
    max_reps: "Max Reps",
  }

  const filtered = useMemo(() => {
    let result = data
    if (filterExercise) {
      result = result.filter((r) => r.exerciseId === filterExercise)
    }
    return result.map((ex) => ({
      ...ex,
      records: filterType
        ? ex.records.filter((r) => r.recordType === filterType)
        : ex.records,
    })).filter((ex) => ex.records.length > 0)
  }, [data, filterExercise, filterType])

  if (data.length === 0) {
    return (
      <div className="rounded-xl border border-border bg-card p-6 text-center text-sm text-muted-foreground">
        No personal records yet — complete some workouts!
      </div>
    )
  }

  return (
    <div className="rounded-xl border border-border bg-card p-4">
      <div className="mb-4 flex items-center justify-between">
        <h2 className="font-semibold">Personal Records</h2>
        <button
          onClick={() => setShowFilter(!showFilter)}
          className={`flex h-8 w-8 items-center justify-center rounded-lg transition-colors ${
            showFilter ? "bg-primary/10 text-primary" : "text-muted-foreground hover:bg-secondary"
          }`}
        >
          <Filter className="h-4 w-4" />
        </button>
      </div>

      {showFilter && (
        <div className="mb-4 flex flex-wrap gap-2 border-b border-border pb-3">
          <select
            value={filterExercise ?? ""}
            onChange={(e) => setFilterExercise(e.target.value || null)}
            className="h-8 rounded-lg border border-border bg-secondary px-2 text-xs outline-none"
          >
            <option value="">All exercises</option>
            {data.map((ex) => (
              <option key={ex.exerciseId} value={ex.exerciseId}>
                {ex.exerciseName}
              </option>
            ))}
          </select>
          <select
            value={filterType ?? ""}
            onChange={(e) => setFilterType(e.target.value || null)}
            className="h-8 rounded-lg border border-border bg-secondary px-2 text-xs outline-none"
          >
            <option value="">All types</option>
            {Object.entries(recordTypeLabels).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </div>
      )}

      <div className="space-y-3">
        {filtered.map((ex) => (
          <div key={ex.exerciseId}>
            <h3 className="mb-1.5 text-sm font-medium">{ex.exerciseName}</h3>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {ex.records.map((r) => (
                <div
                  key={r.id}
                  className="flex items-center justify-between rounded-lg bg-secondary/50 px-3 py-2"
                >
                  <div>
                    <span className="text-xs text-muted-foreground">
                      {recordTypeLabels[r.recordType] ?? r.recordType}
                    </span>
                    <p className="font-mono text-sm font-semibold">
                      {r.recordType === "max_weight" || r.recordType === "estimated_1rm"
                        ? `${r.value} lbs / ${(r.value * 0.4536).toFixed(1)} kg`
                        : r.recordType === "max_volume"
                          ? `${r.value} lbs`
                          : `${r.value} reps`}
                    </p>
                  </div>
                  <span className="text-[10px] text-muted-foreground">
                    {r.achievedAt
                      ? new Date(r.achievedAt).toLocaleDateString("en-US", {
                          month: "short",
                          day: "numeric",
                        })
                      : ""}
                  </span>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
