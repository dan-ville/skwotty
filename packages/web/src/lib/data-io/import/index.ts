import type { MigrationData, ImportSummary } from "@/lib/migration/importer"
import {
  parseExportData,
  importData,
} from "@/lib/migration/importer"
import { getSQLocal } from "@/lib/database"
import { createSQLocalAdapter } from "@/lib/sqlocal-adapter"
import { getDeviceUserId } from "@/lib/device-user"
import { detectFormat } from "./detector"
import { parseHevyCSV } from "./hevy"
import { parseStrongCSV } from "./strong"
import { parseSkwottyCSV } from "./skwotty-csv"
import type { DetectedFormat, ImportPreview, DuplicateAction } from "../types"

export type { DetectedFormat, ImportPreview, DuplicateAction }

export async function previewImport(
  file: File,
): Promise<{ data: MigrationData; preview: ImportPreview }> {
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
      const ex = data.exercises.find((e) => e.id === we.exerciseId)
      if (ex) exerciseNames.add(ex.name)
    }
  }

  // Detect duplicate workouts by (name, startedAt)
  let duplicateWorkoutCount = 0
  const sq = getSQLocal()
  if (sq && data.workouts.length > 0) {
    const userId = getDeviceUserId()
    const existingWorkouts = await sq.sql<{ name: string; started_at: string | null }>`
      SELECT name, started_at FROM workouts WHERE user_id = ${userId} AND status != 'template'
    `

    const existingKeys = new Set(
      existingWorkouts.map((w) => `${w.name?.toLowerCase()}|${w.started_at ?? ""}`),
    )

    for (const w of data.workouts) {
      const key = `${w.name.toLowerCase()}|${w.startedAt ?? ""}`
      if (existingKeys.has(key)) {
        duplicateWorkoutCount++
      }
    }
  }

  return {
    data,
    preview: {
      format,
      workoutCount: data.workouts.length,
      exerciseCount: exerciseNames.size,
      dateRange:
        dates.length > 0
          ? { earliest: dates[0], latest: dates[dates.length - 1] }
          : null,
      duplicateWorkoutCount,
    },
  }
}

export async function executeImport(
  data: MigrationData,
  onProgress?: (step: string, current: number, total: number) => void,
  options?: { skipSettings?: boolean; duplicateAction?: DuplicateAction },
): Promise<ImportSummary> {
  const sq = getSQLocal()
  if (!sq) throw new Error("Database not initialized")

  const userId = getDeviceUserId()

  // Compute skip set if duplicateAction is "skip"
  let skipWorkoutIds: Set<string> | undefined
  if (options?.duplicateAction === "skip") {
    const existingWorkouts = await sq.sql<{ name: string; started_at: string | null }>`
      SELECT name, started_at FROM workouts WHERE user_id = ${userId} AND status != 'template'
    `

    const existingKeys = new Set(
      existingWorkouts.map((w) => `${w.name?.toLowerCase()}|${w.started_at ?? ""}`),
    )

    skipWorkoutIds = new Set<string>()
    for (const w of data.workouts) {
      const key = `${w.name.toLowerCase()}|${w.startedAt ?? ""}`
      if (existingKeys.has(key)) {
        skipWorkoutIds.add(w.id)
      }
    }
  }

  return importData(sq, userId, data, onProgress, {
    skipSettings: options?.skipSettings,
    skipWorkoutIds,
    syncDb: createSQLocalAdapter(sq),
  })
}

export function formatLabel(format: DetectedFormat): string {
  switch (format.type) {
    case "skwotty-json":
      return "Skwotty JSON"
    case "skwotty-csv":
      return "Skwotty CSV"
    case "hevy-csv":
      return "Hevy CSV"
    case "strong-csv":
      return "Strong CSV"
    case "unknown":
      return "Unknown"
  }
}
