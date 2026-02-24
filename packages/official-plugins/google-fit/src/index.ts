import { SkwottyPlugin } from "@skwotty/plugin-sdk"

/**
 * Google Fit Integration Plugin (Android only)
 *
 * Syncs workout data with Google Fit via the Health Connect API.
 * Requires @anthropic-community/health-connect Capacitor plugin
 * (not included yet — needs Android native testing).
 *
 * Current state: scaffold with commands registered.
 * TODO: Implement Health Connect read/write when native testing is available.
 */
export default class GoogleFitPlugin extends SkwottyPlugin {
  async onLoad() {
    this.app.addCommand({
      id: "sync-google-fit",
      name: "Sync with Google Fit",
      callback: () => this.syncFit(),
    })

    this.app.addCommand({
      id: "export-to-fit",
      name: "Export workouts to Google Fit",
      callback: () => this.exportToFit(),
    })

    // Auto-sync on workout completion
    this.app.on("workout:completed", async (data) => {
      if (this.app.storage.get("auto_sync") === "true") {
        await this.exportWorkout(data.workoutId)
      }
    })
  }

  async onUnload() {
    // Cleanup
  }

  private async syncFit() {
    // TODO: Implement when Health Connect Capacitor plugin is available
    // 1. Request Health Connect permissions
    // 2. Read exercise sessions from Health Connect
    // 3. Merge with local data
    // 4. Write local workouts to Health Connect
    alert("Google Fit integration requires Android. Install the native app to use this feature.")
  }

  private async exportToFit() {
    alert("Google Fit integration requires Android. Install the native app to use this feature.")
  }

  private async exportWorkout(_workoutId: string) {
    // TODO: Write individual workout to Health Connect
    // Map Skwotty workout to ExerciseSessionRecord
  }
}
