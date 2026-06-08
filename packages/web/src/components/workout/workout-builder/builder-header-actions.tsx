// packages/web/src/components/workout/workout-builder/builder-header-actions.tsx

import type { ReactNode } from "react"
import { Save, Trash2 } from "lucide-react"

/**
 * Save / Discard action cluster for the builder header (top-right).
 *
 * The primary button lives outside the `<form>` element, so it associates with
 * it via the `form` attribute (the form must carry a matching `id`). Discard,
 * when provided, is a quiet ghost — de-emphasized next to the primary action.
 */
export function BuilderHeaderActions({
  formId,
  primaryLabel,
  primaryShortLabel,
  primaryPendingLabel,
  isPending = false,
  primaryIcon,
  onDiscard,
  discardLabel = "Discard",
}: {
  /** id of the `<form>` this Save button submits. */
  formId: string
  primaryLabel: string
  /** Shorter label shown on small screens so a long header title doesn't wrap. */
  primaryShortLabel?: string
  primaryPendingLabel?: string
  isPending?: boolean
  primaryIcon?: ReactNode
  onDiscard?: () => void
  discardLabel?: string
}) {
  const fullLabel = isPending ? (primaryPendingLabel ?? primaryLabel) : primaryLabel
  const shortLabel = isPending ? (primaryPendingLabel ?? primaryShortLabel ?? primaryLabel) : (primaryShortLabel ?? primaryLabel)

  return (
    <div className="flex shrink-0 items-center gap-2">
      {onDiscard && (
        <button
          type="button"
          onClick={onDiscard}
          aria-label={discardLabel}
          className="flex h-10 items-center gap-1.5 rounded-lg px-2.5 text-sm font-medium text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive sm:px-3"
        >
          <Trash2 className="h-4 w-4" />
          <span className="hidden sm:inline">{discardLabel}</span>
        </button>
      )}
      <button
        type="submit"
        form={formId}
        disabled={isPending}
        className="flex h-10 items-center gap-2 rounded-lg bg-primary px-3 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90 disabled:opacity-50 sm:px-4"
      >
        {primaryIcon ?? <Save className="h-4 w-4" />}
        <span className="hidden sm:inline">{fullLabel}</span>
        <span className="sm:hidden">{shortLabel}</span>
      </button>
    </div>
  )
}
