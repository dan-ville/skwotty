import { useState, useEffect } from "react"
import { createFileRoute } from "@tanstack/react-router"
import { User, Dumbbell, SlidersHorizontal } from "lucide-react"
import { useUser } from "@/lib/api"
import { useToast } from "@/components/ui/toast"
import { cn } from "@/lib/utils"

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
        <DisplaySection
          settings={settings}
          onSave={(data) =>
            updateSettings.mutate(data, {
              onSuccess: () => toast("Preferences updated", "success"),
              onError: () => toast("Failed to update", "error"),
            })
          }
        />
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
          <ToggleSwitch
            checked={settings.showRpe}
            onChange={(v) => onSave({ showRpe: v })}
          />
        </div>

        {/* Show RIR toggle */}
        <div className="flex items-center justify-between">
          <div>
            <p className="text-sm font-medium">Show RIR</p>
            <p className="text-xs text-muted-foreground">Reps in reserve</p>
          </div>
          <ToggleSwitch
            checked={settings.showRir}
            onChange={(v) => onSave({ showRir: v })}
          />
        </div>
      </div>
    </div>
  )
}

// ── Toggle Switch ──

function ToggleSwitch({
  checked,
  onChange,
}: {
  checked: boolean
  onChange: (v: boolean) => void
}) {
  return (
    <button
      onClick={() => onChange(!checked)}
      className={cn(
        "relative h-7 w-12 rounded-full transition-colors",
        checked ? "bg-primary" : "bg-secondary border border-border",
      )}
    >
      <span
        className={cn(
          "absolute top-0.5 h-6 w-6 rounded-full bg-white shadow transition-transform",
          checked ? "translate-x-5" : "translate-x-0.5",
        )}
      />
    </button>
  )
}
