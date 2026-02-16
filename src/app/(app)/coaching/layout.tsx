import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { redirect } from "next/navigation";

export default async function CoachingLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await auth();
  if (!session?.user?.id) {
    redirect("/login");
  }

  const [user, pendingInvites] = await Promise.all([
    prisma.user.findUnique({
      where: { id: session.user.id },
      select: { isCoach: true },
    }),
    prisma.coachClient.count({
      where: { clientId: session.user.id, status: "pending" },
    }),
  ]);

  // Allow access if user is a coach or has pending coaching invites (as client)
  if (!user?.isCoach && pendingInvites === 0) {
    redirect("/dashboard");
  }

  return <>{children}</>;
}
