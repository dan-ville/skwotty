# Data Export/Import Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Allow users to export Skwotty data (JSON/CSV/TSV) and import workout history from Skwotty, Hevy, and Strong formats.

**Architecture:** All importers normalize to `MigrationData` (the existing intermediate format). Export builds data from service queries. The existing `importData()` in `importer.ts` handles DB insertion. A new "Data" section on the Settings page provides the UI.

**Tech Stack:** TypeScript, SQLocal (browser SQLite), TanStack Query, React, Tailwind CSS v4

---

### Task 1: CSV Utility — Parser and Generator

**Files:**
- Create: `packages/web/src/lib/data-io/csv.ts`

**Step 1: Create CSV utility**

This module handles both parsing and generating CSV/TSV. It correctly handles quoted fields with embedded commas, newlines, and escaped quotes per RFC 4180.

```typescript
// packages/web/src/lib/data-io/csv.ts

/**
 * Minimal CSV parser/generator supporting RFC 4180 (quoted fields, embedded commas/newlines).
 * Works for both CSV (comma) and TSV (tab) by parameterizing the delimiter.
 */

export function parseCSV(text: string, delimiter = ","): string[][] {
  const rows: string[][] = []
  let row: string[] = []
  let field = ""
  let inQuotes = false
  let i = 0

  while (i < text.length) {
    const ch = text[i]

    if (inQuotes) {
      if (ch === '"') {
        if (i + 1 < text.length && text[i + 1] === '"') {
          field += '"'
          i += 2
        } else {
          inQuotes = false
          i++
        }
      } else {
        field += ch
        i++
      }
    } else {
      if (ch === '"') {
        inQuotes = true
        i++
      } else if (ch === delimiter) {
        row.push(field)
        field = ""
        i++
      } else if (ch === "\r") {
        // Skip \r, handle \n next
        i++
      } else if (ch === "\n") {
        row.push(field)
        field = ""
        if (row.length > 1 || row[0] !== "") rows.push(row)
        row = []
        i++
      } else {
        field += ch
        i++
      }
    }
  }

  // Last field/row
  if (field !== "" || row.length > 0) {
    row.push(field)
    rows.push(row)
  }

  return rows
}

function escapeField(value: string, delimiter: string): string {
  if (value.includes(delimiter) || value.includes('"') || value.includes("\n")) {
    return '"' + value.replace(/"/g, '""') + '"'
  }
  return value
}

export function generateCSV(headers: string[], rows: (string | number | null | undefined)[][], delimiter = ","): string {
  const lines: string[] = []
  lines.push(headers.map((h) => escapeField(h, delimiter)).join(delimiter))
  for (const row of rows) {
    lines.push(row.map((v) => escapeField(String(v ?? ""), delimiter)).join(delimiter))
  }
  return lines.join("\n")
}
```

**Step 2: Commit**

```bash
git add packages/web/src/lib/data-io/csv.ts
git commit -m "feat: add CSV/TSV parser and generator utility"
```

---

### Task 2: JSON Export

**Files:**
- Create: `packages/web/src/lib/data-io/export/json.ts`

**Step 1: Create JSON exporter**

Queries all user data via the existing `api` service object and builds the `MigrationData` shape. This is the full-fidelity export format.

```typescript
// packages/web/src/lib/data-io/export/json.ts

import { api } from "@/lib/api"
import type { MigrationData } from "@/lib/migration/importer"

export async function exportJSON(): Promise<MigrationData> {
  const [settings, exercises, workoutsRaw, templatesRaw] = await Promise.all([
    api.user.getSettings(),
    api.exercises.list(),
    api.workouts.list(),
    api.templates.list(),
  ])

  // Fetch full workout details for all completed/planned workouts
  const workoutDetails = await Promise.all(
    workoutsRaw
      .filter((w) => w.status !== "template")
      .map((w) => api.workouts.getById(w.id))
  )
  const workouts = workoutDetails.filter(Boolean)

  // Fetch full template details
  const templateDetails = await Promise.all(
    templatesRaw.map((t) => api.templates.getById(t.id))
  )
  const templates = templateDetails.filter(Boolean)

  // Fetch analytics for personal records
  const analytics = await api.analytics.getAll()

  const personalRecords: MigrationData["personalRecords"] = []
  for (const ex of analytics.personalRecords) {
    for (const r of ex.records) {
      personalRecords.push({
        id: r.id,
        exerciseId: ex.exerciseId,
        recordType: r.recordType,
        value: r.value,
        achievedAt: r.achievedAt,
      })
    }
  }

  // Only export custom exercises (seed library is already on every device)
  const customExercises = exercises.filter((e) => e.isCustom)

  return {
    version: 1,
    exportedAt: new Date().toISOString(),
    user: {
      email: settings.email,
      name: settings.name,
      settings: {
        unitSystem: settings.unitSystem,
        defaultRestSec: settings.defaultRestSec,
        showRpe: settings.showRpe,
        showRir: settings.showRir,
        bodyweight: settings.bodyweight,
        defaultRepsMin: settings.defaultRepsMin,
        defaultRepsMax: settings.defaultRepsMax,
        defaultSets: settings.defaultSets,
        isCoach: settings.isCoach,
      },
    },
    exercises: customExercises.map((e) => ({
      id: e.id,
      name: e.name,
      category: e.category,
      primaryMuscles: e.primaryMuscles,
      secondaryMuscles: e.secondaryMuscles,
      equipment: e.equipment,
      instructions: e.instructions,
      isCustom: e.isCustom,
      isBodyweight: e.isBodyweight,
    })),
    workouts: workouts.map((w) => ({
      id: w!.id,
      name: w!.name,
      description: w!.description,
      status: w!.status,
      startedAt: w!.startedAt,
      completedAt: w!.completedAt,
      durationSec: w!.durationSec,
      notes: w!.notes,
      bodyweight: w!.bodyweight,
      exercises: w!.exercises.map((we) => ({
        id: we.id,
        exerciseId: we.exercise.id,
        order: we.order,
        supersetGroup: we.supersetGroup,
        notes: we.notes,
        isWarmup: we.isWarmup,
        restSeconds: we.restSeconds,
        weightUnit: we.weightUnit,
        sets: we.sets.map((s) => ({
          id: s.id,
          setNumber: s.setNumber,
          setType: s.setType,
          weight: s.weight,
          reps: s.reps,
          rpe: s.rpe,
          rir: s.rir,
          completed: s.completed,
          isBodyweight: s.isBodyweight,
        })),
      })),
    })),
    templates: templates.map((t) => ({
      id: t!.id,
      name: t!.name,
      description: t!.description,
      exercises: t!.exercises.map((te) => ({
        id: te.id,
        exerciseId: te.exercise.id,
        order: te.order,
        supersetGroup: te.supersetGroup,
        notes: te.notes,
        restSeconds: te.restSeconds,
        weightUnit: te.weightUnit,
        sets: te.sets.map((s) => ({
          setNumber: s.setNumber,
          setType: s.setType,
          weight: s.weight,
          reps: s.reps,
          rpe: s.rpe,
        })),
      })),
    })),
    personalRecords,
    programs: [],
    coaching: { relationships: [], invites: [] },
  }
}
```

**Step 2: Commit**

```bash
git add packages/web/src/lib/data-io/export/json.ts
git commit -m "feat: add JSON export (full MigrationData format)"
```

---

### Task 3: CSV/TSV Export

**Files:**
- Create: `packages/web/src/lib/data-io/export/csv-export.ts`

**Step 1: Create CSV exporter**

Flattens workouts into one row per set — denormalized for spreadsheet analysis.

```typescript
// packages/web/src/lib/data-io/export/csv-export.ts

import { api } from "@/lib/api"
import { generateCSV } from "../csv"

const HEADERS = [
  "Date",
  "Workout Name",
  "Exercise Name",
  "Equipment",
  "Set Number",
  "Set Type",
  "Weight",
  "Reps",
  "RPE",
  "RIR",
  "Duration (s)",
  "Weight Unit",
  "Exercise Notes",
  "Workout Notes",
  "Superset Group",
]

export async function exportCSV(delimiter = ","): Promise<string> {
  const workoutsRaw = await api.workouts.list()
  const completedIds = workoutsRaw
    .filter((w) => w.status === "completed" || w.status === "in_progress")
    .map((w) => w.id)

  const workoutDetails = await Promise.all(
    completedIds.map((id) => api.workouts.getById(id))
  )

  const rows: (string | number | null)[][] = []

  for (const w of workoutDetails) {
    if (!w) continue
    const date = w.completedAt || w.startedAt || ""

    for (const we of w.exercises) {
      for (const s of we.sets) {
        rows.push([
          date,
          w.name,
          we.exercise.name,
          we.exercise.equipment,
          s.setNumber,
          s.setType,
          s.weight,
          s.reps,
          s.rpe,
          s.rir,
          null, // duration — sets don't track this currently
          we.weightUnit,
          we.notes || null,
          w.notes || null,
          we.supersetGroup,
        ])
      }
    }
  }

  return generateCSV(HEADERS, rows, delimiter)
}
```

**Step 2: Commit**

```bash
git add packages/web/src/lib/data-io/export/csv-export.ts
git commit -m "feat: add CSV/TSV export (flat one-row-per-set format)"
```

---

### Task 4: Export Orchestrator

**Files:**
- Create: `packages/web/src/lib/data-io/export/index.ts`

**Step 1: Create export orchestrator**

Single entry point that generates a downloadable Blob for any format.

```typescript
// packages/web/src/lib/data-io/export/index.ts

import { exportJSON } from "./json"
import { exportCSV } from "./csv-export"

export type ExportFormat = "json" | "csv" | "tsv"

export async function exportData(format: ExportFormat): Promise<{ blob: Blob; filename: string }> {
  const date = new Date().toISOString().slice(0, 10)

  if (format === "json") {
    const data = await exportJSON()
    const json = JSON.stringify(data, null, 2)
    return {
      blob: new Blob([json], { type: "application/json" }),
      filename: `skwotty-export-${date}.json`,
    }
  }

  const delimiter = format === "tsv" ? "\t" : ","
  const mimeType = format === "tsv" ? "text/tab-separated-values" : "text/csv"
  const content = await exportCSV(delimiter)

  return {
    blob: new Blob([content], { type: mimeType }),
    filename: `skwotty-export-${date}.${format}`,
  }
}

export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob)
  const a = document.createElement("a")
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  URL.revokeObjectURL(url)
}
```

**Step 2: Commit**

```bash
git add packages/web/src/lib/data-io/export/index.ts
git commit -m "feat: add export orchestrator with blob download helper"
```

---

### Task 5: Format Detector

**Files:**
- Create: `packages/web/src/lib/data-io/import/detector.ts`
- Create: `packages/web/src/lib/data-io/types.ts`

**Step 1: Create shared types**

```typescript
// packages/web/src/lib/data-io/types.ts

export type DetectedFormat =
  | { type: "skwotty-json" }
  | { type: "skwotty-csv"; delimiter: string }
  | { type: "hevy-csv"; delimiter: string }
  | { type: "strong-csv"; delimiter: string }
  | { type: "unknown"; reason: string }

export type ImportPreview = {
  format: DetectedFormat
  workoutCount: number
  exerciseCount: number
  dateRange: { earliest: string; latest: string } | null
}
```

**Step 2: Create format detector**

Examines file extension and header row to identify the source format.

```typescript
// packages/web/src/lib/data-io/import/detector.ts

import type { DetectedFormat } from "../types"
import { parseCSV } from "../csv"

export function detectFormat(filename: string, content: string): DetectedFormat {
  const ext = filename.split(".").pop()?.toLowerCase()

  // JSON detection
  if (ext === "json") {
    try {
      const data = JSON.parse(content)
      if (data.version && data.user && data.exercises) {
        return { type: "skwotty-json" }
      }
      return { type: "unknown", reason: "JSON file does not match Skwotty export format" }
    } catch {
      return { type: "unknown", reason: "Invalid JSON file" }
    }
  }

  // CSV/TSV detection
  if (ext === "csv" || ext === "tsv") {
    const delimiter = ext === "tsv" ? "\t" : ","
    const rows = parseCSV(content, delimiter)
    if (rows.length < 2) {
      return { type: "unknown", reason: "File has no data rows" }
    }

    const headers = rows[0].map((h) => h.trim().toLowerCase())

    // Hevy: has "exercise_title" and "set_index"
    if (headers.includes("exercise_title") && headers.includes("set_index")) {
      return { type: "hevy-csv", delimiter }
    }

    // Strong: has "Exercise Name" and "Set Order"
    if (headers.includes("exercise name") && headers.includes("set order")) {
      return { type: "strong-csv", delimiter }
    }

    // Skwotty CSV: has "Exercise Name" and "Set Number" and "Weight Unit"
    if (headers.includes("exercise name") && headers.includes("set number") && headers.includes("weight unit")) {
      return { type: "skwotty-csv", delimiter }
    }

    return { type: "unknown", reason: `Unrecognized CSV columns: ${rows[0].slice(0, 5).join(", ")}...` }
  }

  return { type: "unknown", reason: `Unsupported file type: .${ext}` }
}
```

**Step 3: Commit**

```bash
git add packages/web/src/lib/data-io/types.ts packages/web/src/lib/data-io/import/detector.ts
git commit -m "feat: add format auto-detection for import files"
```

---

### Task 6: Hevy CSV Importer

**Files:**
- Create: `packages/web/src/lib/data-io/import/hevy.ts`

**Step 1: Create Hevy parser**

Hevy CSV columns: `title, start_time, end_time, description, exercise_title, superset_id, exercise_notes, set_index, set_type, weight_lbs, reps, distance_miles, duration_seconds, rpe`

Groups rows by workout (based on `title` + `start_time`), then by exercise within each workout.

```typescript
// packages/web/src/lib/data-io/import/hevy.ts

import type { MigrationData } from "@/lib/migration/importer"
import { parseCSV } from "../csv"

export function parseHevyCSV(content: string, delimiter = ","): MigrationData {
  const rows = parseCSV(content, delimiter)
  if (rows.length < 2) throw new Error("Hevy CSV has no data rows")

  const headers = rows[0].map((h) => h.trim().toLowerCase())
  const col = (name: string) => headers.indexOf(name)

  const titleIdx = col("title")
  const startIdx = col("start_time")
  const endIdx = col("end_time")
  const descIdx = col("description")
  const exTitleIdx = col("exercise_title")
  const supersetIdx = col("superset_id")
  const exNotesIdx = col("exercise_notes")
  const setIdxCol = col("set_index")
  const setTypeIdx = col("set_type")
  const weightIdx = col("weight_lbs")
  const repsIdx = col("reps")
  const rpeIdx = col("rpe")
  const durationIdx = col("duration_seconds")

  // Group by workout (title + start_time)
  const workoutMap = new Map<string, {
    name: string
    startedAt: string | null
    completedAt: string | null
    description: string
    exercises: Map<string, {
      name: string
      supersetGroup: number | null
      notes: string
      sets: { setNumber: number; setType: string; weight: number | null; reps: number | null; rpe: number | null }[]
    }>
  }>()

  const exerciseNames = new Set<string>()

  for (let i = 1; i < rows.length; i++) {
    const r = rows[i]
    if (r.length < headers.length) continue

    const workoutKey = `${r[titleIdx]}|${r[startIdx]}`
    if (!workoutMap.has(workoutKey)) {
      workoutMap.set(workoutKey, {
        name: r[titleIdx] || "Workout",
        startedAt: r[startIdx] || null,
        completedAt: r[endIdx] || null,
        description: r[descIdx] || "",
        exercises: new Map(),
      })
    }

    const workout = workoutMap.get(workoutKey)!
    const exName = r[exTitleIdx] || "Unknown Exercise"
    exerciseNames.add(exName)

    // Use exercise name as key within workout to group sets
    // But Hevy can have the same exercise multiple times, so we need exercise name + superset_id
    const exKey = `${exName}|${r[supersetIdx] || ""}`
    if (!workout.exercises.has(exKey)) {
      workout.exercises.set(exKey, {
        name: exName,
        supersetGroup: r[supersetIdx] ? parseInt(r[supersetIdx]) || null : null,
        notes: r[exNotesIdx] || "",
        sets: [],
      })
    }

    const setType = mapHevySetType(r[setTypeIdx])
    workout.exercises.get(exKey)!.sets.push({
      setNumber: parseInt(r[setIdxCol]) || workout.exercises.get(exKey)!.sets.length + 1,
      setType,
      weight: r[weightIdx] ? parseFloat(r[weightIdx]) : null,
      reps: r[repsIdx] ? parseInt(r[repsIdx]) : null,
      rpe: r[rpeIdx] ? parseFloat(r[rpeIdx]) : null,
    })
  }

  // Build MigrationData
  const exercises: MigrationData["exercises"] = Array.from(exerciseNames).map((name) => ({
    id: crypto.randomUUID(),
    name,
    category: "other",
    primaryMuscles: "[]",
    secondaryMuscles: "[]",
    equipment: "other",
    instructions: "",
    isCustom: true,
    isBodyweight: false,
  }))

  const exerciseIdByName = new Map(exercises.map((e) => [e.name, e.id]))

  const workouts: MigrationData["workouts"] = Array.from(workoutMap.values()).map((w) => {
    let order = 0
    return {
      id: crypto.randomUUID(),
      name: w.name,
      description: w.description,
      status: "completed",
      startedAt: w.startedAt,
      completedAt: w.completedAt,
      durationSec: computeDuration(w.startedAt, w.completedAt),
      notes: "",
      bodyweight: null,
      exercises: Array.from(w.exercises.values()).map((ex) => ({
        id: crypto.randomUUID(),
        exerciseId: exerciseIdByName.get(ex.name) || crypto.randomUUID(),
        order: order++,
        supersetGroup: ex.supersetGroup,
        notes: ex.notes,
        isWarmup: false,
        restSeconds: null,
        weightUnit: "lbs",
        sets: ex.sets.map((s, idx) => ({
          id: crypto.randomUUID(),
          setNumber: idx + 1,
          setType: s.setType,
          weight: s.weight,
          reps: s.reps,
          rpe: s.rpe,
          rir: null,
          completed: true,
          isBodyweight: false,
        })),
      })),
    }
  })

  return {
    version: 1,
    exportedAt: new Date().toISOString(),
    user: {
      email: "",
      name: null,
      settings: {
        unitSystem: "imperial",
        defaultRestSec: 90,
        showRpe: true,
        showRir: false,
        bodyweight: null,
        defaultRepsMin: 8,
        defaultRepsMax: 12,
        defaultSets: 3,
        isCoach: false,
      },
    },
    exercises,
    workouts,
    templates: [],
    personalRecords: [],
    programs: [],
    coaching: { relationships: [], invites: [] },
  }
}

function mapHevySetType(type: string): string {
  const t = (type || "").toLowerCase().trim()
  if (t === "normal" || t === "working" || t === "") return "working"
  if (t === "warmup" || t === "warm up") return "warmup"
  if (t === "dropset" || t === "drop set") return "drop"
  if (t === "failure") return "failure"
  return "working"
}

function computeDuration(start: string | null, end: string | null): number | null {
  if (!start || !end) return null
  const diff = new Date(end).getTime() - new Date(start).getTime()
  return diff > 0 ? Math.round(diff / 1000) : null
}
```

**Step 2: Commit**

```bash
git add packages/web/src/lib/data-io/import/hevy.ts
git commit -m "feat: add Hevy CSV import parser"
```

---

### Task 7: Strong CSV Importer

**Files:**
- Create: `packages/web/src/lib/data-io/import/strong.ts`

**Step 1: Create Strong parser**

Strong CSV columns: `Date, Workout Name, Duration, Exercise Name, Set Order, Weight, Reps, Distance, Seconds, Notes, Workout Notes, RPE`

Groups rows by `Date` + `Workout Name`.

```typescript
// packages/web/src/lib/data-io/import/strong.ts

import type { MigrationData } from "@/lib/migration/importer"
import { parseCSV } from "../csv"

export function parseStrongCSV(content: string, delimiter = ","): MigrationData {
  const rows = parseCSV(content, delimiter)
  if (rows.length < 2) throw new Error("Strong CSV has no data rows")

  const headers = rows[0].map((h) => h.trim().toLowerCase())
  const col = (name: string) => headers.indexOf(name)

  const dateIdx = col("date")
  const nameIdx = col("workout name")
  const durationIdx = col("duration")
  const exNameIdx = col("exercise name")
  const setOrderIdx = col("set order")
  const weightIdx = col("weight")
  const repsIdx = col("reps")
  const notesIdx = col("notes")
  const workoutNotesIdx = col("workout notes")
  const rpeIdx = col("rpe")
  const secondsIdx = col("seconds")

  // Group by workout (date + workout name)
  const workoutMap = new Map<string, {
    name: string
    date: string
    duration: string
    notes: string
    exercises: Map<string, {
      name: string
      sets: { setNumber: number; weight: number | null; reps: number | null; rpe: number | null; durationSec: number | null }[]
    }>
  }>()

  const exerciseNames = new Set<string>()

  for (let i = 1; i < rows.length; i++) {
    const r = rows[i]
    if (r.length < 5) continue

    const workoutKey = `${r[dateIdx]}|${r[nameIdx]}`
    if (!workoutMap.has(workoutKey)) {
      workoutMap.set(workoutKey, {
        name: r[nameIdx] || "Workout",
        date: r[dateIdx] || "",
        duration: durationIdx >= 0 ? r[durationIdx] || "" : "",
        notes: workoutNotesIdx >= 0 ? r[workoutNotesIdx] || "" : "",
        exercises: new Map(),
      })
    }

    const workout = workoutMap.get(workoutKey)!
    const exName = r[exNameIdx] || "Unknown Exercise"
    exerciseNames.add(exName)

    if (!workout.exercises.has(exName)) {
      workout.exercises.set(exName, { name: exName, sets: [] })
    }

    workout.exercises.get(exName)!.sets.push({
      setNumber: parseInt(r[setOrderIdx]) || workout.exercises.get(exName)!.sets.length + 1,
      weight: r[weightIdx] ? parseFloat(r[weightIdx]) : null,
      reps: r[repsIdx] ? parseInt(r[repsIdx]) : null,
      rpe: rpeIdx >= 0 && r[rpeIdx] ? parseFloat(r[rpeIdx]) : null,
      durationSec: secondsIdx >= 0 && r[secondsIdx] ? parseInt(r[secondsIdx]) : null,
    })
  }

  // Build MigrationData
  const exercises: MigrationData["exercises"] = Array.from(exerciseNames).map((name) => ({
    id: crypto.randomUUID(),
    name,
    category: "other",
    primaryMuscles: "[]",
    secondaryMuscles: "[]",
    equipment: "other",
    instructions: "",
    isCustom: true,
    isBodyweight: false,
  }))

  const exerciseIdByName = new Map(exercises.map((e) => [e.name, e.id]))

  const workouts: MigrationData["workouts"] = Array.from(workoutMap.values()).map((w) => {
    let order = 0
    const durationSec = parseDuration(w.duration)

    return {
      id: crypto.randomUUID(),
      name: w.name,
      description: "",
      status: "completed",
      startedAt: w.date || null,
      completedAt: w.date || null,
      durationSec,
      notes: w.notes,
      bodyweight: null,
      exercises: Array.from(w.exercises.values()).map((ex) => ({
        id: crypto.randomUUID(),
        exerciseId: exerciseIdByName.get(ex.name) || crypto.randomUUID(),
        order: order++,
        supersetGroup: null,
        notes: "",
        isWarmup: false,
        restSeconds: null,
        weightUnit: "lbs",
        sets: ex.sets.map((s, idx) => ({
          id: crypto.randomUUID(),
          setNumber: idx + 1,
          setType: "working",
          weight: s.weight,
          reps: s.reps,
          rpe: s.rpe,
          rir: null,
          completed: true,
          isBodyweight: false,
        })),
      })),
    }
  })

  return {
    version: 1,
    exportedAt: new Date().toISOString(),
    user: {
      email: "",
      name: null,
      settings: {
        unitSystem: "imperial",
        defaultRestSec: 90,
        showRpe: true,
        showRir: false,
        bodyweight: null,
        defaultRepsMin: 8,
        defaultRepsMax: 12,
        defaultSets: 3,
        isCoach: false,
      },
    },
    exercises,
    workouts,
    templates: [],
    personalRecords: [],
    programs: [],
    coaching: { relationships: [], invites: [] },
  }
}

/** Parse Strong duration format "1h 23m 45s" or "45m 30s" to seconds */
function parseDuration(duration: string): number | null {
  if (!duration) return null
  let total = 0
  const hours = duration.match(/(\d+)\s*h/i)
  const mins = duration.match(/(\d+)\s*m/i)
  const secs = duration.match(/(\d+)\s*s/i)
  if (hours) total += parseInt(hours[1]) * 3600
  if (mins) total += parseInt(mins[1]) * 60
  if (secs) total += parseInt(secs[1])
  return total > 0 ? total : null
}
```

**Step 2: Commit**

```bash
git add packages/web/src/lib/data-io/import/strong.ts
git commit -m "feat: add Strong CSV import parser"
```

---

### Task 8: Skwotty CSV Importer

**Files:**
- Create: `packages/web/src/lib/data-io/import/skwotty-csv.ts`

**Step 1: Create Skwotty CSV parser**

Re-groups the flat CSV rows back into the nested MigrationData structure.

```typescript
// packages/web/src/lib/data-io/import/skwotty-csv.ts

import type { MigrationData } from "@/lib/migration/importer"
import { parseCSV } from "../csv"

export function parseSkwottyCSV(content: string, delimiter = ","): MigrationData {
  const rows = parseCSV(content, delimiter)
  if (rows.length < 2) throw new Error("CSV has no data rows")

  const headers = rows[0].map((h) => h.trim().toLowerCase())
  const col = (name: string) => headers.indexOf(name)

  const dateIdx = col("date")
  const workoutIdx = col("workout name")
  const exNameIdx = col("exercise name")
  const equipIdx = col("equipment")
  const setNumIdx = col("set number")
  const setTypeIdx = col("set type")
  const weightIdx = col("weight")
  const repsIdx = col("reps")
  const rpeIdx = col("rpe")
  const rirIdx = col("rir")
  const weightUnitIdx = col("weight unit")
  const exNotesIdx = col("exercise notes")
  const workoutNotesIdx = col("workout notes")
  const supersetIdx = col("superset group")

  // Group by workout (date + workout name)
  const workoutMap = new Map<string, {
    name: string
    date: string
    notes: string
    exercises: Map<string, {
      name: string
      equipment: string
      weightUnit: string
      notes: string
      supersetGroup: number | null
      sets: { setNumber: number; setType: string; weight: number | null; reps: number | null; rpe: number | null; rir: number | null }[]
    }>
  }>()

  const exerciseNames = new Set<string>()

  for (let i = 1; i < rows.length; i++) {
    const r = rows[i]
    if (r.length < 5) continue

    const workoutKey = `${r[dateIdx]}|${r[workoutIdx]}`
    if (!workoutMap.has(workoutKey)) {
      workoutMap.set(workoutKey, {
        name: r[workoutIdx] || "Workout",
        date: r[dateIdx] || "",
        notes: workoutNotesIdx >= 0 ? r[workoutNotesIdx] || "" : "",
        exercises: new Map(),
      })
    }

    const workout = workoutMap.get(workoutKey)!
    const exName = r[exNameIdx] || "Unknown Exercise"
    exerciseNames.add(exName)

    if (!workout.exercises.has(exName)) {
      workout.exercises.set(exName, {
        name: exName,
        equipment: equipIdx >= 0 ? r[equipIdx] || "other" : "other",
        weightUnit: weightUnitIdx >= 0 ? r[weightUnitIdx] || "lbs" : "lbs",
        notes: exNotesIdx >= 0 ? r[exNotesIdx] || "" : "",
        supersetGroup: supersetIdx >= 0 && r[supersetIdx] ? parseInt(r[supersetIdx]) : null,
        sets: [],
      })
    }

    workout.exercises.get(exName)!.sets.push({
      setNumber: parseInt(r[setNumIdx]) || workout.exercises.get(exName)!.sets.length + 1,
      setType: r[setTypeIdx] || "working",
      weight: r[weightIdx] ? parseFloat(r[weightIdx]) : null,
      reps: r[repsIdx] ? parseInt(r[repsIdx]) : null,
      rpe: rpeIdx >= 0 && r[rpeIdx] ? parseFloat(r[rpeIdx]) : null,
      rir: rirIdx >= 0 && r[rirIdx] ? parseInt(r[rirIdx]) : null,
    })
  }

  const exercises: MigrationData["exercises"] = Array.from(exerciseNames).map((name) => ({
    id: crypto.randomUUID(),
    name,
    category: "other",
    primaryMuscles: "[]",
    secondaryMuscles: "[]",
    equipment: "other",
    instructions: "",
    isCustom: true,
    isBodyweight: false,
  }))

  const exerciseIdByName = new Map(exercises.map((e) => [e.name, e.id]))

  const workouts: MigrationData["workouts"] = Array.from(workoutMap.values()).map((w) => {
    let order = 0
    return {
      id: crypto.randomUUID(),
      name: w.name,
      description: "",
      status: "completed",
      startedAt: w.date || null,
      completedAt: w.date || null,
      durationSec: null,
      notes: w.notes,
      bodyweight: null,
      exercises: Array.from(w.exercises.values()).map((ex) => ({
        id: crypto.randomUUID(),
        exerciseId: exerciseIdByName.get(ex.name) || crypto.randomUUID(),
        order: order++,
        supersetGroup: ex.supersetGroup,
        notes: ex.notes,
        isWarmup: false,
        restSeconds: null,
        weightUnit: ex.weightUnit,
        sets: ex.sets.map((s, idx) => ({
          id: crypto.randomUUID(),
          setNumber: idx + 1,
          setType: s.setType,
          weight: s.weight,
          reps: s.reps,
          rpe: s.rpe,
          rir: s.rir,
          completed: true,
          isBodyweight: false,
        })),
      })),
    }
  })

  return {
    version: 1,
    exportedAt: new Date().toISOString(),
    user: {
      email: "",
      name: null,
      settings: {
        unitSystem: "imperial",
        defaultRestSec: 90,
        showRpe: true,
        showRir: false,
        bodyweight: null,
        defaultRepsMin: 8,
        defaultRepsMax: 12,
        defaultSets: 3,
        isCoach: false,
      },
    },
    exercises,
    workouts,
    templates: [],
    personalRecords: [],
    programs: [],
    coaching: { relationships: [], invites: [] },
  }
}
```

**Step 2: Commit**

```bash
git add packages/web/src/lib/data-io/import/skwotty-csv.ts
git commit -m "feat: add Skwotty CSV re-import parser"
```

---

### Task 9: Import Orchestrator

**Files:**
- Create: `packages/web/src/lib/data-io/import/index.ts`

**Step 1: Create import orchestrator**

Single entry point: takes a File, detects format, parses to MigrationData, returns preview. A separate `executeImport` function handles the actual DB insertion.

```typescript
// packages/web/src/lib/data-io/import/index.ts

import type { MigrationData, ImportSummary } from "@/lib/migration/importer"
import { parseExportData, getImportSummary, importData } from "@/lib/migration/importer"
import { getSQLocal } from "@/lib/database"
import { getDeviceUserId } from "@/lib/device-user"
import { detectFormat } from "./detector"
import { parseHevyCSV } from "./hevy"
import { parseStrongCSV } from "./strong"
import { parseSkwottyCSV } from "./skwotty-csv"
import type { DetectedFormat, ImportPreview } from "../types"

export type { DetectedFormat, ImportPreview }

export async function previewImport(file: File): Promise<{ data: MigrationData; preview: ImportPreview }> {
  const content = await file.text()
  const format = detectFormat(file.name, content)

  if (format.type === "unknown") {
    throw new Error(format.reason)
  }

  let data: MigrationData

  switch (format.type) {
    case "skwotty-json":
      data = parseExportData(content)
      break
    case "skwotty-csv":
      data = parseSkwottyCSV(content, format.delimiter)
      break
    case "hevy-csv":
      data = parseHevyCSV(content, format.delimiter)
      break
    case "strong-csv":
      data = parseStrongCSV(content, format.delimiter)
      break
  }

  // Compute preview stats
  const dates = data.workouts
    .map((w) => w.startedAt || w.completedAt)
    .filter(Boolean) as string[]
  dates.sort()

  const exerciseNames = new Set<string>()
  for (const w of data.workouts) {
    for (const we of w.exercises) {
      // Find exercise name from exercises array
      const ex = data.exercises.find((e) => e.id === we.exerciseId)
      if (ex) exerciseNames.add(ex.name)
    }
  }

  return {
    data,
    preview: {
      format,
      workoutCount: data.workouts.length,
      exerciseCount: exerciseNames.size,
      dateRange: dates.length > 0
        ? { earliest: dates[0], latest: dates[dates.length - 1] }
        : null,
    },
  }
}

export async function executeImport(
  data: MigrationData,
  onProgress?: (step: string, current: number, total: number) => void,
): Promise<ImportSummary> {
  const sq = getSQLocal()
  if (!sq) throw new Error("Database not initialized")

  const userId = getDeviceUserId()
  return importData(sq, userId, data, onProgress)
}

export function formatLabel(format: DetectedFormat): string {
  switch (format.type) {
    case "skwotty-json": return "Skwotty JSON"
    case "skwotty-csv": return "Skwotty CSV"
    case "hevy-csv": return "Hevy CSV"
    case "strong-csv": return "Strong CSV"
    case "unknown": return "Unknown"
  }
}
```

**Step 2: Commit**

```bash
git add packages/web/src/lib/data-io/import/index.ts
git commit -m "feat: add import orchestrator with preview and format detection"
```

---

### Task 10: Data Section UI on Settings Page

**Files:**
- Modify: `packages/web/src/routes/_app/settings.tsx`

**Step 1: Add the Data section to the settings page**

Add imports and a new `DataSection` component below the existing `DisplaySection`. This section has two sub-panels: Export and Import.

Add these imports at the top of `settings.tsx`:

```typescript
import { Download, Upload, HardDrive, FileText, Check, AlertCircle, Loader2 } from "lucide-react"
```

Add the `<DataSection />` component call inside the `<div className="space-y-6">` block, after `<DisplaySection ... />`:

```tsx
<DataSection />
```

Then add the `DataSection` component definition before the `ToggleSwitch` component:

```typescript
// ── Data Import/Export Section ──

type ExportFormat = "json" | "csv" | "tsv"
type ImportStep = "idle" | "preview" | "importing" | "done" | "error"

function DataSection() {
  const { toast } = useToast()
  const queryClient = useQueryClient()

  // Export state
  const [exportFormat, setExportFormat] = useState<ExportFormat>("json")
  const [exporting, setExporting] = useState(false)

  // Import state
  const [importStep, setImportStep] = useState<ImportStep>("idle")
  const [importPreview, setImportPreview] = useState<ImportPreview | null>(null)
  const [importData, setImportData] = useState<MigrationData | null>(null)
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
      setImportPreview(result.preview)
      setImportData(result.data)
      setImportStep("preview")
    } catch (err) {
      setImportError(err instanceof Error ? err.message : "Failed to read file")
      setImportStep("error")
    }

    // Reset input so same file can be re-selected
    e.target.value = ""
  }

  const handleImport = async () => {
    if (!importData) return
    setImportStep("importing")

    try {
      const result = await executeImport(importData, (step, current, total) => {
        setImportProgress({ step, current, total })
      })
      setImportResult(result)
      setImportStep("done")
      // Invalidate all queries so the UI reflects imported data
      queryClient.invalidateQueries()
    } catch (err) {
      setImportError(err instanceof Error ? err.message : "Import failed")
      setImportStep("error")
    }
  }

  const resetImport = () => {
    setImportStep("idle")
    setImportPreview(null)
    setImportData(null)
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
              ? "Full backup — includes all workouts, templates, exercises, and settings. Can be re-imported into Skwotty."
              : `Flat spreadsheet format — one row per set. Great for analysis in Excel or Google Sheets.`}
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

          {importStep === "preview" && importPreview && (
            <div className="rounded-xl border border-border bg-secondary/30 p-4 space-y-3">
              <div className="flex items-center gap-2">
                <FileText className="h-4 w-4 text-primary" />
                <span className="text-sm font-medium">
                  Detected: {formatLabel(importPreview.format)}
                </span>
              </div>

              <div className="space-y-1.5">
                <div className="flex justify-between text-sm">
                  <span className="text-muted-foreground">Workouts</span>
                  <span className="font-mono">{importPreview.workoutCount}</span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-muted-foreground">Exercises</span>
                  <span className="font-mono">{importPreview.exerciseCount}</span>
                </div>
                {importPreview.dateRange && (
                  <div className="flex justify-between text-sm">
                    <span className="text-muted-foreground">Date range</span>
                    <span className="font-mono text-xs">
                      {new Date(importPreview.dateRange.earliest).toLocaleDateString()} —{" "}
                      {new Date(importPreview.dateRange.latest).toLocaleDateString()}
                    </span>
                  </div>
                )}
              </div>

              <div className="flex gap-3 pt-1">
                <button
                  onClick={resetImport}
                  className="flex-1 rounded-xl border border-border px-4 py-2.5 text-sm hover:bg-secondary transition-colors"
                >
                  Cancel
                </button>
                <button
                  onClick={handleImport}
                  className="flex-1 rounded-xl bg-primary px-4 py-2.5 text-sm font-medium text-primary-foreground hover:bg-primary/90 transition-colors"
                >
                  Import Data
                </button>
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
```

Also add these imports at the top of `settings.tsx`:

```typescript
import { useState } from "react"
import { useQueryClient } from "@tanstack/react-query"
import type { MigrationData, ImportSummary } from "@/lib/migration/importer"
import type { ImportPreview } from "@/lib/data-io/types"
import { exportData, downloadBlob } from "@/lib/data-io/export"
import { previewImport, executeImport, formatLabel } from "@/lib/data-io/import"
```

Note: `useState` is already imported. Just add the other imports.

**Step 2: Commit**

```bash
git add packages/web/src/routes/_app/settings.tsx
git commit -m "feat: add Data section to settings page with export/import UI"
```

---

### Task 11: Verify Build and Manual Testing

**Step 1: Run the dev server**

```bash
cd packages/web && npm run dev
```

**Step 2: Manual verification checklist**

1. Navigate to Settings page
2. Verify "Data" section appears below "Display Preferences"
3. Export JSON — verify file downloads and contains valid MigrationData JSON
4. Export CSV — verify file downloads with correct headers and data rows
5. Export TSV — verify tab-delimited output
6. Import a Skwotty JSON export — verify preview shows correct counts, import succeeds
7. Import a Skwotty CSV export — verify round-trip works
8. Verify no console errors

**Step 3: Run build to check for TypeScript errors**

```bash
npm run build
```

**Step 4: Fix any build errors, then commit**

```bash
git add -A
git commit -m "fix: resolve any build issues with data export/import"
```

---

### Task 12: Test with Hevy and Strong Sample Data

If real Hevy/Strong CSV files are available, test those. Otherwise, create minimal test files:

**Step 1: Create a sample Hevy CSV for manual testing**

```csv
title,start_time,end_time,description,exercise_title,superset_id,exercise_notes,set_index,set_type,weight_lbs,reps,distance_miles,duration_seconds,rpe
Push Day,2025-01-15T10:00:00Z,2025-01-15T11:30:00Z,,Bench Press,,3x8-10,1,normal,185,8,,,8
Push Day,2025-01-15T10:00:00Z,2025-01-15T11:30:00Z,,Bench Press,,3x8-10,2,normal,185,7,,,8.5
Push Day,2025-01-15T10:00:00Z,2025-01-15T11:30:00Z,,Bench Press,,3x8-10,3,normal,185,6,,,9
Push Day,2025-01-15T10:00:00Z,2025-01-15T11:30:00Z,,Overhead Press,,,1,normal,95,10,,,7
Push Day,2025-01-15T10:00:00Z,2025-01-15T11:30:00Z,,Overhead Press,,,2,normal,95,8,,,8
```

**Step 2: Create a sample Strong CSV for manual testing**

```csv
Date,Workout Name,Duration,Exercise Name,Set Order,Weight,Reps,Distance,Seconds,Notes,Workout Notes,RPE
2025-01-15 10:00:00,Pull Day,1h 15m,Deadlift,1,315,5,,,Heavy day,,8
2025-01-15 10:00:00,Pull Day,1h 15m,Deadlift,2,315,5,,,,,8.5
2025-01-15 10:00:00,Pull Day,1h 15m,Deadlift,3,315,3,,,,,9
2025-01-15 10:00:00,Pull Day,1h 15m,Barbell Row,1,185,8,,,,,7
2025-01-15 10:00:00,Pull Day,1h 15m,Barbell Row,2,185,8,,,,,7.5
```

**Step 3: Test importing both files through the UI**

Verify the preview shows correct workout/exercise counts, format detection label, and import completes successfully. Verify imported workouts appear on the dashboard.

**Step 4: Final commit if any fixes needed**

```bash
git add -A
git commit -m "fix: address issues found during import testing"
```
