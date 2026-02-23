import { cn } from "@/lib/utils";
import { typeColors, typeBgColors, typeLabels } from "./constants";

export function SetTypeBadge({
  setType,
  setNumber,
  onClick,
  variant = "label",
}: {
  setType: string;
  setNumber?: number;
  onClick?: () => void;
  variant?: "button" | "label";
}) {
  if (variant === "button") {
    return (
      <button
        type="button"
        onClick={onClick}
        className={cn(
          "flex h-8 w-full items-center justify-center rounded text-xs font-bold transition-colors",
          typeColors[setType] || "text-muted-foreground",
          typeBgColors[setType] || "bg-secondary",
        )}
        title={`Type: ${setType} (click to cycle)`}
      >
        {typeLabels[setType] || setType[0]?.toUpperCase()}
      </button>
    );
  }

  return (
    <span
      className={cn(
        "w-8 text-center text-xs font-bold",
        typeColors[setType] || "text-muted-foreground",
      )}
    >
      {setType === "warmup"
        ? "W"
        : setType === "drop"
          ? "D"
          : setType === "amrap"
            ? "A"
            : setType === "failure"
              ? "F"
              : setNumber ?? typeLabels[setType]}
    </span>
  );
}
