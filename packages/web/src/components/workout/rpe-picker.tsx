
import { useState, useRef, useEffect, useCallback } from "react";
import { createPortal } from "react-dom";
import { cn, getRpeColor } from "@/lib/utils";
import { RPE_VALUES } from "./constants";

function usePopoverPosition(
  triggerRef: React.RefObject<HTMLButtonElement | null>,
  open: boolean,
) {
  const [pos, setPos] = useState({ top: 0, left: 0 });

  useEffect(() => {
    if (!open || !triggerRef.current) return;
    const rect = triggerRef.current.getBoundingClientRect();
    const popoverWidth = 160;
    let left = rect.right - popoverWidth;
    if (left < 8) left = 8;
    if (left + popoverWidth > window.innerWidth - 8)
      left = window.innerWidth - popoverWidth - 8;
    setPos({ top: rect.bottom + 4, left });
  }, [open, triggerRef]);

  return pos;
}

export function RpePicker({
  value,
  onChange,
  className,
}: {
  value: number | null;
  onChange: (rpe: number | null) => void;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const pos = usePopoverPosition(triggerRef, open);

  const close = useCallback(() => setOpen(false), []);

  return (
    <div className={cn("relative", className)}>
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen(!open)}
        onPointerDown={(e) => e.stopPropagation()}
        className={cn(
          "h-11 w-14 rounded-lg border text-center text-sm font-medium transition-colors hover:bg-secondary",
          value
            ? `${getRpeColor(value)} border-current/20`
            : "border-border text-muted-foreground",
          open && "border-primary",
        )}
      >
        {value ? `@${value}` : "RPE"}
      </button>

      {open &&
        createPortal(
          <>
            <div
              className="fixed inset-0 z-50"
              onClick={close}
            />
            <div
              className="fixed z-50 w-max rounded-xl border border-border bg-card p-2 shadow-xl"
              style={{ top: pos.top, left: pos.left }}
            >
              <div className="grid grid-cols-3 gap-1">
                {RPE_VALUES.map((v) => (
                  <button
                    key={v}
                    type="button"
                    onClick={() => {
                      onChange(v);
                      close();
                    }}
                    className={cn(
                      "rounded-lg px-3 py-2 text-sm font-medium",
                      value === v
                        ? "bg-primary text-white"
                        : `hover:bg-secondary ${getRpeColor(v)}`,
                    )}
                  >
                    {v}
                  </button>
                ))}
              </div>
              {value && (
                <button
                  type="button"
                  onClick={() => {
                    onChange(null);
                    close();
                  }}
                  className="mt-1 w-full rounded-lg px-3 py-1.5 text-xs text-muted-foreground hover:bg-secondary"
                >
                  Clear
                </button>
              )}
            </div>
          </>,
          document.body,
        )}
    </div>
  );
}

export function RpePickerCompact({
  value,
  onChange,
  className,
}: {
  value: number | null;
  onChange: (rpe: number | null) => void;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const pos = usePopoverPosition(triggerRef, open);

  const close = useCallback(() => setOpen(false), []);

  return (
    <div className={cn("relative", className)}>
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen(!open)}
        onPointerDown={(e) => e.stopPropagation()}
        className={cn(
          "flex h-8 w-full items-center justify-center rounded-md border border-border text-xs font-medium transition-colors",
          value ? getRpeColor(value) : "text-muted-foreground",
          open && "border-primary",
        )}
      >
        {value ? `@${value}` : "RPE"}
      </button>

      {open &&
        createPortal(
          <>
            <div
              className="fixed inset-0 z-50"
              onClick={close}
            />
            <div
              className="fixed z-50 grid grid-cols-3 gap-1 rounded-lg border border-border bg-card p-2 shadow-lg"
              style={{ top: pos.top, left: pos.left }}
            >
              {RPE_VALUES.map((rpe) => (
                <button
                  key={rpe}
                  type="button"
                  onClick={() => {
                    onChange(rpe);
                    close();
                  }}
                  className={cn(
                    "flex h-8 w-10 items-center justify-center rounded text-xs font-medium hover:bg-secondary",
                    getRpeColor(rpe),
                    value === rpe && "bg-secondary ring-1 ring-primary",
                  )}
                >
                  {rpe}
                </button>
              ))}
              <button
                type="button"
                onClick={() => {
                  onChange(null);
                  close();
                }}
                className="col-span-3 flex h-7 items-center justify-center rounded text-xs text-muted-foreground hover:bg-secondary"
              >
                Clear
              </button>
            </div>
          </>,
          document.body,
        )}
    </div>
  );
}
