-- AlterTable
ALTER TABLE "ProgramWorkout" ADD COLUMN     "sourceWorkoutId" TEXT,
ALTER COLUMN "templateId" DROP NOT NULL;

-- AlterTable
ALTER TABLE "Workout" ADD COLUMN     "description" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "lastUsedAt" TIMESTAMP(3),
ADD COLUMN     "sourceWorkoutId" TEXT;

-- CreateIndex
CREATE INDEX "Workout_status_idx" ON "Workout"("status");
