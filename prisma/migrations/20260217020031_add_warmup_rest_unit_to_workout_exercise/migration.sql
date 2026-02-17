-- AlterTable
ALTER TABLE "WorkoutExercise" ADD COLUMN     "isWarmup" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "restSeconds" INTEGER,
ADD COLUMN     "weightUnit" TEXT NOT NULL DEFAULT 'lbs';
