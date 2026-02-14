"use client";

import * as React from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useToast } from "@/components/ui/toast";
import {
  User,
  Ruler,
  Activity,
  Lock,
  Save,
  Loader2,
} from "lucide-react";
import { cn } from "@/lib/utils";

interface UserSettings {
  id: string;
  name: string | null;
  email: string;
  createdAt: string;
  unitSystem: string;
  defaultRestSec: number;
  showRpe: boolean;
  showRir: boolean;
  bodyweight: number | null;
  defaultRepsMin: number;
  defaultRepsMax: number;
  defaultSets: number;
}

function SettingsCard({
  title,
  description,
  icon: Icon,
  children,
}: {
  title: string;
  description: string;
  icon: React.ElementType;
  children: React.ReactNode;
}) {
  return (
    <div className="rounded-xl border border-border bg-card p-6">
      <div className="mb-6 flex items-center gap-3">
        <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10">
          <Icon className="h-5 w-5 text-primary" />
        </div>
        <div>
          <h2 className="text-lg font-semibold">{title}</h2>
          <p className="text-sm text-muted-foreground">{description}</p>
        </div>
      </div>
      {children}
    </div>
  );
}

function SaveButton({
  onClick,
  loading,
  disabled,
}: {
  onClick: () => void;
  loading: boolean;
  disabled?: boolean;
}) {
  return (
    <button
      onClick={onClick}
      disabled={loading || disabled}
      className={cn(
        "inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors",
        "hover:bg-primary/90 disabled:opacity-50 disabled:cursor-not-allowed"
      )}
    >
      {loading ? (
        <Loader2 className="h-4 w-4 animate-spin" />
      ) : (
        <Save className="h-4 w-4" />
      )}
      Save
    </button>
  );
}

function ProfileSection({ settings }: { settings: UserSettings }) {
  const [name, setName] = React.useState(settings.name || "");
  const queryClient = useQueryClient();
  const { toast } = useToast();

  React.useEffect(() => {
    setName(settings.name || "");
  }, [settings.name]);

  const mutation = useMutation({
    mutationFn: async (data: { name: string }) => {
      const res = await fetch("/api/user/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
      if (!res.ok) throw new Error("Failed to update profile");
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["user-settings"] });
      toast("Profile updated", "success");
    },
    onError: () => toast("Failed to update profile", "error"),
  });

  return (
    <SettingsCard
      title="Profile"
      description="Your personal information"
      icon={User}
    >
      <div className="space-y-4">
        <div>
          <label className="mb-1.5 block text-sm font-medium">Name</label>
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="h-11 w-full rounded-lg border border-border bg-secondary px-3 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
          />
        </div>
        <div>
          <label className="mb-1.5 block text-sm font-medium">Email</label>
          <input
            type="email"
            value={settings.email}
            disabled
            className="h-11 w-full rounded-lg border border-border bg-secondary/50 px-3 text-sm text-muted-foreground"
          />
        </div>
        <div>
          <label className="mb-1.5 block text-sm font-medium text-muted-foreground">
            Member since
          </label>
          <p className="text-sm">
            {new Date(settings.createdAt).toLocaleDateString("en-US", {
              year: "numeric",
              month: "long",
              day: "numeric",
            })}
          </p>
        </div>
        <div className="flex justify-end pt-2">
          <SaveButton
            onClick={() => mutation.mutate({ name })}
            loading={mutation.isPending}
            disabled={name === (settings.name || "")}
          />
        </div>
      </div>
    </SettingsCard>
  );
}

function UnitsDefaultsSection({ settings }: { settings: UserSettings }) {
  const [unitSystem, setUnitSystem] = React.useState(settings.unitSystem);
  const [defaultRestSec, setDefaultRestSec] = React.useState(settings.defaultRestSec);
  const [defaultSets, setDefaultSets] = React.useState(settings.defaultSets);
  const [defaultRepsMin, setDefaultRepsMin] = React.useState(settings.defaultRepsMin);
  const [defaultRepsMax, setDefaultRepsMax] = React.useState(settings.defaultRepsMax);
  const queryClient = useQueryClient();
  const { toast } = useToast();

  React.useEffect(() => {
    setUnitSystem(settings.unitSystem);
    setDefaultRestSec(settings.defaultRestSec);
    setDefaultSets(settings.defaultSets);
    setDefaultRepsMin(settings.defaultRepsMin);
    setDefaultRepsMax(settings.defaultRepsMax);
  }, [settings]);

  const mutation = useMutation({
    mutationFn: async (data: Record<string, unknown>) => {
      const res = await fetch("/api/user/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
      if (!res.ok) throw new Error("Failed to update settings");
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["user-settings"] });
      toast("Settings updated", "success");
    },
    onError: () => toast("Failed to update settings", "error"),
  });

  const hasChanges =
    unitSystem !== settings.unitSystem ||
    defaultRestSec !== settings.defaultRestSec ||
    defaultSets !== settings.defaultSets ||
    defaultRepsMin !== settings.defaultRepsMin ||
    defaultRepsMax !== settings.defaultRepsMax;

  return (
    <SettingsCard
      title="Units & Defaults"
      description="Customize your workout defaults"
      icon={Ruler}
    >
      <div className="space-y-4">
        <div>
          <label className="mb-1.5 block text-sm font-medium">
            Unit System
          </label>
          <div className="flex gap-2">
            {(["imperial", "metric"] as const).map((unit) => (
              <button
                key={unit}
                onClick={() => setUnitSystem(unit)}
                className={cn(
                  "min-h-[44px] flex-1 rounded-lg border px-4 py-2 text-sm font-medium transition-colors",
                  unitSystem === unit
                    ? "border-primary bg-primary/10 text-primary"
                    : "border-border bg-secondary text-muted-foreground hover:text-foreground"
                )}
              >
                {unit === "imperial" ? "Imperial (lbs)" : "Metric (kg)"}
              </button>
            ))}
          </div>
        </div>
        <div>
          <label className="mb-1.5 block text-sm font-medium">
            Default Rest Timer (seconds)
          </label>
          <input
            type="number"
            value={defaultRestSec}
            onChange={(e) => setDefaultRestSec(Number(e.target.value))}
            min={0}
            max={600}
            className="h-11 w-full rounded-lg border border-border bg-secondary px-3 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
          />
        </div>
        <div>
          <label className="mb-1.5 block text-sm font-medium">
            Default Sets
          </label>
          <input
            type="number"
            value={defaultSets}
            onChange={(e) => setDefaultSets(Number(e.target.value))}
            min={1}
            max={20}
            className="h-11 w-full rounded-lg border border-border bg-secondary px-3 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
          />
        </div>
        <div>
          <label className="mb-1.5 block text-sm font-medium">
            Default Rep Range
          </label>
          <div className="flex items-center gap-2">
            <input
              type="number"
              value={defaultRepsMin}
              onChange={(e) => setDefaultRepsMin(Number(e.target.value))}
              min={1}
              max={100}
              className="h-11 w-24 rounded-lg border border-border bg-secondary px-3 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
            />
            <span className="text-muted-foreground">to</span>
            <input
              type="number"
              value={defaultRepsMax}
              onChange={(e) => setDefaultRepsMax(Number(e.target.value))}
              min={1}
              max={100}
              className="h-11 w-24 rounded-lg border border-border bg-secondary px-3 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
            />
            <span className="text-sm text-muted-foreground">reps</span>
          </div>
        </div>
        <div className="flex justify-end pt-2">
          <SaveButton
            onClick={() =>
              mutation.mutate({
                unitSystem,
                defaultRestSec,
                defaultSets,
                defaultRepsMin,
                defaultRepsMax,
              })
            }
            loading={mutation.isPending}
            disabled={!hasChanges}
          />
        </div>
      </div>
    </SettingsCard>
  );
}

function TrackingSection({ settings }: { settings: UserSettings }) {
  const [showRpe, setShowRpe] = React.useState(settings.showRpe);
  const [showRir, setShowRir] = React.useState(settings.showRir);
  const [bodyweight, setBodyweight] = React.useState(
    settings.bodyweight?.toString() || ""
  );
  const queryClient = useQueryClient();
  const { toast } = useToast();

  React.useEffect(() => {
    setShowRpe(settings.showRpe);
    setShowRir(settings.showRir);
    setBodyweight(settings.bodyweight?.toString() || "");
  }, [settings]);

  const mutation = useMutation({
    mutationFn: async (data: Record<string, unknown>) => {
      const res = await fetch("/api/user/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
      if (!res.ok) throw new Error("Failed to update settings");
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["user-settings"] });
      toast("Tracking preferences updated", "success");
    },
    onError: () => toast("Failed to update preferences", "error"),
  });

  const hasChanges =
    showRpe !== settings.showRpe ||
    showRir !== settings.showRir ||
    (bodyweight || null) !== (settings.bodyweight?.toString() || null);

  return (
    <SettingsCard
      title="Tracking Preferences"
      description="Configure what data you track"
      icon={Activity}
    >
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-sm font-medium">Show RPE</p>
            <p className="text-xs text-muted-foreground">
              Rate of Perceived Exertion (1-10)
            </p>
          </div>
          <button
            onClick={() => setShowRpe(!showRpe)}
            className={cn(
              "relative inline-flex h-6 w-11 items-center rounded-full transition-colors",
              showRpe ? "bg-primary" : "bg-secondary"
            )}
          >
            <span
              className={cn(
                "inline-block h-4 w-4 transform rounded-full bg-white transition-transform",
                showRpe ? "translate-x-6" : "translate-x-1"
              )}
            />
          </button>
        </div>
        <div className="flex items-center justify-between">
          <div>
            <p className="text-sm font-medium">Show RIR</p>
            <p className="text-xs text-muted-foreground">
              Reps in Reserve (0-5)
            </p>
          </div>
          <button
            onClick={() => setShowRir(!showRir)}
            className={cn(
              "relative inline-flex h-6 w-11 items-center rounded-full transition-colors",
              showRir ? "bg-primary" : "bg-secondary"
            )}
          >
            <span
              className={cn(
                "inline-block h-4 w-4 transform rounded-full bg-white transition-transform",
                showRir ? "translate-x-6" : "translate-x-1"
              )}
            />
          </button>
        </div>
        <div>
          <label className="mb-1.5 block text-sm font-medium">
            Bodyweight ({settings.unitSystem === "metric" ? "kg" : "lbs"})
          </label>
          <input
            type="number"
            value={bodyweight}
            onChange={(e) => setBodyweight(e.target.value)}
            placeholder="Enter your bodyweight"
            className="h-11 w-full rounded-lg border border-border bg-secondary px-3 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
          />
        </div>
        <div className="flex justify-end pt-2">
          <SaveButton
            onClick={() =>
              mutation.mutate({
                showRpe,
                showRir,
                bodyweight: bodyweight ? Number(bodyweight) : null,
              })
            }
            loading={mutation.isPending}
            disabled={!hasChanges}
          />
        </div>
      </div>
    </SettingsCard>
  );
}

function SecuritySection() {
  const [currentPassword, setCurrentPassword] = React.useState("");
  const [newPassword, setNewPassword] = React.useState("");
  const [confirmPassword, setConfirmPassword] = React.useState("");
  const { toast } = useToast();

  const mutation = useMutation({
    mutationFn: async (data: {
      currentPassword: string;
      newPassword: string;
    }) => {
      const res = await fetch("/api/user/password", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
      if (!res.ok) {
        const error = await res.json();
        throw new Error(error.error || "Failed to change password");
      }
      return res.json();
    },
    onSuccess: () => {
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      toast("Password changed successfully", "success");
    },
    onError: (error: Error) => toast(error.message, "error"),
  });

  const handleSubmit = () => {
    if (newPassword !== confirmPassword) {
      toast("New passwords do not match", "error");
      return;
    }
    if (newPassword.length < 6) {
      toast("New password must be at least 6 characters", "error");
      return;
    }
    mutation.mutate({ currentPassword, newPassword });
  };

  const canSubmit =
    currentPassword.length > 0 &&
    newPassword.length >= 6 &&
    confirmPassword.length > 0;

  return (
    <SettingsCard
      title="Security"
      description="Manage your password"
      icon={Lock}
    >
      <div className="space-y-4">
        <div>
          <label className="mb-1.5 block text-sm font-medium">
            Current Password
          </label>
          <input
            type="password"
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
            className="h-11 w-full rounded-lg border border-border bg-secondary px-3 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
          />
        </div>
        <div>
          <label className="mb-1.5 block text-sm font-medium">
            New Password
          </label>
          <input
            type="password"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            className="h-11 w-full rounded-lg border border-border bg-secondary px-3 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
          />
        </div>
        <div>
          <label className="mb-1.5 block text-sm font-medium">
            Confirm New Password
          </label>
          <input
            type="password"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            className="h-11 w-full rounded-lg border border-border bg-secondary px-3 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
          />
        </div>
        <div className="flex justify-end pt-2">
          <SaveButton
            onClick={handleSubmit}
            loading={mutation.isPending}
            disabled={!canSubmit}
          />
        </div>
      </div>
    </SettingsCard>
  );
}

export default function SettingsPage() {
  const { data: settings, isLoading } = useQuery<UserSettings>({
    queryKey: ["user-settings"],
    queryFn: async () => {
      const res = await fetch("/api/user/settings");
      if (!res.ok) throw new Error("Failed to fetch settings");
      return res.json();
    },
  });

  if (isLoading) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  if (!settings) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center">
        <p className="text-muted-foreground">Failed to load settings</p>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-2xl space-y-6 p-4 md:p-6">
      <div>
        <h1 className="text-2xl font-bold">Settings</h1>
        <p className="text-sm text-muted-foreground">
          Manage your profile and preferences
        </p>
      </div>

      <ProfileSection settings={settings} />
      <UnitsDefaultsSection settings={settings} />
      <TrackingSection settings={settings} />
      <SecuritySection />
    </div>
  );
}
