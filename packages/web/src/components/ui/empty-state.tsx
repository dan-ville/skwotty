import * as React from "react";
import { cn } from "@/lib/utils";
import { type LucideIcon } from "lucide-react";
import { Button } from "./button";
import { type VariantProps } from "class-variance-authority";
import { buttonVariants } from "./button";

export interface EmptyStateProps extends React.HTMLAttributes<HTMLDivElement> {
  icon?: LucideIcon;
  title: string;
  description?: string;
  action?: {
    label: string;
    onClick: () => void;
    variant?: VariantProps<typeof buttonVariants>["variant"];
  };
}

const EmptyState = React.forwardRef<HTMLDivElement, EmptyStateProps>(
  ({ className, icon: Icon, title, description, action, ...props }, ref) => {
    return (
      <div
        ref={ref}
        className={cn(
          "flex flex-col items-center justify-center gap-4 rounded-2xl border-2 border-dashed border-zinc-700 bg-zinc-900/40 px-6 py-12 text-center",
          className
        )}
        {...props}
      >
        {Icon && (
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-zinc-800 text-zinc-400">
            <Icon className="h-7 w-7" />
          </div>
        )}
        <div className="flex flex-col gap-1.5">
          <h3 className="text-base font-bold text-zinc-200">{title}</h3>
          {description && (
            <p className="max-w-sm text-sm text-zinc-500">{description}</p>
          )}
        </div>
        {action && (
          <Button
            variant={action.variant ?? "default"}
            size="sm"
            onClick={action.onClick}
            className="mt-1"
          >
            {action.label}
          </Button>
        )}
      </div>
    );
  }
);
EmptyState.displayName = "EmptyState";

export { EmptyState };
