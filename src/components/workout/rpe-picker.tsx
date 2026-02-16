"use client";

import { useState } from "react";
import { cn, getRpeColor } from "@/lib/utils";
import { RPE_VALUES } from "./constants";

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

  return (
    <div className={cn("relative", className)}>
      <button
        type="button"
        onClick={() => setOpen(!open)}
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

      {open && (
        <div className="absolute right-0 top-full z-20 mt-1 w-max rounded-xl border border-border bg-card p-2 shadow-xl">
          <div className="grid grid-cols-3 gap-1">
            {RPE_VALUES.map((v) => (
              <button
                key={v}
                type="button"
                onClick={() => {
                  onChange(v);
                  setOpen(false);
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
                setOpen(false);
              }}
              className="mt-1 w-full rounded-lg px-3 py-1.5 text-xs text-muted-foreground hover:bg-secondary"
            >
              Clear
            </button>
          )}
        </div>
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

  return (
    <div className={cn("relative", className)}>
      <button
        type="button"
        onClick={() => setOpen(!open)}
        className={cn(
          "flex h-8 w-full items-center justify-center rounded border border-border text-xs font-medium transition-colors",
          value ? getRpeColor(value) : "text-muted-foreground",
          open && "border-primary",
        )}
      >
        {value ? `@${value}` : "RPE"}
      </button>

      {open && (
        <div className="absolute right-0 top-9 z-30 grid grid-cols-3 gap-1 rounded-lg border border-border bg-card p-2 shadow-lg w-[max-content]">
          {RPE_VALUES.map((rpe) => (
            <button
              key={rpe}
              type="button"
              onClick={() => {
                onChange(rpe);
                setOpen(false);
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
              setOpen(false);
            }}
            className="col-span-3 flex h-7 items-center justify-center rounded text-xs text-muted-foreground hover:bg-secondary"
          >
            Clear
          </button>
        </div>
      )}
    </div>
  );
}
