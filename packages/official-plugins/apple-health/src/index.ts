import { SkwottyPlugin } from "@skwotty/plugin-sdk"

/**
 * Apple Health Integration Plugin (iOS only)
 *
 * Syncs workout data bidirectionally with Apple HealthKit.
 * Requires @capacitor-community/health-kit (not included yet —
 * needs native iOS testing to implement fully).
 *
 * Current state: scaffold with commands registered.
 * TODO: Implement HealthKit read/write when Capacitor native testing is available.
 */
export default class AppleHealthPlugin extends SkwottyPlugin {
  async onLoad() {
    this.app.addCommand({
      id: "sync-apple-health",
      name: "Sync with Apple Health",
      callback: () => this.syncHealth(),
    })

    this.app.addCommand({
      id: "export-to-health",
      name: "Export workouts to Apple Health",
      callback: () => this.exportToHealth(),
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

  private async syncHealth() {
    // TODO: Implement when HealthKit Capacitor plugin is available
    // 1. Request HealthKit permissions
    // 2. Read workout data from HealthKit
    // 3. Merge with local data (deduplicate by date/duration)
    // 4. Write local workouts to HealthKit
    alert("Apple Health integration requires iOS. Install the native app to use this feature.")
  }

  private async exportToHealth() {
    alert("Apple Health integration requires iOS. Install the native app to use this feature.")
  }

  private async exportWorkout(_workoutId: string) {
    // TODO: Write individual workout to HealthKit
    // Map Skwotty workout data to HKWorkout + HKWorkoutActivity
  }
}
