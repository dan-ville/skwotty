-- ── Schema: create new blueprint tables ──
CREATE TABLE "workout_blueprints" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"name" text NOT NULL,
	"description" text DEFAULT '' NOT NULL,
	"notes" text DEFAULT '' NOT NULL,
	"workout_type" text DEFAULT 'strength' NOT NULL,
	"is_program_source" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "blueprint_exercises" (
	"id" text PRIMARY KEY NOT NULL,
	"blueprint_id" text NOT NULL,
	"exercise_id" text NOT NULL,
	"order" integer NOT NULL,
	"superset_group" integer,
	"notes" text DEFAULT '' NOT NULL,
	"is_warmup" boolean DEFAULT false NOT NULL,
	"rest_seconds" integer,
	"weight_unit" text DEFAULT 'lbs' NOT NULL,
	"is_bodyweight" boolean DEFAULT false NOT NULL,
	"track_duration" boolean DEFAULT false NOT NULL
);
--> statement-breakpoint
CREATE TABLE "blueprint_sets" (
	"id" text PRIMARY KEY NOT NULL,
	"blueprint_exercise_id" text NOT NULL,
	"set_number" integer NOT NULL,
	"set_type" text DEFAULT 'working' NOT NULL,
	"weight" real,
	"reps" integer,
	"rpe" real,
	"rir" integer,
	"is_bodyweight" boolean DEFAULT false NOT NULL
);
--> statement-breakpoint

-- ── Schema: rename source columns + drop old FK on program_workouts ──
ALTER TABLE "program_workouts" DROP CONSTRAINT "program_workouts_source_workout_id_workouts_id_fk";--> statement-breakpoint
ALTER TABLE "program_workouts" RENAME COLUMN "source_workout_id" TO "source_blueprint_id";--> statement-breakpoint
ALTER TABLE "workouts" RENAME COLUMN "source_workout_id" TO "source_blueprint_id";--> statement-breakpoint

-- ── Data move: copy template-status workouts into the new blueprints tree ──
-- is_program_source is determined by whether any program_workouts row points at it
-- (via the freshly-renamed source_blueprint_id column).

INSERT INTO "workout_blueprints" (
	"id", "user_id", "name", "description", "notes", "workout_type", "is_program_source", "created_at"
)
SELECT
	w."id",
	w."user_id",
	w."name",
	w."description",
	w."notes",
	w."workout_type",
	EXISTS (SELECT 1 FROM "program_workouts" pw WHERE pw."source_blueprint_id" = w."id"),
	w."created_at"
FROM "workouts" w
WHERE w."status" = 'template';
--> statement-breakpoint

INSERT INTO "blueprint_exercises" (
	"id", "blueprint_id", "exercise_id", "order", "superset_group",
	"notes", "is_warmup", "rest_seconds", "weight_unit", "is_bodyweight", "track_duration"
)
SELECT
	we."id",
	we."workout_id",
	we."exercise_id",
	we."order",
	we."superset_group",
	we."notes",
	we."is_warmup",
	we."rest_seconds",
	we."weight_unit",
	we."is_bodyweight",
	we."track_duration"
FROM "workout_exercises" we
INNER JOIN "workouts" w ON w."id" = we."workout_id"
WHERE w."status" = 'template';
--> statement-breakpoint

INSERT INTO "blueprint_sets" (
	"id", "blueprint_exercise_id", "set_number", "set_type", "weight", "reps", "rpe", "rir", "is_bodyweight"
)
SELECT
	ws."id",
	ws."workout_exercise_id",
	ws."set_number",
	ws."set_type",
	ws."weight",
	ws."reps",
	ws."rpe",
	ws."rir",
	ws."is_bodyweight"
FROM "workout_sets" ws
INNER JOIN "workout_exercises" we ON we."id" = ws."workout_exercise_id"
INNER JOIN "workouts" w ON w."id" = we."workout_id"
WHERE w."status" = 'template';
--> statement-breakpoint

-- Delete template rows from the workouts tree (children cascade).
DELETE FROM "workouts" WHERE "status" = 'template';
--> statement-breakpoint

-- Defensive: clear any remaining 'template' status values (there shouldn't be any).
UPDATE "workouts" SET "status" = 'completed' WHERE "status" = 'template';
--> statement-breakpoint

-- ── Schema: add new FK constraints (now satisfied after data move) ──
ALTER TABLE "blueprint_exercises" ADD CONSTRAINT "blueprint_exercises_blueprint_id_workout_blueprints_id_fk" FOREIGN KEY ("blueprint_id") REFERENCES "public"."workout_blueprints"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "blueprint_exercises" ADD CONSTRAINT "blueprint_exercises_exercise_id_exercises_id_fk" FOREIGN KEY ("exercise_id") REFERENCES "public"."exercises"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "blueprint_sets" ADD CONSTRAINT "blueprint_sets_blueprint_exercise_id_blueprint_exercises_id_fk" FOREIGN KEY ("blueprint_exercise_id") REFERENCES "public"."blueprint_exercises"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "workout_blueprints" ADD CONSTRAINT "workout_blueprints_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "program_workouts" ADD CONSTRAINT "program_workouts_source_blueprint_id_workout_blueprints_id_fk" FOREIGN KEY ("source_blueprint_id") REFERENCES "public"."workout_blueprints"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "workouts" ADD CONSTRAINT "workouts_source_blueprint_id_workout_blueprints_id_fk" FOREIGN KEY ("source_blueprint_id") REFERENCES "public"."workout_blueprints"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint

-- ── Schema: indexes ──
CREATE INDEX "idx_be_blueprint" ON "blueprint_exercises" USING btree ("blueprint_id");--> statement-breakpoint
CREATE INDEX "idx_bs_exercise" ON "blueprint_sets" USING btree ("blueprint_exercise_id");--> statement-breakpoint
CREATE INDEX "idx_blueprints_user" ON "workout_blueprints" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "idx_blueprints_user_kind" ON "workout_blueprints" USING btree ("user_id","is_program_source");
