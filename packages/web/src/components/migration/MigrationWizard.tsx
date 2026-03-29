import { useState, useCallback } from "react"
import { parseExportData, getImportSummary, importData } from "@/lib/migration/importer"
import type { MigrationData, ImportSummary } from "@/lib/migration/importer"
import { getSQLocal } from "@/lib/database"
import { createSQLocalAdapter } from "@/lib/sqlocal-adapter"
import { getDeviceUserId } from "@/lib/device-user"

type Step = "upload" | "preview" | "importing" | "done" | "error"

export function MigrationWizard() {
  const [step, setStep] = useState<Step>("upload")
  const [data, setData] = useState<MigrationData | null>(null)
  const [summary, setSummary] = useState<ImportSummary | null>(null)
  const [progress, setProgress] = useState({ step: "", current: 0, total: 0 })
  const [error, setError] = useState<string | null>(null)

  const handleFileUpload = useCallback(async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return

    try {
      const text = await file.text()
      const parsed = parseExportData(text)
      setData(parsed)
      setSummary(getImportSummary(parsed))
      setStep("preview")
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to parse export file")
      setStep("error")
    }
  }, [])

  const handleImport = useCallback(async () => {
    if (!data) return

    const sq = getSQLocal()
    if (!sq) {
      setError("Database not initialized")
      setStep("error")
      return
    }

    setStep("importing")

    try {
      const result = await importData(sq, getDeviceUserId(), data, (step, current, total) => {
        setProgress({ step, current, total })
      }, { syncDb: createSQLocalAdapter(sq) })
      setSummary(result)
      setStep("done")
    } catch (err) {
      setError(err instanceof Error ? err.message : "Import failed")
      setStep("error")
    }
  }, [data])

  return (
    <div className="mx-auto max-w-lg space-y-6">
      {step === "upload" && (
        <div className="rounded-xl border border-border bg-card p-6 space-y-4">
          <h2 className="text-lg font-semibold">Import Your Data</h2>
          <p className="text-sm text-muted-foreground">
            Upload your exported JSON file from the old Skwotty server to import
            your workout history, templates, and personal records.
          </p>

          <label className="block cursor-pointer rounded-lg border-2 border-dashed border-border hover:border-primary/50 p-8 text-center transition-colors">
            <input
              type="file"
              accept=".json"
              onChange={handleFileUpload}
              className="hidden"
            />
            <div className="space-y-2">
              <p className="text-2xl">{"\uD83D\uDCC1"}</p>
              <p className="text-sm font-medium">Click to upload export file</p>
              <p className="text-xs text-muted-foreground">.json file from export script</p>
            </div>
          </label>
        </div>
      )}

      {step === "preview" && summary && data && (
        <div className="rounded-xl border border-border bg-card p-6 space-y-4">
          <h2 className="text-lg font-semibold">Review Import</h2>
          <p className="text-sm text-muted-foreground">
            Data from <span className="font-medium">{data.user.email}</span>,
            exported {new Date(data.exportedAt).toLocaleDateString()}
          </p>

          <div className="space-y-2">
            <SummaryRow label="Custom Exercises" count={summary.exercises} />
            <SummaryRow label="Workouts" count={summary.workouts} />
            <SummaryRow label="Templates" count={summary.templates} />
            <SummaryRow label="Personal Records" count={summary.personalRecords} />
            <SummaryRow label="Programs" count={summary.programs} />
          </div>

          <div className="flex gap-3">
            <button
              onClick={() => { setStep("upload"); setData(null); setSummary(null) }}
              className="flex-1 rounded-lg border border-border px-4 py-2.5 text-sm hover:bg-secondary transition-colors"
            >
              Back
            </button>
            <button
              onClick={handleImport}
              className="flex-1 rounded-lg bg-primary px-4 py-2.5 text-sm font-medium text-primary-foreground hover:bg-primary/90 transition-colors"
            >
              Import Data
            </button>
          </div>
        </div>
      )}

      {step === "importing" && (
        <div className="rounded-xl border border-border bg-card p-6 space-y-4 text-center">
          <div className="h-8 w-8 mx-auto animate-spin rounded-full border-2 border-primary border-t-transparent" />
          <h2 className="text-lg font-semibold">Importing...</h2>
          <p className="text-sm text-muted-foreground">{progress.step}</p>
          {progress.total > 0 && (
            <div className="w-full bg-secondary rounded-full h-2">
              <div
                className="bg-primary h-2 rounded-full transition-all"
                style={{ width: `${Math.round((progress.current / progress.total) * 100)}%` }}
              />
            </div>
          )}
        </div>
      )}

      {step === "done" && summary && (
        <div className="rounded-xl border border-border bg-card p-6 space-y-4 text-center">
          <p className="text-3xl">{"\u2705"}</p>
          <h2 className="text-lg font-semibold">Import Complete!</h2>
          <p className="text-sm text-muted-foreground">
            Successfully imported {summary.workouts} workouts,{" "}
            {summary.exercises} exercises, and {summary.personalRecords} personal records.
          </p>
          <a
            href="/"
            className="inline-block rounded-lg bg-primary px-6 py-2.5 text-sm font-medium text-primary-foreground hover:bg-primary/90 transition-colors"
          >
            Go to Dashboard
          </a>
        </div>
      )}

      {step === "error" && (
        <div className="rounded-xl border border-destructive/30 bg-card p-6 space-y-4 text-center">
          <p className="text-3xl">{"\u274C"}</p>
          <h2 className="text-lg font-semibold">Import Failed</h2>
          <p className="text-sm text-destructive">{error}</p>
          <button
            onClick={() => { setStep("upload"); setError(null) }}
            className="rounded-lg border border-border px-6 py-2.5 text-sm hover:bg-secondary transition-colors"
          >
            Try Again
          </button>
        </div>
      )}
    </div>
  )
}

function SummaryRow({ label, count }: { label: string; count: number }) {
  return (
    <div className="flex items-center justify-between rounded-lg bg-secondary/50 px-4 py-2">
      <span className="text-sm">{label}</span>
      <span className="font-mono text-sm font-medium">{count}</span>
    </div>
  )
}
