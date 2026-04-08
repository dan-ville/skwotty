import { cn } from "@/lib/utils"

type NotesTextareaProps = React.TextareaHTMLAttributes<HTMLTextAreaElement> & {
  variant?: "inline" | "panel"
}

export function NotesTextarea({
  variant = "inline",
  className,
  ...props
}: NotesTextareaProps) {
  return (
    <textarea
      placeholder="Add notes..."
      maxLength={500}
      rows={2}
      {...props}
      onKeyDown={(e) => {
        if (e.key === "Enter") e.stopPropagation()
        props.onKeyDown?.(e)
      }}
      className={cn(
        "w-full text-sm outline-none resize-none overflow-hidden leading-snug",
        variant === "inline"
          ? "bg-transparent text-muted-foreground placeholder:text-muted-foreground/40 p-2 border border-border rounded-sm focus:border-primary"
          : "rounded-lg border border-border bg-secondary px-3 py-2 focus:border-primary",
        className,
      )}
    />
  )
}
