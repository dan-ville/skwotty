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
  duplicateWorkoutCount: number
}

export type DuplicateAction = "skip" | "import"
