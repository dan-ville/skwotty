import { type ClassValue, clsx } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatDuration(seconds: number): string {
  const clamped = Math.max(0, seconds);
  const h = Math.floor(clamped / 3600);
  const m = Math.floor((clamped % 3600) / 60);
  const s = clamped % 60;
  if (h > 0) return `${h}h ${m}m`;
  if (m > 0) return `${m}m ${s}s`;
  return `${s}s`;
}

export function formatWeight(weight: number, unit: string = "lbs"): string {
  return `${weight} ${unit}`;
}

export function calculateE1RM(weight: number, reps: number): number {
  if (reps === 1) return weight;
  return Math.round(weight * (1 + reps / 30));
}

export function calculateVolume(
  sets: { weight?: number | null; reps?: number | null; completed: boolean }[]
): number {
  return sets.reduce((total, set) => {
    if (!set.completed || !set.weight || !set.reps) return total;
    return total + set.weight * set.reps;
  }, 0);
}

export function getRpeColor(rpe: number): string {
  if (rpe <= 5) return "text-green-500";
  if (rpe <= 7) return "text-yellow-500";
  if (rpe <= 8.5) return "text-orange-500";
  return "text-red-500";
}

export function getMuscleGroups(): string[] {
  return [
    "Chest",
    "Back",
    "Shoulders",
    "Biceps",
    "Triceps",
    "Forearms",
    "Quadriceps",
    "Hamstrings",
    "Glutes",
    "Calves",
    "Core",
    "Traps",
    "Lats",
    "Full Body",
  ];
}

export function getEquipmentTypes(): string[] {
  return [
    "barbell",
    "dumbbell",
    "machine",
    "cable",
    "bodyweight",
    "band",
    "kettlebell",
    "other",
  ];
}
