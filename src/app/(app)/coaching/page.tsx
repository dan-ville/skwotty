"use client";

import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import {
  Users,
  Plus,
  Mail,
  Check,
  X,
  Clock,
  ClipboardList,
  ChevronRight,
  Trash2,
  Send,
} from "lucide-react";
import { format, parseISO } from "date-fns";
import { cn } from "@/lib/utils";

type Client = {
  id: string;
  status: string;
  acceptedAt: string | null;
  client: { id: string; name: string | null; email: string };
};

type SentInvite = {
  id: string;
  status: string;
  invitedAt: string;
  type?: "email_invite";
  client: { id: string; name: string | null; email: string };
};

type ReceivedInvite = {
  id: string;
  status: string;
  invitedAt: string;
  coach: { id: string; name: string | null; email: string };
};

type Program = {
  id: string;
  name: string;
  description: string;
  startDate: string;
  weeks: number;
  status: string;
  client: { id: string; name: string | null; email: string } | null;
  workouts: { id: string }[];
};

export default function CoachingPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteError, setInviteError] = useState("");
  const [inviteSuccess, setInviteSuccess] = useState("");

  const { data: clients = [] } = useQuery<Client[]>({
    queryKey: ["coaching", "clients"],
    queryFn: async () => {
      const res = await fetch("/api/coaching/clients");
      if (!res.ok) throw new Error("Failed to fetch");
      return res.json();
    },
  });

  const { data: invites } = useQuery<{
    sent: SentInvite[];
    received: ReceivedInvite[];
  }>({
    queryKey: ["coaching", "invites"],
    queryFn: async () => {
      const res = await fetch("/api/coaching/invites");
      if (!res.ok) throw new Error("Failed to fetch");
      return res.json();
    },
  });

  const { data: programs = [] } = useQuery<Program[]>({
    queryKey: ["programs"],
    queryFn: async () => {
      const res = await fetch("/api/programs");
      if (!res.ok) throw new Error("Failed to fetch");
      return res.json();
    },
  });

  const inviteMutation = useMutation({
    mutationFn: async (email: string) => {
      const res = await fetch("/api/coaching/invite", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || "Failed to invite");
      }
      return res.json();
    },
    onSuccess: (data) => {
      setInviteEmail("");
      setInviteError("");
      setInviteSuccess(data.resent ? "Invite resent!" : "Invite sent!");
      setTimeout(() => setInviteSuccess(""), 3000);
      queryClient.invalidateQueries({ queryKey: ["coaching"] });
    },
    onError: (err: Error) => {
      setInviteError(err.message);
      setInviteSuccess("");
    },
  });

  const acceptMutation = useMutation({
    mutationFn: async (id: string) => {
      const res = await fetch(`/api/coaching/invites/${id}/accept`, {
        method: "POST",
      });
      if (!res.ok) throw new Error("Failed");
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["coaching"] });
      queryClient.invalidateQueries({ queryKey: ["user", "roles"] });
    },
  });

  const declineMutation = useMutation({
    mutationFn: async (id: string) => {
      const res = await fetch(`/api/coaching/invites/${id}/decline`, {
        method: "POST",
      });
      if (!res.ok) throw new Error("Failed");
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["coaching"] });
    },
  });

  const resendMutation = useMutation({
    mutationFn: async (email: string) => {
      const res = await fetch("/api/coaching/invite", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || "Failed to resend");
      }
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["coaching"] });
    },
  });

  const deleteProgramMutation = useMutation({
    mutationFn: async (id: string) => {
      const res = await fetch(`/api/programs/${id}`, { method: "DELETE" });
      if (!res.ok) throw new Error("Failed");
    },
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: ["programs"] }),
  });

  // Separate coach-created programs
  const coachPrograms = programs.filter(
    (p) => p.client !== null || p.workouts.length > 0
  );

  return (
    <div className="mx-auto max-w-4xl p-4 md:p-6">
      <div className="mb-6 flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">Coaching</h1>
          <p className="text-sm text-muted-foreground">
            Manage clients and programs
          </p>
        </div>
        <button
          onClick={() => router.push("/coaching/programs/new")}
          className="flex h-11 items-center gap-2 rounded-xl bg-primary px-4 font-medium text-primary-foreground transition-colors hover:bg-primary/90"
        >
          <Plus className="h-5 w-5" />
          <span className="hidden sm:inline">New Program</span>
        </button>
      </div>

      {/* Received Invites (client perspective) */}
      {invites?.received && invites.received.length > 0 && (
        <div className="mb-6">
          <h2 className="mb-3 text-lg font-semibold">Coach Invitations</h2>
          <div className="space-y-2">
            {invites.received.map((invite) => (
              <div
                key={invite.id}
                className="flex items-center justify-between rounded-xl border border-primary/30 bg-primary/5 p-4"
              >
                <div>
                  <p className="font-medium">
                    {invite.coach.name || invite.coach.email}
                  </p>
                  <p className="text-sm text-muted-foreground">
                    wants to coach you
                  </p>
                </div>
                <div className="flex gap-2">
                  <button
                    onClick={() => acceptMutation.mutate(invite.id)}
                    disabled={acceptMutation.isPending}
                    className="flex h-10 w-10 items-center justify-center rounded-lg bg-green-600 text-white hover:bg-green-700 disabled:opacity-50"
                  >
                    <Check className="h-5 w-5" />
                  </button>
                  <button
                    onClick={() => declineMutation.mutate(invite.id)}
                    disabled={declineMutation.isPending}
                    className="flex h-10 w-10 items-center justify-center rounded-lg border border-border text-destructive hover:bg-destructive/10 disabled:opacity-50"
                  >
                    <X className="h-5 w-5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Invite Client */}
      <div className="mb-6">
        <h2 className="mb-3 text-lg font-semibold">Invite a Client</h2>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (inviteEmail.trim()) {
              inviteMutation.mutate(inviteEmail.trim());
            }
          }}
          className="flex gap-2"
        >
          <div className="relative flex-1">
            <Mail className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <input
              type="email"
              value={inviteEmail}
              onChange={(e) => {
                setInviteEmail(e.target.value);
                setInviteError("");
              }}
              placeholder="Client's email address"
              className="h-11 w-full rounded-xl border border-border bg-secondary pl-10 pr-4 text-sm placeholder:text-muted-foreground focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
            />
          </div>
          <button
            type="submit"
            disabled={inviteMutation.isPending || !inviteEmail.trim()}
            className="flex h-11 items-center gap-2 rounded-xl bg-primary px-4 font-medium text-primary-foreground transition-colors hover:bg-primary/90 disabled:opacity-50"
          >
            <Send className="h-4 w-4" />
            Invite
          </button>
        </form>
        {inviteError && (
          <p className="mt-2 text-sm text-destructive">{inviteError}</p>
        )}
        {inviteSuccess && (
          <p className="mt-2 text-sm text-green-500">{inviteSuccess}</p>
        )}
      </div>

      {/* Clients */}
      <div className="mb-6">
        <h2 className="mb-3 text-lg font-semibold">
          Clients ({clients.length})
        </h2>
        {clients.length === 0 ? (
          <div className="flex flex-col items-center rounded-xl border border-border bg-card py-8 text-center">
            <Users className="mb-3 h-10 w-10 text-muted-foreground/30" />
            <p className="text-sm text-muted-foreground">
              No clients yet. Invite someone to get started.
            </p>
          </div>
        ) : (
          <div className="space-y-2">
            {clients.map((c) => (
              <div
                key={c.id}
                className="flex items-center justify-between rounded-xl border border-border bg-card p-4"
              >
                <div>
                  <p className="font-medium">
                    {c.client.name || "Unnamed"}
                  </p>
                  <p className="text-sm text-muted-foreground">
                    {c.client.email}
                  </p>
                </div>
                <span className="flex items-center gap-1 rounded-lg bg-green-500/10 px-2.5 py-1 text-xs font-medium text-green-500">
                  <Check className="h-3 w-3" />
                  Active
                </span>
              </div>
            ))}
          </div>
        )}

        {/* Pending Sent Invites */}
        {invites?.sent && invites.sent.length > 0 && (
          <div className="mt-3 space-y-2">
            <p className="text-sm font-medium text-muted-foreground">
              Pending Invites
            </p>
            {invites.sent.map((invite) => (
              <div
                key={invite.id}
                className="flex items-center justify-between rounded-xl border border-border bg-card/50 p-4"
              >
                <div>
                  <p className="font-medium">
                    {invite.client.name || invite.client.email}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    Invited {format(parseISO(invite.invitedAt), "MMM d")}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => resendMutation.mutate(invite.client.email)}
                    disabled={resendMutation.isPending}
                    className="flex h-8 items-center gap-1 rounded-lg border border-border px-2.5 text-xs font-medium text-muted-foreground hover:bg-secondary hover:text-foreground disabled:opacity-50"
                  >
                    <Send className="h-3 w-3" />
                    Resend
                  </button>
                  <span className="flex items-center gap-1 text-xs text-muted-foreground">
                    <Clock className="h-3 w-3" />
                    {invite.type === "email_invite" ? "Not registered" : "Pending"}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Programs */}
      <div>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-lg font-semibold">Programs</h2>
        </div>
        {programs.length === 0 ? (
          <div className="flex flex-col items-center rounded-xl border border-border bg-card py-8 text-center">
            <ClipboardList className="mb-3 h-10 w-10 text-muted-foreground/30" />
            <p className="text-sm text-muted-foreground">
              No programs yet. Create one and assign it to a client.
            </p>
            <button
              onClick={() => router.push("/coaching/programs/new")}
              className="mt-3 flex h-10 items-center gap-2 rounded-xl bg-primary px-4 text-sm font-medium text-primary-foreground"
            >
              <Plus className="h-4 w-4" />
              Create Program
            </button>
          </div>
        ) : (
          <div className="space-y-3">
            {programs.map((program) => (
              <div
                key={program.id}
                className="rounded-xl border border-border bg-card p-4"
              >
                <div className="flex items-start justify-between">
                  <div className="flex-1">
                    <div className="flex items-center gap-2">
                      <h3 className="font-semibold">{program.name}</h3>
                      <span
                        className={cn(
                          "rounded-full px-2 py-0.5 text-[10px] font-medium uppercase",
                          program.status === "active" &&
                            "bg-green-500/10 text-green-500",
                          program.status === "draft" &&
                            "bg-yellow-500/10 text-yellow-500",
                          program.status === "completed" &&
                            "bg-muted text-muted-foreground"
                        )}
                      >
                        {program.status}
                      </span>
                    </div>
                    {program.description && (
                      <p className="mt-0.5 text-sm text-muted-foreground">
                        {program.description}
                      </p>
                    )}
                    <div className="mt-1 flex items-center gap-3 text-xs text-muted-foreground">
                      <span>
                        {program.weeks} week{program.weeks !== 1 ? "s" : ""}
                      </span>
                      <span>
                        {program.workouts.length} workout
                        {program.workouts.length !== 1 ? "s" : ""}
                      </span>
                      {program.client && (
                        <span>
                          Client: {program.client.name || program.client.email}
                        </span>
                      )}
                      <span>
                        Starts{" "}
                        {format(parseISO(program.startDate), "MMM d, yyyy")}
                      </span>
                    </div>
                  </div>
                </div>
                <div className="mt-3 flex gap-2">
                  <button
                    onClick={() =>
                      router.push(`/coaching/programs/${program.id}`)
                    }
                    className="flex h-10 flex-1 items-center justify-center gap-2 rounded-lg bg-secondary font-medium text-secondary-foreground transition-colors hover:bg-secondary/80"
                  >
                    View
                    <ChevronRight className="h-4 w-4" />
                  </button>
                  <button
                    onClick={() => {
                      if (confirm("Delete this program?"))
                        deleteProgramMutation.mutate(program.id);
                    }}
                    className="flex h-10 w-10 items-center justify-center rounded-lg border border-border text-destructive hover:bg-destructive/10"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
