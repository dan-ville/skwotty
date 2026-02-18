-- Data migration: copy Template → Workout (status='template'), TemplateExercise → WorkoutExercise, TemplateSet → WorkoutSet
-- Also update ProgramWorkout.sourceWorkoutId and Workout.sourceWorkoutId from old templateId references.

-- 1. Create Workout rows from Template rows
INSERT INTO "Workout" ("id", "name", "description", "status", "notes", "userId", "lastUsedAt")
SELECT
  'tmpl-' || "id",
  "name",
  COALESCE("description", ''),
  'template',
  '',
  "userId",
  "lastUsedAt"
FROM "Template";

-- 2. Create WorkoutExercise rows from TemplateExercise rows
INSERT INTO "WorkoutExercise" ("id", "order", "supersetGroup", "notes", "isWarmup", "restSeconds", "weightUnit", "workoutId", "exerciseId")
SELECT
  'tmpl-' || te."id",
  te."order",
  te."supersetGroup",
  COALESCE(te."notes", ''),
  false,
  te."restSeconds",
  'lbs',
  'tmpl-' || te."templateId",
  te."exerciseId"
FROM "TemplateExercise" te;

-- 3. Create WorkoutSet rows from TemplateSet rows
INSERT INTO "WorkoutSet" ("id", "setNumber", "setType", "weight", "reps", "rpe", "completed", "isBodyweight", "workoutExerciseId")
SELECT
  'tmpl-' || ts."id",
  ts."setNumber",
  ts."setType",
  ts."targetWeight",
  ts."targetReps",
  ts."targetRpe",
  false,
  false,
  'tmpl-' || ts."templateExerciseId"
FROM "TemplateSet" ts;

-- 4. Update ProgramWorkout: set sourceWorkoutId from templateId
UPDATE "ProgramWorkout"
SET "sourceWorkoutId" = 'tmpl-' || "templateId"
WHERE "templateId" IS NOT NULL;

-- 5. Update existing Workout rows: set sourceWorkoutId from templateId
UPDATE "Workout"
SET "sourceWorkoutId" = 'tmpl-' || "templateId"
WHERE "templateId" IS NOT NULL AND "status" != 'template';
