
import { ChevronLeft } from "lucide-react";
import type { ReactNode } from "react";

export function WorkoutHeader({
  title,
  subtitle,
  onBack,
  rightAction,
}: {
  title: string;
  subtitle?: ReactNode;
  onBack: () => void;
  rightAction?: ReactNode;
}) {
  return (
    <div className="mb-6 flex items-center gap-3">
      <button
        type="button"
        onClick={onBack}
        className="flex h-10 w-10 items-center justify-center rounded-lg hover:bg-secondary"
      >
        <ChevronLeft className="h-5 w-5" />
      </button>
      <div className="min-w-0 flex-1">
        <h1 className="truncate text-xl font-bold">{title}</h1>
        {subtitle}
      </div>
      {rightAction}
    </div>
  );
}
