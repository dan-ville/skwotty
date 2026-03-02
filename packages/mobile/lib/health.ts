import { Platform } from "react-native"

export interface HealthService {
  isAvailable(): Promise<boolean>
  requestPermissions(): Promise<boolean>
  writeWorkout(data: {
    startDate: Date
    endDate: Date
    durationMinutes: number
    caloriesEstimate?: number
    exerciseType: string
  }): Promise<void>
}

/**
 * Stub health service.
 * Actual HealthKit (iOS) / Health Connect (Android) integration
 * requires native modules (react-native-health / react-native-health-connect)
 * which need a development build via EAS Build.
 */
export function createHealthService(): HealthService {
  return {
    async isAvailable() {
      return false
    },
    async requestPermissions() {
      return false
    },
    async writeWorkout(_data) {
      console.log("Health integration not yet available — needs native build")
    },
  }
}

export const healthService = createHealthService()
