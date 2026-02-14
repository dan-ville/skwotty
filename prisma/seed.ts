import "dotenv/config";
import { PrismaClient } from "../src/generated/prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { Pool } from "pg";

const url = new URL(process.env.DATABASE_URL!);
url.searchParams.delete("sslmode");
url.searchParams.delete("pgbouncer");
const pool = new Pool({
  connectionString: url.toString(),
  ssl: { rejectUnauthorized: false },
});
const adapter = new PrismaPg(pool);
const prisma = new PrismaClient({ adapter });

const exercises = [
  // Chest
  { name: "Barbell Bench Press", category: "compound", primaryMuscles: ["Chest"], secondaryMuscles: ["Triceps", "Shoulders"], equipment: "barbell" },
  { name: "Incline Barbell Bench Press", category: "compound", primaryMuscles: ["Chest"], secondaryMuscles: ["Triceps", "Shoulders"], equipment: "barbell" },
  { name: "Dumbbell Bench Press", category: "compound", primaryMuscles: ["Chest"], secondaryMuscles: ["Triceps", "Shoulders"], equipment: "dumbbell" },
  { name: "Incline Dumbbell Press", category: "compound", primaryMuscles: ["Chest"], secondaryMuscles: ["Triceps", "Shoulders"], equipment: "dumbbell" },
  { name: "Cable Flyes", category: "isolation", primaryMuscles: ["Chest"], secondaryMuscles: [], equipment: "cable" },
  { name: "Dumbbell Flyes", category: "isolation", primaryMuscles: ["Chest"], secondaryMuscles: [], equipment: "dumbbell" },
  { name: "Push-Ups", category: "bodyweight", primaryMuscles: ["Chest"], secondaryMuscles: ["Triceps", "Shoulders"], equipment: "bodyweight", isBodyweight: true },
  { name: "Dips (Chest)", category: "compound", primaryMuscles: ["Chest"], secondaryMuscles: ["Triceps", "Shoulders"], equipment: "bodyweight", isBodyweight: true },
  { name: "Machine Chest Press", category: "compound", primaryMuscles: ["Chest"], secondaryMuscles: ["Triceps"], equipment: "machine" },
  { name: "Pec Deck", category: "isolation", primaryMuscles: ["Chest"], secondaryMuscles: [], equipment: "machine" },

  // Back
  { name: "Barbell Row", category: "compound", primaryMuscles: ["Back", "Lats"], secondaryMuscles: ["Biceps"], equipment: "barbell" },
  { name: "Deadlift", category: "compound", primaryMuscles: ["Back", "Hamstrings", "Glutes"], secondaryMuscles: ["Core", "Traps"], equipment: "barbell" },
  { name: "Pull-Ups", category: "compound", primaryMuscles: ["Lats", "Back"], secondaryMuscles: ["Biceps"], equipment: "bodyweight", isBodyweight: true },
  { name: "Chin-Ups", category: "compound", primaryMuscles: ["Lats", "Biceps"], secondaryMuscles: ["Back"], equipment: "bodyweight", isBodyweight: true },
  { name: "Lat Pulldown", category: "compound", primaryMuscles: ["Lats"], secondaryMuscles: ["Biceps", "Back"], equipment: "cable" },
  { name: "Seated Cable Row", category: "compound", primaryMuscles: ["Back"], secondaryMuscles: ["Biceps", "Lats"], equipment: "cable" },
  { name: "Dumbbell Row", category: "compound", primaryMuscles: ["Back", "Lats"], secondaryMuscles: ["Biceps"], equipment: "dumbbell" },
  { name: "T-Bar Row", category: "compound", primaryMuscles: ["Back"], secondaryMuscles: ["Biceps", "Lats"], equipment: "barbell" },
  { name: "Face Pulls", category: "isolation", primaryMuscles: ["Shoulders", "Back"], secondaryMuscles: ["Traps"], equipment: "cable" },

  // Shoulders
  { name: "Overhead Press", category: "compound", primaryMuscles: ["Shoulders"], secondaryMuscles: ["Triceps"], equipment: "barbell" },
  { name: "Dumbbell Shoulder Press", category: "compound", primaryMuscles: ["Shoulders"], secondaryMuscles: ["Triceps"], equipment: "dumbbell" },
  { name: "Lateral Raises", category: "isolation", primaryMuscles: ["Shoulders"], secondaryMuscles: [], equipment: "dumbbell" },
  { name: "Front Raises", category: "isolation", primaryMuscles: ["Shoulders"], secondaryMuscles: [], equipment: "dumbbell" },
  { name: "Reverse Flyes", category: "isolation", primaryMuscles: ["Shoulders", "Back"], secondaryMuscles: [], equipment: "dumbbell" },
  { name: "Arnold Press", category: "compound", primaryMuscles: ["Shoulders"], secondaryMuscles: ["Triceps"], equipment: "dumbbell" },
  { name: "Cable Lateral Raises", category: "isolation", primaryMuscles: ["Shoulders"], secondaryMuscles: [], equipment: "cable" },

  // Legs
  { name: "Barbell Back Squat", category: "compound", primaryMuscles: ["Quadriceps", "Glutes"], secondaryMuscles: ["Hamstrings", "Core"], equipment: "barbell" },
  { name: "Front Squat", category: "compound", primaryMuscles: ["Quadriceps"], secondaryMuscles: ["Core", "Glutes"], equipment: "barbell" },
  { name: "Leg Press", category: "compound", primaryMuscles: ["Quadriceps", "Glutes"], secondaryMuscles: ["Hamstrings"], equipment: "machine" },
  { name: "Romanian Deadlift", category: "compound", primaryMuscles: ["Hamstrings", "Glutes"], secondaryMuscles: ["Back"], equipment: "barbell" },
  { name: "Leg Extension", category: "isolation", primaryMuscles: ["Quadriceps"], secondaryMuscles: [], equipment: "machine" },
  { name: "Leg Curl", category: "isolation", primaryMuscles: ["Hamstrings"], secondaryMuscles: [], equipment: "machine" },
  { name: "Bulgarian Split Squat", category: "compound", primaryMuscles: ["Quadriceps", "Glutes"], secondaryMuscles: ["Hamstrings"], equipment: "dumbbell" },
  { name: "Walking Lunges", category: "compound", primaryMuscles: ["Quadriceps", "Glutes"], secondaryMuscles: ["Hamstrings"], equipment: "dumbbell" },
  { name: "Hip Thrust", category: "compound", primaryMuscles: ["Glutes"], secondaryMuscles: ["Hamstrings"], equipment: "barbell" },
  { name: "Calf Raises", category: "isolation", primaryMuscles: ["Calves"], secondaryMuscles: [], equipment: "machine" },
  { name: "Hack Squat", category: "compound", primaryMuscles: ["Quadriceps"], secondaryMuscles: ["Glutes"], equipment: "machine" },
  { name: "Goblet Squat", category: "compound", primaryMuscles: ["Quadriceps", "Glutes"], secondaryMuscles: ["Core"], equipment: "dumbbell" },

  // Arms
  { name: "Barbell Curl", category: "isolation", primaryMuscles: ["Biceps"], secondaryMuscles: ["Forearms"], equipment: "barbell" },
  { name: "Dumbbell Curl", category: "isolation", primaryMuscles: ["Biceps"], secondaryMuscles: [], equipment: "dumbbell" },
  { name: "Hammer Curl", category: "isolation", primaryMuscles: ["Biceps", "Forearms"], secondaryMuscles: [], equipment: "dumbbell" },
  { name: "Preacher Curl", category: "isolation", primaryMuscles: ["Biceps"], secondaryMuscles: [], equipment: "barbell" },
  { name: "Cable Curl", category: "isolation", primaryMuscles: ["Biceps"], secondaryMuscles: [], equipment: "cable" },
  { name: "Tricep Pushdown", category: "isolation", primaryMuscles: ["Triceps"], secondaryMuscles: [], equipment: "cable" },
  { name: "Skull Crushers", category: "isolation", primaryMuscles: ["Triceps"], secondaryMuscles: [], equipment: "barbell" },
  { name: "Overhead Tricep Extension", category: "isolation", primaryMuscles: ["Triceps"], secondaryMuscles: [], equipment: "dumbbell" },
  { name: "Close-Grip Bench Press", category: "compound", primaryMuscles: ["Triceps", "Chest"], secondaryMuscles: [], equipment: "barbell" },
  { name: "Dips (Tricep)", category: "compound", primaryMuscles: ["Triceps"], secondaryMuscles: ["Chest", "Shoulders"], equipment: "bodyweight", isBodyweight: true },

  // Core
  { name: "Plank", category: "bodyweight", primaryMuscles: ["Core"], secondaryMuscles: [], equipment: "bodyweight", isBodyweight: true },
  { name: "Hanging Leg Raises", category: "bodyweight", primaryMuscles: ["Core"], secondaryMuscles: [], equipment: "bodyweight", isBodyweight: true },
  { name: "Cable Crunches", category: "isolation", primaryMuscles: ["Core"], secondaryMuscles: [], equipment: "cable" },
  { name: "Ab Wheel Rollout", category: "bodyweight", primaryMuscles: ["Core"], secondaryMuscles: ["Shoulders"], equipment: "other", isBodyweight: true },
  { name: "Russian Twist", category: "bodyweight", primaryMuscles: ["Core"], secondaryMuscles: [], equipment: "bodyweight", isBodyweight: true },

  // Traps
  { name: "Barbell Shrugs", category: "isolation", primaryMuscles: ["Traps"], secondaryMuscles: [], equipment: "barbell" },
  { name: "Dumbbell Shrugs", category: "isolation", primaryMuscles: ["Traps"], secondaryMuscles: [], equipment: "dumbbell" },
];

async function main() {
  console.log("Seeding exercises...");

  for (const ex of exercises) {
    await prisma.exercise.create({
      data: {
        name: ex.name,
        category: ex.category,
        primaryMuscles: JSON.stringify(ex.primaryMuscles),
        secondaryMuscles: JSON.stringify(ex.secondaryMuscles),
        equipment: ex.equipment,
        isCustom: false,
        isBodyweight: ex.isBodyweight ?? false,
      },
    });
  }

  console.log(`Seeded ${exercises.length} exercises.`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
