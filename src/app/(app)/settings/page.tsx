"use client";

import * as React from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useToast } from "@/components/ui/toast";
import {
  User,
  Ruler,
  Activity,
  Lock,
  Save,
  Loader2,
  Users,
} from "lucide-react";
import { cn } from "@/lib/utils";
import {
  profileSchema,
  unitsDefaultsSchema,
  trackingSchema,
  securityFormSchema,
  type ProfileFormData,
  type UnitsDefaultsFormData,
  type TrackingFormData,
  type SecurityFormData,
} from "@/lib/validators";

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
  isCoach: boolean;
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
  loading,
  disabled,
  type = "submit",
}: {
  loading: boolean;
  disabled?: boolean;
  type?: "submit" | "button";
}) {
  return (
    <button
      type={type}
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

function FieldError({ message }: { message?: string }) {
  if (!message) return null;
  return <p className="text-xs text-destructive mt-1">{message}</p>;
}

function ProfileSection({ settings }: { settings: UserSettings }) {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const {
    register,
    handleSubmit,
    reset,
    formState: { isDirty, errors },
  } = useForm<ProfileFormData>({
    resolver: zodResolver(profileSchema),
    defaultValues: { name: settings.name || "" },
  });

  React.useEffect(() => {
    reset({ name: settings.name || "" });
  }, [settings.name, reset]);

  const mutation = useMutation({
    mutationFn: async (data: ProfileFormData) => {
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
      <form onSubmit={handleSubmit((data) => mutation.mutate(data))} className="space-y-4">
        <div>
          <label className="mb-1.5 block text-sm font-medium">Name</label>
          <input
            type="text"
            {...register("name")}
            className="h-11 w-full rounded-lg border border-border bg-secondary px-3 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
          />
          <FieldError message={errors.name?.message} />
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
            loading={mutation.isPending}
            disabled={!isDirty}
          />
        </div>
      </form>
    </SettingsCard>
  );
}

function UnitsDefaultsSection({ settings }: { settings: UserSettings }) {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const {
    register,
    handleSubmit,
    reset,
    watch,
    setValue,
    formState: { isDirty, errors },
  } = useForm<UnitsDefaultsFormData>({
    resolver: zodResolver(unitsDefaultsSchema),
    defaultValues: {
      unitSystem: settings.unitSystem as "imperial" | "metric",
      defaultRestSec: settings.defaultRestSec,
      defaultSets: settings.defaultSets,
      defaultRepsMin: settings.defaultRepsMin,
      defaultRepsMax: settings.defaultRepsMax,
    },
  });

  React.useEffect(() => {
    reset({
      unitSystem: settings.unitSystem as "imperial" | "metric",
      defaultRestSec: settings.defaultRestSec,
      defaultSets: settings.defaultSets,
      defaultRepsMin: settings.defaultRepsMin,
      defaultRepsMax: settings.defaultRepsMax,
    });
  }, [settings, reset]);

  const unitSystem = watch("unitSystem");

  const mutation = useMutation({
    mutationFn: async (data: UnitsDefaultsFormData) => {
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

  return (
    <SettingsCard
      title="Units & Defaults"
      description="Customize your workout defaults"
      icon={Ruler}
    >
      <form onSubmit={handleSubmit((data) => mutation.mutate(data))} className="space-y-4">
        <div>
          <label className="mb-1.5 block text-sm font-medium">
            Unit System
          </label>
          <div className="flex gap-2">
            {(["imperial", "metric"] as const).map((unit) => (
              <button
                key={unit}
                type="button"
                onClick={() => setValue("unitSystem", unit, { shouldDirty: true })}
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
            {...register("defaultRestSec", { valueAsNumber: true })}
            min={0}
            max={600}
            className="h-11 w-full rounded-lg border border-border bg-secondary px-3 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
          />
          <FieldError message={errors.defaultRestSec?.message} />
        </div>
        <div>
          <label className="mb-1.5 block text-sm font-medium">
            Default Sets
          </label>
          <input
            type="number"
            {...register("defaultSets", { valueAsNumber: true })}
            min={1}
            max={20}
            className="h-11 w-full rounded-lg border border-border bg-secondary px-3 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
          />
          <FieldError message={errors.defaultSets?.message} />
        </div>
        <div>
          <label className="mb-1.5 block text-sm font-medium">
            Default Rep Range
          </label>
          <div className="flex items-center gap-2">
            <input
              type="number"
              {...register("defaultRepsMin", { valueAsNumber: true })}
              min={1}
              max={100}
              className="h-11 w-24 rounded-lg border border-border bg-secondary px-3 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
            />
            <span className="text-muted-foreground">to</span>
            <input
              type="number"
              {...register("defaultRepsMax", { valueAsNumber: true })}
              min={1}
              max={100}
              className="h-11 w-24 rounded-lg border border-border bg-secondary px-3 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
            />
            <span className="text-sm text-muted-foreground">reps</span>
          </div>
          <FieldError message={errors.defaultRepsMin?.message || errors.defaultRepsMax?.message} />
        </div>
        <div className="flex justify-end pt-2">
          <SaveButton
            loading={mutation.isPending}
            disabled={!isDirty}
          />
        </div>
      </form>
    </SettingsCard>
  );
}

function TrackingSection({ settings }: { settings: UserSettings }) {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const {
    register,
    handleSubmit,
    reset,
    watch,
    setValue,
    formState: { isDirty, errors },
  } = useForm<TrackingFormData>({
    resolver: zodResolver(trackingSchema),
    defaultValues: {
      showRpe: settings.showRpe,
      showRir: settings.showRir,
      bodyweight: settings.bodyweight,
    },
  });

  React.useEffect(() => {
    reset({
      showRpe: settings.showRpe,
      showRir: settings.showRir,
      bodyweight: settings.bodyweight,
    });
  }, [settings, reset]);

  const showRpe = watch("showRpe");
  const showRir = watch("showRir");

  const mutation = useMutation({
    mutationFn: async (data: TrackingFormData) => {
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

  return (
    <SettingsCard
      title="Tracking Preferences"
      description="Configure what data you track"
      icon={Activity}
    >
      <form onSubmit={handleSubmit((data) => mutation.mutate(data))} className="space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-sm font-medium">Show RPE</p>
            <p className="text-xs text-muted-foreground">
              Rate of Perceived Exertion (1-10)
            </p>
          </div>
          <button
            type="button"
            onClick={() => setValue("showRpe", !showRpe, { shouldDirty: true })}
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
            type="button"
            onClick={() => setValue("showRir", !showRir, { shouldDirty: true })}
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
            {...register("bodyweight", {
              setValueAs: (v: string) => (v === "" ? null : Number(v)),
            })}
            placeholder="Enter your bodyweight"
            className="h-11 w-full rounded-lg border border-border bg-secondary px-3 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
          />
          <FieldError message={errors.bodyweight?.message} />
        </div>
        <div className="flex justify-end pt-2">
          <SaveButton
            loading={mutation.isPending}
            disabled={!isDirty}
          />
        </div>
      </form>
    </SettingsCard>
  );
}

function CoachingSection({ settings }: { settings: UserSettings }) {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const mutation = useMutation({
    mutationFn: async (isCoach: boolean) => {
      const res = await fetch("/api/user/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isCoach }),
      });
      if (!res.ok) throw new Error("Failed to update");
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["user-settings"] });
      queryClient.invalidateQueries({ queryKey: ["user", "roles"] });
      toast(
        settings.isCoach ? "Coaching mode disabled" : "Coaching mode enabled",
        "success"
      );
    },
    onError: () => toast("Failed to update setting", "error"),
  });

  return (
    <SettingsCard
      title="Coaching"
      description="Coach other users with custom programs"
      icon={Users}
    >
      <div className="flex items-center justify-between">
        <div>
          <p className="text-sm font-medium">Enable Coaching</p>
          <p className="text-xs text-muted-foreground">
            Turn on to invite clients, build programs, and manage athletes
          </p>
        </div>
        <button
          type="button"
          disabled={mutation.isPending}
          onClick={() => mutation.mutate(!settings.isCoach)}
          className={cn(
            "relative inline-flex h-6 w-11 items-center rounded-full transition-colors disabled:opacity-50",
            settings.isCoach ? "bg-primary" : "bg-secondary"
          )}
        >
          <span
            className={cn(
              "inline-block h-4 w-4 transform rounded-full bg-white transition-transform",
              settings.isCoach ? "translate-x-6" : "translate-x-1"
            )}
          />
        </button>
      </div>
    </SettingsCard>
  );
}

function SecuritySection() {
  const { toast } = useToast();

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isDirty },
  } = useForm<SecurityFormData>({
    resolver: zodResolver(securityFormSchema),
    defaultValues: {
      currentPassword: "",
      newPassword: "",
      confirmPassword: "",
    },
  });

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
      reset();
      toast("Password changed successfully", "success");
    },
    onError: (error: Error) => toast(error.message, "error"),
  });

  const onSubmit = (data: SecurityFormData) => {
    mutation.mutate({
      currentPassword: data.currentPassword,
      newPassword: data.newPassword,
    });
  };

  return (
    <SettingsCard
      title="Security"
      description="Manage your password"
      icon={Lock}
    >
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
        <div>
          <label className="mb-1.5 block text-sm font-medium">
            Current Password
          </label>
          <input
            type="password"
            {...register("currentPassword")}
            className="h-11 w-full rounded-lg border border-border bg-secondary px-3 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
          />
          <FieldError message={errors.currentPassword?.message} />
        </div>
        <div>
          <label className="mb-1.5 block text-sm font-medium">
            New Password
          </label>
          <input
            type="password"
            {...register("newPassword")}
            className="h-11 w-full rounded-lg border border-border bg-secondary px-3 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
          />
          <FieldError message={errors.newPassword?.message} />
        </div>
        <div>
          <label className="mb-1.5 block text-sm font-medium">
            Confirm New Password
          </label>
          <input
            type="password"
            {...register("confirmPassword")}
            className="h-11 w-full rounded-lg border border-border bg-secondary px-3 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
          />
          <FieldError message={errors.confirmPassword?.message} />
        </div>
        <div className="flex justify-end pt-2">
          <SaveButton
            loading={mutation.isPending}
            disabled={!isDirty}
          />
        </div>
      </form>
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
      <CoachingSection settings={settings} />
      <SecuritySection />
    </div>
  );
}
