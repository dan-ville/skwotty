import { SkwottyPlugin } from "@skwotty/plugin-sdk"

const BACKUP_KEY = "last_backup_time"
const AUTO_BACKUP_INTERVAL_MS = 24 * 60 * 60 * 1000 // 24 hours

export default class BackupPlugin extends SkwottyPlugin {
  private intervalId: ReturnType<typeof setInterval> | null = null

  async onLoad() {
    this.app.addCommand({
      id: "backup-now",
      name: "Create backup now",
      callback: () => this.createBackup(),
    })

    this.app.addCommand({
      id: "restore-backup",
      name: "Restore from backup",
      callback: () => this.restoreBackup(),
    })

    // Check if auto-backup is due
    this.checkAutoBackup()

    // Set up periodic check
    this.intervalId = setInterval(
      () => this.checkAutoBackup(),
      60 * 60 * 1000, // check hourly
    )
  }

  async onUnload() {
    if (this.intervalId) {
      clearInterval(this.intervalId)
      this.intervalId = null
    }
  }

  private async checkAutoBackup() {
    const lastBackup = this.app.storage.get(BACKUP_KEY)
    if (!lastBackup) {
      await this.createBackup()
      return
    }

    const elapsed = Date.now() - new Date(lastBackup).getTime()
    if (elapsed > AUTO_BACKUP_INTERVAL_MS) {
      await this.createBackup()
    }
  }

  private async createBackup() {
    try {
      const workouts = await this.app.data.workouts.list()
      const exercises = await this.app.data.exercises.list()

      const backup = {
        version: 1,
        createdAt: new Date().toISOString(),
        exercises,
        workouts,
      }

      const json = JSON.stringify(backup)

      // Store in OPFS for web
      if ("storage" in navigator && "getDirectory" in navigator.storage) {
        const root = await navigator.storage.getDirectory()
        const backupDir = await root.getDirectoryHandle("backups", { create: true })

        // Keep only last 5 backups
        const entries: string[] = []
        for await (const [name] of (backupDir as any).entries()) {
          entries.push(name)
        }
        entries.sort()
        while (entries.length >= 5) {
          const oldest = entries.shift()!
          await backupDir.removeEntry(oldest)
        }

        const timestamp = new Date().toISOString().replace(/[:.]/g, "-")
        const fileHandle = await backupDir.getFileHandle(`backup-${timestamp}.json`, {
          create: true,
        })
        const writable = await fileHandle.createWritable()
        await writable.write(json)
        await writable.close()
      }

      this.app.storage.set(BACKUP_KEY, new Date().toISOString())
      console.log(`Backup created: ${(json.length / 1024).toFixed(1)}KB`)
    } catch (err) {
      console.error("Backup failed:", err)
    }
  }

  private async restoreBackup() {
    const input = document.createElement("input")
    input.type = "file"
    input.accept = ".json"

    input.onchange = async () => {
      const file = input.files?.[0]
      if (!file) return

      try {
        const text = await file.text()
        const data = JSON.parse(text)

        if (!data.version || !data.exercises || !data.workouts) {
          throw new Error("Invalid backup format")
        }

        if (!confirm(`Restore backup from ${data.createdAt}? This will add the backed-up data.`)) {
          return
        }

        // Import exercises
        for (const ex of data.exercises) {
          if (ex.isCustom) {
            await this.app.data.exercises.create(ex)
          }
        }

        // Import workouts
        for (const w of data.workouts) {
          await this.app.data.workouts.create(w)
        }

        alert("Backup restored successfully!")
      } catch (err) {
        alert(`Restore failed: ${err instanceof Error ? err.message : String(err)}`)
      }
    }

    input.click()
  }
}
