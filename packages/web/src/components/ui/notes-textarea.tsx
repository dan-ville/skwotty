import { useCallback, useEffect, useRef } from "react"
import { cn } from "@/lib/utils"

type NotesTextareaProps = React.TextareaHTMLAttributes<HTMLTextAreaElement> & {
  variant?: "inline" | "panel"
}

function autoResize(el: HTMLTextAreaElement | null) {
  if (!el) return
  el.style.height = "auto"
  el.style.height = `${el.scrollHeight}px`
}

export function NotesTextarea({
  variant = "inline",
  className,
  ...props
}: NotesTextareaProps) {
  const ref = useRef<HTMLTextAreaElement | null>(null)

  // Re-measure whenever the controlled value changes
  useEffect(() => {
    autoResize(ref.current)
  }, [props.value])

  const setRef = useCallback((el: HTMLTextAreaElement | null) => {
    ref.current = el
    autoResize(el)
  }, [])

  return (
    <textarea
      ref={setRef}
      placeholder="Add notes..."
      maxLength={500}
      rows={1}
      {...props}
      onKeyDown={(e) => {
        if (e.key === "Enter") e.stopPropagation()
        props.onKeyDown?.(e)
      }}
      onInput={(e) => {
        autoResize(e.currentTarget)
        props.onInput?.(e)
      }}
      className={cn(
        "w-full text-sm outline-none resize-none overflow-hidden leading-snug",
        // Ensure mobile browsers allow text selection and paste gestures
        "[touch-action:manipulation] select-text",
        variant === "inline"
          ? "bg-transparent text-muted-foreground placeholder:text-muted-foreground/40 p-2 border border-border rounded-sm focus:border-primary"
          : "rounded-lg border border-border bg-secondary px-3 py-2 focus:border-primary",
        className,
      )}
    />
  )
}
