import { SkwottyPlugin } from "@skwotty/plugin-sdk"

export default class ImportExportPlugin extends SkwottyPlugin {
  async onLoad() {
    this.app.addCommand({
      id: "export-csv",
      name: "Export all data as CSV",
      callback: () => this.exportCsv(),
    })

    this.app.addCommand({
      id: "export-json",
      name: "Export all data as JSON",
      callback: () => this.exportJson(),
    })

    this.app.addCommand({
      id: "import-json",
      name: "Import data from JSON",
      callback: () => this.importJson(),
    })
  }

  async onUnload() {}

  private async exportCsv() {
    const workouts = await this.app.data.workouts.list()

    // Build CSV header and rows
    const rows: string[] = [
      "Date,Workout,Exercise,Set,Weight,Reps,RPE,Completed",
    ]

    for (const w of workouts) {
      if (!w.exercises) continue
      for (const ex of w.exercises) {
        if (!ex.sets) continue
        for (const set of ex.sets) {
          rows.push(
            [
              w.startedAt || w.completedAt || "",
              csvEscape(w.name),
              csvEscape(ex.exercise?.name || ""),
              set.setNumber,
              set.weight ?? "",
              set.reps ?? "",
              set.rpe ?? "",
              set.completed ? "Yes" : "No",
            ].join(","),
          )
        }
      }
    }

    downloadFile("skwotty-export.csv", rows.join("\n"), "text/csv")
  }

  private async exportJson() {
    const workouts = await this.app.data.workouts.list()
    const exercises = await this.app.data.exercises.list()

    const data = {
      exportedAt: new Date().toISOString(),
      exercises,
      workouts,
    }

    downloadFile(
      "skwotty-export.json",
      JSON.stringify(data, null, 2),
      "application/json",
    )
  }

  private async importJson() {
    const input = document.createElement("input")
    input.type = "file"
    input.accept = ".json"

    input.onchange = async () => {
      const file = input.files?.[0]
      if (!file) return

      try {
        const text = await file.text()
        const data = JSON.parse(text)

        if (data.exercises && Array.isArray(data.exercises)) {
          for (const ex of data.exercises) {
            if (ex.isCustom) {
              await this.app.data.exercises.create(ex)
            }
          }
        }

        if (data.workouts && Array.isArray(data.workouts)) {
          for (const w of data.workouts) {
            await this.app.data.workouts.create(w)
          }
        }

        alert(`Import complete!`)
      } catch (err) {
        alert(`Import failed: ${err instanceof Error ? err.message : String(err)}`)
      }
    }

    input.click()
  }
}

function csvEscape(s: string): string {
  if (s.includes(",") || s.includes('"') || s.includes("\n")) {
    return `"${s.replace(/"/g, '""')}"`
  }
  return s
}

function downloadFile(filename: string, content: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType })
  const url = URL.createObjectURL(blob)
  const a = document.createElement("a")
  a.href = url
  a.download = filename
  a.click()
  URL.revokeObjectURL(url)
}
