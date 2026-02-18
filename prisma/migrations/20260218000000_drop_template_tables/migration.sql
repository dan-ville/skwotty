-- DropForeignKey
ALTER TABLE "TemplateExercise" DROP CONSTRAINT IF EXISTS "TemplateExercise_exerciseId_fkey";
ALTER TABLE "TemplateExercise" DROP CONSTRAINT IF EXISTS "TemplateExercise_templateId_fkey";
ALTER TABLE "TemplateSet" DROP CONSTRAINT IF EXISTS "TemplateSet_templateExerciseId_fkey";
ALTER TABLE "Template" DROP CONSTRAINT IF EXISTS "Template_userId_fkey";

-- DropIndex
DROP INDEX IF EXISTS "TemplateExercise_templateId_idx";
DROP INDEX IF EXISTS "TemplateSet_templateExerciseId_idx";
DROP INDEX IF EXISTS "Template_userId_idx";

-- AlterTable: remove templateId from Workout
ALTER TABLE "Workout" DROP COLUMN IF EXISTS "templateId";

-- AlterTable: remove templateId from ProgramWorkout
ALTER TABLE "ProgramWorkout" DROP COLUMN IF EXISTS "templateId";

-- DropTable
DROP TABLE IF EXISTS "TemplateSet";
DROP TABLE IF EXISTS "TemplateExercise";
DROP TABLE IF EXISTS "Template";
