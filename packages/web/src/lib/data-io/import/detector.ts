import type { DetectedFormat } from "../types"
import { parseCSV } from "../csv"

export function detectFormat(filename: string, content: string): DetectedFormat {
  const ext = filename.split(".").pop()?.toLowerCase()

  if (ext === "json") {
    try {
      const data = JSON.parse(content)
      if (data.version && data.user && data.exercises) {
        return { type: "skwotty-json" }
      }
      return {
        type: "unknown",
        reason: "JSON file does not match Skwotty export format",
      }
    } catch {
      return { type: "unknown", reason: "Invalid JSON file" }
    }
  }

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
    if (
      headers.includes("exercise name") &&
      headers.includes("set order")
    ) {
      return { type: "strong-csv", delimiter }
    }

    // Skwotty CSV: has "Exercise Name" and "Set Number" and "Weight Unit"
    if (
      headers.includes("exercise name") &&
      headers.includes("set number") &&
      headers.includes("weight unit")
    ) {
      return { type: "skwotty-csv", delimiter }
    }

    return {
      type: "unknown",
      reason: `Unrecognized CSV columns: ${rows[0].slice(0, 5).join(", ")}...`,
    }
  }

  return { type: "unknown", reason: `Unsupported file type: .${ext}` }
}
