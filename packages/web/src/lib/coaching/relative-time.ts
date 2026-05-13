export function formatRelativeTime(input: Date | string | null, now: Date = new Date()): string {
  if (input == null) return "never"
  const then = typeof input === "string" ? new Date(input) : input
  const diffMs = now.getTime() - then.getTime()
  const sec = Math.floor(diffMs / 1000)
  if (sec < 60) return "just now"
  const min = Math.floor(sec / 60)
  if (min < 60) return `${min}m ago`
  const hr = Math.floor(min / 60)
  if (hr < 24) return `${hr}h ago`
  const day = Math.floor(hr / 24)
  if (day < 7) return `${day}d ago`
  const week = Math.floor(day / 7)
  if (day < 30) return `${week}w ago`
  const month = Math.floor(day / 30)
  return `${month}mo ago`
}
