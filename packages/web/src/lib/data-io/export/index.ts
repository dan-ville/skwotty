import { exportJSON } from "./json"
import { exportCSV } from "./csv-export"

export type ExportFormat = "json" | "csv" | "tsv"

export async function exportData(
  format: ExportFormat,
): Promise<{ blob: Blob; filename: string }> {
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
  const mimeType =
    format === "tsv" ? "text/tab-separated-values" : "text/csv"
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
