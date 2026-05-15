import { useState, useEffect } from "react"
import { createFileRoute, Link } from "@tanstack/react-router"
import { useQueryClient } from "@tanstack/react-query"
import { User, Dumbbell, SlidersHorizontal, HardDrive, Download, Upload, FileText, Check, AlertCircle, Loader2, Key, ChevronRight, Users, Gauge, Plus, Trash2 } from "lucide-react"
import { useUser, useManualOneRepMaxes, useExercises, type Exercise } from "@/lib/api"
import { ExercisePickerModal } from "@/components/workout/exercise-picker-modal"
import { useToast } from "@/components/ui/toast"
import { cn } from "@/lib/utils"
import { Switch } from "@/components/ui/switch"
import type { MigrationData, ImportSummary } from "@/lib/migration/importer"
import type { ImportPreview, DuplicateAction } from "@/lib/data-io/types"
import { exportData, downloadBlob } from "@/lib/data-io/export"
import { previewImport, executeImport, formatLabel } from "@/lib/data-io/import"

export const Route = createFileRoute("/_app/settings")({
  component: SettingsPage,
})

function SettingsPage() {
  const { data: settings, isLoading, updateSettings } = useUser()
  const { toast } = useToast()

  if (isLoading || !settings) {
    return (
      <div className="flex h-[50vh] items-center justify-center">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
      </div>
    )
  }

  return (
    <div className="mx-auto max-w-2xl p-4 md:p-6">
      <div className="mb-6">
        <h1 className="text-2xl font-bold">Settings</h1>
        <p className="text-sm text-muted-foreground">
          Manage your preferences
        </p>
      </div>

      <div className="space-y-6">
        <ProfileSection
          settings={settings}
          onSave={(data) =>
            updateSettings.mutate(data, {
              onSuccess: () => toast("Profile updated", "success"),
              onError: () => toast("Failed to update", "error"),
            })
          }
        />
        <WorkoutDefaultsSection
          settings={settings}
          onSave={(data) =>
            updateSettings.mutate(data, {
              onSuccess: () => toast("Defaults updated", "success"),
              onError: () => toast("Failed to update", "error"),
            })
          }
        />
        <OneRepMaxesSection unitSystem={settings.unitSystem} />
        <DisplaySection
          settings={settings}
          onSave={(data) =>
            updateSettings.mutate(data, {
              onSuccess: () => toast("Preferences updated", "success"),
              onError: () => toast("Failed to update", "error"),
            })
          }
        />
        <CoachingSection
          settings={settings}
          onSave={(data) =>
            updateSettings.mutate(data, {
              onSuccess: () =>
                toast(data.isCoach ? "Coach mode enabled" : "Coach mode disabled", "success"),
              onError: () => toast("Failed to update", "error"),
            })
          }
        />
        <Link
          to="/api-keys"
          className="flex items-center justify-between rounded-xl border border-border bg-card p-4 hover:bg-secondary/50 transition-colors"
        >
          <div className="flex items-center gap-2">
            <Key className="h-5 w-5 text-muted-foreground" />
            <span className="font-semibold">API Keys</span>
          </div>
          <ChevronRight className="h-5 w-5 text-muted-foreground" />
        </Link>
        <DataSection />
      </div>
    </div>
  )
}

// ── Profile Section ──

function ProfileSection({
  settings,
  onSave,
}: {
  settings: NonNullable<ReturnType<typeof useUser>["data"]>
  onSave: (data: Record<string, any>) => void
}) {
  const [name, setName] = useState(settings.name ?? "")
  const [bodyweight, setBodyweight] = useState(settings.bodyweight ?? "")

  useEffect(() => {
    setName(settings.name ?? "")
    setBodyweight(settings.bodyweight ?? "")
  }, [settings])

  return (
    <div className="rounded-xl border border-border bg-card p-4">
      <div className="mb-4 flex items-center gap-2">
        <User className="h-5 w-5 text-muted-foreground" />
        <h2 className="font-semibold">Profile</h2>
      </div>
      <div className="space-y-4">
        <div>
          <label className="mb-1.5 block text-sm font-medium">Name</label>
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            onBlur={() => {
              if (name.trim() && name !== settings.name)
                onSave({ name: name.trim() })
            }}
            className="h-11 w-full rounded-xl border border-border bg-secondary px-4 outline-none focus:border-primary"
          />
        </div>
        <div>
          <label className="mb-1.5 block text-sm font-medium">Email</label>
          <p className="flex h-11 items-center rounded-xl border border-border bg-secondary/50 px-4 text-muted-foreground">
            {settings.email || "Local account"}
          </p>
        </div>
        <div>
          <label className="mb-1.5 block text-sm font-medium">
            Bodyweight ({settings.unitSystem === "metric" ? "kg" : "lbs"})
          </label>
          <input
            type="number"
            value={bodyweight}
            onChange={(e) => setBodyweight(e.target.value === "" ? "" : Number(e.target.value))}
            onBlur={() => {
              const val = bodyweight === "" ? null : Number(bodyweight)
              if (val !== settings.bodyweight) onSave({ bodyweight: val })
            }}
            className="h-11 w-full rounded-xl border border-border bg-secondary px-4 font-mono outline-none focus:border-primary"
            min={0}
            step={0.1}
            placeholder="Optional"
          />
        </div>
      </div>
    </div>
  )
}

// ── Workout Defaults Section ──

function WorkoutDefaultsSection({
  settings,
  onSave,
}: {
  settings: NonNullable<ReturnType<typeof useUser>["data"]>
  onSave: (data: Record<string, any>) => void
}) {
  const [restSec, setRestSec] = useState(settings.defaultRestSec)
  const [sets, setSets] = useState(settings.defaultSets)
  const [repsMin, setRepsMin] = useState(settings.defaultRepsMin)
  const [repsMax, setRepsMax] = useState(settings.defaultRepsMax)

  useEffect(() => {
    setRestSec(settings.defaultRestSec)
    setSets(settings.defaultSets)
    setRepsMin(settings.defaultRepsMin)
    setRepsMax(settings.defaultRepsMax)
  }, [settings])

  return (
    <div className="rounded-xl border border-border bg-card p-4">
      <div className="mb-4 flex items-center gap-2">
        <Dumbbell className="h-5 w-5 text-muted-foreground" />
        <h2 className="font-semibold">Workout Defaults</h2>
      </div>
      <div className="space-y-4">
        <div>
          <label className="mb-1.5 block text-sm font-medium">
            Default Rest Timer (seconds)
          </label>
          <input
            type="number"
            value={restSec}
            onChange={(e) => setRestSec(parseInt(e.target.value) || 0)}
            onBlur={() => {
              if (restSec !== settings.defaultRestSec)
                onSave({ defaultRestSec: restSec })
            }}
            className="h-11 w-full rounded-xl border border-border bg-secondary px-4 font-mono outline-none focus:border-primary"
            min={0}
            max={600}
            step={5}
          />
        </div>
        <div>
          <label className="mb-1.5 block text-sm font-medium">
            Default Sets per Exercise
          </label>
          <input
            type="number"
            value={sets}
            onChange={(e) => setSets(parseInt(e.target.value) || 1)}
            onBlur={() => {
              if (sets !== settings.defaultSets) onSave({ defaultSets: sets })
            }}
            className="h-11 w-full rounded-xl border border-border bg-secondary px-4 font-mono outline-none focus:border-primary"
            min={1}
            max={20}
          />
        </div>
        <div>
          <label className="mb-1.5 block text-sm font-medium">
            Default Rep Range
          </label>
          <div className="flex items-center gap-3">
            <input
              type="number"
              value={repsMin}
              onChange={(e) => setRepsMin(parseInt(e.target.value) || 1)}
              onBlur={() => {
                if (repsMin !== settings.defaultRepsMin)
                  onSave({ defaultRepsMin: repsMin })
              }}
              className="h-11 w-full rounded-xl border border-border bg-secondary px-4 font-mono outline-none focus:border-primary"
              min={1}
              max={100}
              placeholder="Min"
            />
            <span className="text-muted-foreground">to</span>
            <input
              type="number"
              value={repsMax}
              onChange={(e) => setRepsMax(parseInt(e.target.value) || 1)}
              onBlur={() => {
                if (repsMax !== settings.defaultRepsMax)
                  onSave({ defaultRepsMax: repsMax })
              }}
              className="h-11 w-full rounded-xl border border-border bg-secondary px-4 font-mono outline-none focus:border-primary"
              min={1}
              max={100}
              placeholder="Max"
            />
          </div>
        </div>
      </div>
    </div>
  )
}

// ── 1RM Section ──
//
// Users can pin a manual one-rep max per exercise. The live workout uses these
// to convert a coach's %-prescription into a suggested weight (no manual
// override → falls back to the best estimated_1rm or max_weight PR on file).
// Deleting a row here reverts that exercise to the auto-derive fallback.

function OneRepMaxesSection({ unitSystem }: { unitSystem: string }) {
  const { toast } = useToast()
  const { data: oneRepMaxes, isLoading, upsert, remove } = useManualOneRepMaxes()
  const [pickerOpen, setPickerOpen] = useState(false)
  const [pickerQuery, setPickerQuery] = useState("")
  const [pendingExercise, setPendingExercise] = useState<Exercise | null>(null)
  const [pendingWeight, setPendingWeight] = useState("")
  const unitLabel = unitSystem === "metric" ? "kg" : "lbs"

  const { data: searchableExercises } = useExercises({
    search: pickerQuery,
    enabled: pickerOpen,
  })

  function handleSelectExercise(exercise: Exercise) {
    setPickerOpen(false)
    setPickerQuery("")
    setPendingExercise(exercise)
    setPendingWeight("")
  }

  function handleSavePending() {
    if (!pendingExercise) return
    const weight = Number(pendingWeight)
    if (!weight || weight <= 0) {
      toast("Enter a weight above zero", "error")
      return
    }
    upsert.mutate(
      { exerciseId: pendingExercise.id, weight },
      {
        onSuccess: () => {
          toast(`${pendingExercise.name} 1RM saved`, "success")
          setPendingExercise(null)
          setPendingWeight("")
        },
        onError: () => toast("Failed to save 1RM", "error"),
      },
    )
  }

  return (
    <div className="rounded-xl border border-border bg-card p-4">
      <div className="mb-1 flex items-center gap-2">
        <Gauge className="h-5 w-5 text-muted-foreground" />
        <h2 className="font-semibold">One-Rep Maxes</h2>
      </div>
      <p className="mb-4 text-xs text-muted-foreground">
        Coach-prescribed %-of-1RM sets use these to suggest a working weight.
        Exercises without a saved 1RM fall back to your best PR estimate.
      </p>

      {isLoading ? (
        <div className="flex items-center justify-center py-6">
          <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
        </div>
      ) : (
        <div className="space-y-2">
          {oneRepMaxes.length === 0 && !pendingExercise ? (
            <p className="rounded-lg border border-dashed border-border bg-secondary/30 px-3 py-4 text-center text-sm text-muted-foreground">
              No 1RMs saved yet.
            </p>
          ) : null}

          {oneRepMaxes.map((entry) => (
            <OneRepMaxRow
              key={entry.exerciseId}
              entry={entry}
              unitLabel={unitLabel}
              onSave={(weight) =>
                upsert.mutate(
                  { exerciseId: entry.exerciseId, weight },
                  {
                    onSuccess: () => toast("1RM updated", "success"),
                    onError: () => toast("Failed to update", "error"),
                  },
                )
              }
              onDelete={() => {
                if (!confirm(`Remove the saved 1RM for ${entry.exerciseName || "this exercise"}? It will fall back to your auto-derived PR estimate.`)) return
                remove.mutate(entry.exerciseId, {
                  onSuccess: () => toast("1RM removed", "success"),
                  onError: () => toast("Failed to remove", "error"),
                })
              }}
            />
          ))}

          {pendingExercise ? (
            <div className="flex items-center gap-2 rounded-lg border border-primary/40 bg-primary/5 p-2.5">
              <span className="flex-1 truncate text-sm font-medium">
                {pendingExercise.name}
              </span>
              <input
                type="number"
                value={pendingWeight}
                onChange={(e) => setPendingWeight(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") handleSavePending()
                  if (e.key === "Escape") setPendingExercise(null)
                }}
                placeholder={unitLabel}
                className="h-9 w-24 rounded-lg border border-border bg-secondary px-2 text-right font-mono text-sm outline-none focus:border-primary"
                min={0}
                step={2.5}
                autoFocus
              />
              <button
                type="button"
                onClick={handleSavePending}
                disabled={upsert.isPending}
                className="rounded-lg bg-primary px-3 h-9 text-sm font-medium text-primary-foreground hover:bg-primary/90 disabled:opacity-50"
              >
                Save
              </button>
              <button
                type="button"
                onClick={() => setPendingExercise(null)}
                className="rounded-lg h-9 w-9 flex items-center justify-center text-muted-foreground hover:text-foreground"
                title="Cancel"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          ) : null}

          <button
            type="button"
            onClick={() => setPickerOpen(true)}
            className="mt-2 flex h-10 w-full items-center justify-center gap-1.5 rounded-lg border border-dashed border-border text-sm font-medium text-muted-foreground hover:border-primary hover:text-primary transition-colors"
          >
            <Plus className="h-4 w-4" />
            Add 1RM
          </button>
        </div>
      )}

      <ExercisePickerModal
        open={pickerOpen}
        searchQuery={pickerQuery}
        onSearchChange={setPickerQuery}
        exercises={searchableExercises}
        onSelect={handleSelectExercise}
        onClose={() => {
          setPickerOpen(false)
          setPickerQuery("")
        }}
      />
    </div>
  )
}

function OneRepMaxRow({
  entry,
  unitLabel,
  onSave,
  onDelete,
}: {
  entry: { exerciseId: string; exerciseName?: string; weight: number }
  unitLabel: string
  onSave: (weight: number) => void
  onDelete: () => void
}) {
  const [value, setValue] = useState(String(entry.weight))

  useEffect(() => {
    setValue(String(entry.weight))
  }, [entry.weight])

  function commit() {
    const num = Number(value)
    if (!num || num <= 0 || num === entry.weight) {
      setValue(String(entry.weight))
      return
    }
    onSave(num)
  }

  return (
    <div className="flex items-center gap-2 rounded-lg border border-border bg-secondary/30 p-2.5">
      <span className="flex-1 truncate text-sm font-medium">
        {entry.exerciseName || entry.exerciseId}
      </span>
      <div className="flex items-center gap-1">
        <input
          type="number"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          onBlur={commit}
          onKeyDown={(e) => {
            if (e.key === "Enter") (e.target as HTMLInputElement).blur()
            if (e.key === "Escape") {
              setValue(String(entry.weight))
              ;(e.target as HTMLInputElement).blur()
            }
          }}
          className="h-9 w-20 rounded-lg border border-border bg-secondary px-2 text-right font-mono text-sm outline-none focus:border-primary"
          min={0}
          step={2.5}
        />
        <span className="text-xs text-muted-foreground w-6">{unitLabel}</span>
      </div>
      <button
        type="button"
        onClick={onDelete}
        className="rounded-lg h-9 w-9 flex items-center justify-center text-muted-foreground hover:text-destructive"
        title="Remove 1RM"
      >
        <Trash2 className="h-4 w-4" />
      </button>
    </div>
  )
}

// ── Display Preferences Section ──

function DisplaySection({
  settings,
  onSave,
}: {
  settings: NonNullable<ReturnType<typeof useUser>["data"]>
  onSave: (data: Record<string, any>) => void
}) {
  return (
    <div className="rounded-xl border border-border bg-card p-4">
      <div className="mb-4 flex items-center gap-2">
        <SlidersHorizontal className="h-5 w-5 text-muted-foreground" />
        <h2 className="font-semibold">Display Preferences</h2>
      </div>
      <div className="space-y-4">
        {/* Unit system toggle */}
        <div className="flex items-center justify-between">
          <div>
            <p className="text-sm font-medium">Unit System</p>
            <p className="text-xs text-muted-foreground">Weight display unit</p>
          </div>
          <div className="flex overflow-hidden rounded-xl border border-border">
            {(["imperial", "metric"] as const).map((unit) => (
              <button
                key={unit}
                onClick={() => {
                  if (unit !== settings.unitSystem)
                    onSave({ unitSystem: unit })
                }}
                className={cn(
                  "px-4 py-2 text-sm font-medium transition-colors",
                  settings.unitSystem === unit
                    ? "bg-primary text-primary-foreground"
                    : "bg-secondary text-muted-foreground hover:text-foreground",
                )}
              >
                {unit === "imperial" ? "lbs" : "kg"}
              </button>
            ))}
          </div>
        </div>

        {/* Show RPE toggle */}
        <div className="flex items-center justify-between">
          <div>
            <p className="text-sm font-medium">Show RPE</p>
            <p className="text-xs text-muted-foreground">Rate of perceived exertion</p>
          </div>
          <Switch
            checked={settings.showRpe}
            onCheckedChange={(v) => onSave({ showRpe: v })}
          />
        </div>

        {/* Show RIR toggle */}
        <div className="flex items-center justify-between">
          <div>
            <p className="text-sm font-medium">Show RIR</p>
            <p className="text-xs text-muted-foreground">Reps in reserve</p>
          </div>
          <Switch
            checked={settings.showRir}
            onCheckedChange={(v) => onSave({ showRir: v })}
          />
        </div>
      </div>
    </div>
  )
}

function CoachingSection({
  settings,
  onSave,
}: {
  settings: NonNullable<ReturnType<typeof useUser>["data"]>
  onSave: (data: Record<string, any>) => void
}) {
  return (
    <div className="rounded-xl border border-border bg-card p-4">
      <div className="mb-4 flex items-center gap-2">
        <Users className="h-5 w-5 text-muted-foreground" />
        <h2 className="font-semibold">Coaching</h2>
      </div>
      <div className="flex items-center justify-between">
        <div className="pr-4">
          <p className="text-sm font-medium">Coach mode</p>
          <p className="text-xs text-muted-foreground">
            Adds the Coaching section to your sidebar so you can invite and manage clients.
            Turn off to hide it again — your existing clients keep their access.
          </p>
        </div>
        <Switch
          checked={settings.isCoach}
          onCheckedChange={(v) => onSave({ isCoach: v })}
        />
      </div>
    </div>
  )
}

// ── Data Import/Export Section ──

type ExportFormat = "json" | "csv" | "tsv"
type ImportStep = "idle" | "preview" | "importing" | "done" | "error"

function DataSection() {
  const { toast } = useToast()
  const queryClient = useQueryClient()

  const [exportFormat, setExportFormat] = useState<ExportFormat>("json")
  const [exporting, setExporting] = useState(false)

  const [importStep, setImportStep] = useState<ImportStep>("idle")
  const [importPreviewData, setImportPreviewData] = useState<ImportPreview | null>(null)
  const [importMigrationData, setImportMigrationData] = useState<MigrationData | null>(null)
  const [importProgress, setImportProgress] = useState({ step: "", current: 0, total: 0 })
  const [importError, setImportError] = useState<string | null>(null)
  const [importResult, setImportResult] = useState<ImportSummary | null>(null)

  const handleExport = async () => {
    setExporting(true)
    try {
      const { blob, filename } = await exportData(exportFormat)
      downloadBlob(blob, filename)
      toast("Data exported successfully", "success")
    } catch (err) {
      toast(err instanceof Error ? err.message : "Export failed", "error")
    } finally {
      setExporting(false)
    }
  }

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return

    try {
      const result = await previewImport(file)
      setImportPreviewData(result.preview)
      setImportMigrationData(result.data)
      setImportStep("preview")
    } catch (err) {
      setImportError(err instanceof Error ? err.message : "Failed to read file")
      setImportStep("error")
    }

    e.target.value = ""
  }

  const handleImport = async (duplicateAction?: DuplicateAction) => {
    if (!importMigrationData) return
    setImportStep("importing")

    try {
      // Skip overwriting user settings for third-party imports (Hevy, Strong)
      const isThirdParty = importPreviewData?.format.type === "hevy-csv" ||
        importPreviewData?.format.type === "strong-csv"
      const result = await executeImport(importMigrationData, (step, current, total) => {
        setImportProgress({ step, current, total })
      }, { skipSettings: isThirdParty, duplicateAction })
      setImportResult(result)
      setImportStep("done")
      queryClient.invalidateQueries()
    } catch (err) {
      setImportError(err instanceof Error ? err.message : "Import failed")
      setImportStep("error")
    }
  }

  const resetImport = () => {
    setImportStep("idle")
    setImportPreviewData(null)
    setImportMigrationData(null)
    setImportError(null)
    setImportResult(null)
    setImportProgress({ step: "", current: 0, total: 0 })
  }

  return (
    <div className="rounded-xl border border-border bg-card p-4">
      <div className="mb-4 flex items-center gap-2">
        <HardDrive className="h-5 w-5 text-muted-foreground" />
        <h2 className="font-semibold">Data</h2>
      </div>

      <div className="space-y-6">
        {/* Export */}
        <div className="space-y-3">
          <div>
            <p className="text-sm font-medium">Export</p>
            <p className="text-xs text-muted-foreground">
              Download your workout data
            </p>
          </div>

          <div className="flex items-center gap-3">
            <div className="flex overflow-hidden rounded-xl border border-border">
              {(["json", "csv", "tsv"] as const).map((fmt) => (
                <button
                  key={fmt}
                  onClick={() => setExportFormat(fmt)}
                  className={cn(
                    "px-4 py-2 text-sm font-medium uppercase transition-colors",
                    exportFormat === fmt
                      ? "bg-primary text-primary-foreground"
                      : "bg-secondary text-muted-foreground hover:text-foreground",
                  )}
                >
                  {fmt}
                </button>
              ))}
            </div>

            <button
              onClick={handleExport}
              disabled={exporting}
              className="flex items-center gap-2 rounded-xl bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90 transition-colors disabled:opacity-50"
            >
              {exporting ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Download className="h-4 w-4" />
              )}
              {exporting ? "Exporting..." : "Export All Data"}
            </button>
          </div>

          <p className="text-xs text-muted-foreground">
            {exportFormat === "json"
              ? "Full backup \u2014 includes all workouts, templates, exercises, and settings. Can be re-imported into Skwotty."
              : "Flat spreadsheet format \u2014 one row per set. Great for analysis in Excel or Google Sheets."}
          </p>
        </div>

        <div className="border-t border-border" />

        {/* Import */}
        <div className="space-y-3">
          <div>
            <p className="text-sm font-medium">Import</p>
            <p className="text-xs text-muted-foreground">
              Import from Skwotty, Hevy, or Strong exports
            </p>
          </div>

          {importStep === "idle" && (
            <label className="block cursor-pointer rounded-xl border-2 border-dashed border-border hover:border-primary/50 p-6 text-center transition-colors">
              <input
                type="file"
                accept=".json,.csv,.tsv"
                onChange={handleFileSelect}
                className="hidden"
              />
              <Upload className="mx-auto h-8 w-8 text-muted-foreground mb-2" />
              <p className="text-sm font-medium">Click to upload a file</p>
              <p className="text-xs text-muted-foreground mt-1">
                Supports .json, .csv, .tsv from Skwotty, Hevy, or Strong
              </p>
            </label>
          )}

          {importStep === "preview" && importPreviewData && (
            <div className="rounded-xl border border-border bg-secondary/30 p-4 space-y-3">
              <div className="flex items-center gap-2">
                <FileText className="h-4 w-4 text-primary" />
                <span className="text-sm font-medium">
                  Detected: {formatLabel(importPreviewData.format)}
                </span>
              </div>

              <div className="space-y-1.5">
                <div className="flex justify-between text-sm">
                  <span className="text-muted-foreground">Workouts</span>
                  <span className="font-mono">{importPreviewData.workoutCount}</span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-muted-foreground">Exercises</span>
                  <span className="font-mono">{importPreviewData.exerciseCount}</span>
                </div>
                {importPreviewData.dateRange && (
                  <div className="flex justify-between text-sm">
                    <span className="text-muted-foreground">Date range</span>
                    <span className="font-mono text-xs">
                      {new Date(importPreviewData.dateRange.earliest).toLocaleDateString()} &mdash;{" "}
                      {new Date(importPreviewData.dateRange.latest).toLocaleDateString()}
                    </span>
                  </div>
                )}
              </div>

              {importPreviewData.duplicateWorkoutCount > 0 && (
                <div className="rounded-lg border border-yellow-500/30 bg-yellow-500/10 px-3 py-2">
                  <p className="text-sm text-yellow-400">
                    {importPreviewData.duplicateWorkoutCount} of{" "}
                    {importPreviewData.workoutCount} workouts already exist on
                    this device
                  </p>
                </div>
              )}

              <div className="flex gap-3 pt-1">
                <button
                  onClick={resetImport}
                  className="flex-1 rounded-xl border border-border px-4 py-2.5 text-sm hover:bg-secondary transition-colors"
                >
                  Cancel
                </button>
                {importPreviewData.duplicateWorkoutCount > 0 ? (
                  <>
                    <button
                      onClick={() => handleImport("skip")}
                      className="flex-1 rounded-xl bg-primary px-4 py-2.5 text-sm font-medium text-primary-foreground hover:bg-primary/90 transition-colors"
                    >
                      Skip Duplicates
                    </button>
                    <button
                      onClick={() => handleImport("import")}
                      className="flex-1 rounded-xl border border-border px-4 py-2.5 text-sm hover:bg-secondary transition-colors"
                    >
                      Import All
                    </button>
                  </>
                ) : (
                  <button
                    onClick={() => handleImport("import")}
                    className="flex-1 rounded-xl bg-primary px-4 py-2.5 text-sm font-medium text-primary-foreground hover:bg-primary/90 transition-colors"
                  >
                    Import Data
                  </button>
                )}
              </div>
            </div>
          )}

          {importStep === "importing" && (
            <div className="rounded-xl border border-border bg-secondary/30 p-4 space-y-3 text-center">
              <Loader2 className="mx-auto h-6 w-6 animate-spin text-primary" />
              <p className="text-sm font-medium">Importing...</p>
              <p className="text-xs text-muted-foreground">{importProgress.step}</p>
              {importProgress.total > 0 && (
                <div className="w-full bg-secondary rounded-full h-1.5">
                  <div
                    className="bg-primary h-1.5 rounded-full transition-all"
                    style={{ width: `${Math.round((importProgress.current / importProgress.total) * 100)}%` }}
                  />
                </div>
              )}
            </div>
          )}

          {importStep === "done" && importResult && (
            <div className="rounded-xl border border-border bg-secondary/30 p-4 space-y-3 text-center">
              <Check className="mx-auto h-6 w-6 text-green-500" />
              <p className="text-sm font-medium">Import complete</p>
              <p className="text-xs text-muted-foreground">
                {importResult.workouts} workouts, {importResult.exercises} exercises imported
              </p>
              <button
                onClick={resetImport}
                className="rounded-xl border border-border px-4 py-2 text-sm hover:bg-secondary transition-colors"
              >
                Done
              </button>
            </div>
          )}

          {importStep === "error" && (
            <div className="rounded-xl border border-destructive/30 bg-secondary/30 p-4 space-y-3 text-center">
              <AlertCircle className="mx-auto h-6 w-6 text-destructive" />
              <p className="text-sm font-medium">Import failed</p>
              <p className="text-xs text-destructive">{importError}</p>
              <button
                onClick={resetImport}
                className="rounded-xl border border-border px-4 py-2 text-sm hover:bg-secondary transition-colors"
              >
                Try Again
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

