CREATE TABLE "user_one_rep_maxes" (
	"user_id" text NOT NULL,
	"exercise_id" text NOT NULL,
	"weight" real NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "user_one_rep_maxes_user_id_exercise_id_pk" PRIMARY KEY("user_id","exercise_id")
);
--> statement-breakpoint
ALTER TABLE "blueprint_sets" ADD COLUMN "prescribed_pct_1rm" real;--> statement-breakpoint
ALTER TABLE "workout_sets" ADD COLUMN "prescribed_pct_1rm" real;--> statement-breakpoint
ALTER TABLE "user_one_rep_maxes" ADD CONSTRAINT "user_one_rep_maxes_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_one_rep_maxes" ADD CONSTRAINT "user_one_rep_maxes_exercise_id_exercises_id_fk" FOREIGN KEY ("exercise_id") REFERENCES "public"."exercises"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "idx_user_1rm_user" ON "user_one_rep_maxes" USING btree ("user_id");