export interface SkwottyEvents {
  "workout:created": { workoutId: string }
  "workout:started": { workoutId: string }
  "workout:completed": { workoutId: string; durationSec: number }
  "workout:deleted": { workoutId: string }
  "set:completed": { workoutId: string; exerciseId: string; setId: string; weight: number; reps: number }
  "exercise:added": { workoutId: string; exerciseId: string }
  "exercise:removed": { workoutId: string; exerciseId: string }
  "pr:detected": { exerciseId: string; recordType: string; value: number }
  "app:loaded": {}
  "app:unloaded": {}
}

export type SkwottyEvent = keyof SkwottyEvents
