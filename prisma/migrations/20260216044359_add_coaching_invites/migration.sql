-- CreateTable
CREATE TABLE "CoachingInvite" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "token" TEXT NOT NULL,
    "coachId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "claimedAt" TIMESTAMP(3),

    CONSTRAINT "CoachingInvite_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "CoachingInvite_token_key" ON "CoachingInvite"("token");

-- CreateIndex
CREATE INDEX "CoachingInvite_email_idx" ON "CoachingInvite"("email");

-- CreateIndex
CREATE INDEX "CoachingInvite_coachId_idx" ON "CoachingInvite"("coachId");

-- AddForeignKey
ALTER TABLE "CoachingInvite" ADD CONSTRAINT "CoachingInvite_coachId_fkey" FOREIGN KEY ("coachId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
