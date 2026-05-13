export type DotColor = "gray" | "green" | "amber" | "red"

export function lastLoggedDotColor(input: Date | string | null, now: Date = new Date()): DotColor {
  if (input == null) return "gray"
  const then = typeof input === "string" ? new Date(input) : input
  const days = (now.getTime() - then.getTime()) / (24 * 60 * 60 * 1000)
  if (days <= 7) return "green"
  if (days <= 14) return "amber"
  return "red"
}
