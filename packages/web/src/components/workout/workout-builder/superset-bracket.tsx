import { useEffect, useRef, useState } from "react"

/**
 * Renders a subtle bordered frame behind one contiguous superset group, so the
 * member cards read as nested inside a shared container. Positions itself
 * absolutely inside a containing `relative isolate` parent that wraps the whole
 * exercise list; reads layout off the member cards by their data-card-uid attr.
 *
 * The negative z-index keeps the frame behind the (transform-positioned) cards.
 * Per-group color lives on each card's colored left border, not here — this
 * frame is intentionally neutral (just a light bg + border).
 */
export function SupersetGroupFrame({
  memberUids,
  containerRef,
}: {
  memberUids: string[]
  containerRef: React.RefObject<HTMLDivElement | null>
}) {
  const [box, setBox] = useState<{ top: number; height: number } | null>(null)
  const observer = useRef<ResizeObserver | null>(null)

  useEffect(() => {
    const container = containerRef.current
    if (!container || memberUids.length === 0) return

    function measure() {
      const container = containerRef.current
      if (!container) return
      const firstEl = container.querySelector<HTMLElement>(
        `[data-card-uid="${memberUids[0]}"]`,
      )
      const lastEl = container.querySelector<HTMLElement>(
        `[data-card-uid="${memberUids[memberUids.length - 1]}"]`,
      )
      if (!firstEl || !lastEl) {
        setBox(null)
        return
      }
      const cRect = container.getBoundingClientRect()
      const fRect = firstEl.getBoundingClientRect()
      const lRect = lastEl.getBoundingClientRect()
      setBox({
        top: fRect.top - cRect.top,
        height: lRect.bottom - fRect.top,
      })
    }

    measure()
    observer.current = new ResizeObserver(measure)
    observer.current.observe(container)
    for (const uid of memberUids) {
      const el = container.querySelector(`[data-card-uid="${uid}"]`)
      if (el) observer.current.observe(el)
    }
    return () => {
      observer.current?.disconnect()
      observer.current = null
    }
  }, [containerRef, memberUids])

  if (!box) return null

  // Pad the frame on both axes so the cards sit inside it with a gutter all
  // round. The horizontal overhang stays within the page's own padding, so it
  // won't introduce overflow.
  const PAD_Y = 6
  const PAD_X = 8
  return (
    <div
      aria-hidden
      className="pointer-events-none absolute -z-10 rounded-xl border border-border bg-secondary/30"
      style={{
        top: box.top - PAD_Y,
        height: box.height + PAD_Y * 2,
        left: -PAD_X,
        right: -PAD_X,
      }}
    />
  )
}
