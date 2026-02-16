export const SET_TYPES = ["warmup", "working", "drop", "amrap", "failure"] as const;

export const typeColors: Record<string, string> = {
  warmup: "text-yellow-500",
  working: "text-blue-500",
  drop: "text-purple-500",
  amrap: "text-orange-500",
  failure: "text-red-500",
};

export const typeBgColors: Record<string, string> = {
  warmup: "bg-yellow-500/10",
  working: "bg-blue-500/10",
  drop: "bg-purple-500/10",
  amrap: "bg-orange-500/10",
  failure: "bg-red-500/10",
};

export const typeLabels: Record<string, string> = {
  warmup: "W",
  working: "1",
  drop: "D",
  amrap: "A",
  failure: "F",
};

export const RPE_VALUES = [6, 6.5, 7, 7.5, 8, 8.5, 9, 9.5, 10];

export const supersetColors = [
  "border-l-blue-500",
  "border-l-green-500",
  "border-l-purple-500",
  "border-l-orange-500",
  "border-l-pink-500",
];
