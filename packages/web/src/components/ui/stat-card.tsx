import type { ReactNode } from "react";

export function StatCard({
  icon,
  value,
  label,
}: {
  icon: ReactNode;
  value: string;
  label: string;
}) {
  return (
    <div className="rounded-xl bg-card border border-border p-3 text-center">
      <div className="mx-auto mb-1 flex h-5 w-5 items-center justify-center">
        {icon}
      </div>
      <p className="text-lg font-bold">{value}</p>
      <p className="text-xs text-muted-foreground">{label}</p>
    </div>
  );
}

export function DashboardStatCard({
  icon,
  iconLabel,
  value,
  label,
}: {
  icon: ReactNode;
  iconLabel: string;
  value: string;
  label: string;
}) {
  return (
    <div className="rounded-xl bg-card p-4 border border-border">
      <div className="flex items-center gap-2 text-muted-foreground">
        {icon}
        <span className="text-xs font-medium">{iconLabel}</span>
      </div>
      <p className="mt-1 text-2xl font-bold">{value}</p>
      <p className="text-xs text-muted-foreground">{label}</p>
    </div>
  );
}
