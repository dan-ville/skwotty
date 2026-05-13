import { formatRelativeTime } from "@/lib/coaching/relative-time"

export function RelativeTime({ value, className }: { value: Date | string | null; className?: string }) {
  return <span className={className}>{formatRelativeTime(value)}</span>
}
