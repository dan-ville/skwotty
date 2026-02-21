# DTO + Service Layer Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Introduce DTO validation + service layer for the workout domain, making route handlers thin orchestrators.

**Architecture:** Input DTOs (Zod schemas) validate request bodies. A workout service owns all Prisma queries and business logic. Output mappers transform Prisma results to API response types. Route handlers become ~5-10 lines: auth, validate, delegate, respond.

**Tech Stack:** Zod (already installed), Prisma, Next.js App Router, TypeScript

---

### Task 1: Create shared API response helpers

**Files:**
- Create: `src/lib/api-helpers.ts`

**Step 1: Create the helpers file**

```ts
import { NextResponse } from "next/server";
import { ZodError } from "zod";

// ── Typed errors for service layer ──

export class NotFoundError extends Error {
  constructor(resource: string) {
    super(`${resource} not found`);
    this.name = "NotFoundError";
  }
}

export class ForbiddenError extends Error {
  constructor(message = "Forbidden") {
    super(message);
    this.name = "ForbiddenError";
  }
}

// ── HTTP response factories ──

export function unauthorized() {
  return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
}

export function validationError(error: ZodError) {
  return NextResponse.json(
    { error: "Validation failed", details: error.flatten().fieldErrors },
    { status: 400 },
  );
}

export function notFound(resource: string) {
  return NextResponse.json(
    { error: `${resource} not found` },
    { status: 404 },
  );
}

export function serverError(context: string, error: unknown) {
  console.error(`${context} error:`, error);
  return NextResponse.json(
    { error: "Internal server error" },
    { status: 500 },
  );
}
```

**Step 2: Verify it compiles**

Run: `npx tsc --noEmit --pretty`
Expected: No errors in `api-helpers.ts`

**Step 3: Commit**

```bash
git add src/lib/api-helpers.ts
git commit -m "feat: add shared API response helpers and typed errors"
```

---

### Task 2: Create workout input DTOs

**Files:**
- Create: `src/lib/dto/workout.dto.ts`

**Context:** These Zod schemas replace the unvalidated `body` destructuring in route handlers. The exercise/set sub-schemas are shared across create and update DTOs.

**Step 1: Create the workout DTO file**

```ts
import { z } from "zod";

// ── Shared sub-schemas ──

const setInputSchema = z.object({
  setNumber: z.number(),
  setType: z.string().default("working"),
  weight: z.number().nullable().optional(),
  reps: z.number().nullable().optional(),
  rpe: z.number().min(1).max(10).nullable().optional(),
  rir: z.number().min(0).max(5).nullable().optional(),
  isBodyweight: z.boolean().optional(),
  distance: z.number().nullable().optional(),
  durationSec: z.number().nullable().optional(),
});

const exerciseInputSchema = z.object({
  exerciseId: z.string(),
  order: z.number(),
  restSeconds: z.number().optional(),
  supersetGroup: z.number().nullable().optional(),
  notes: z.string().optional(),
  sets: z.array(setInputSchema).optional(),
});

// ── Workout DTOs ──

export const createWorkoutDto = z.object({
  name: z.string().optional(),
  description: z.string().optional(),
  sourceWorkoutId: z.string().optional(),
  notes: z.string().optional(),
  bodyweight: z.number().nullable().optional(),
  status: z.enum(["in_progress", "template", "planned"]).optional(),
  exercises: z.array(exerciseInputSchema).optional(),
});

export type CreateWorkoutDto = z.infer<typeof createWorkoutDto>;

export const updateWorkoutDto = z.object({
  name: z.string().optional(),
  description: z.string().optional(),
  status: z.enum(["in_progress", "completed", "template", "planned"]).optional(),
  notes: z.string().optional(),
  bodyweight: z.number().nullable().optional(),
  startedAt: z.string().optional(),
  completedAt: z.string().optional(),
  exercises: z.array(exerciseInputSchema).optional(),
});

export type UpdateWorkoutDto = z.infer<typeof updateWorkoutDto>;

export const listWorkoutsQuery = z.object({
  status: z.string().optional(),
  from: z.string().optional(),
  to: z.string().optional(),
});

export type ListWorkoutsQuery = z.infer<typeof listWorkoutsQuery>;

// ── Sub-resource DTOs ──

export const addExerciseDto = z.object({
  exerciseId: z.string(),
  supersetGroup: z.number().nullable().optional(),
  notes: z.string().optional(),
  sets: z.number().optional(),
  isWarmup: z.boolean().optional(),
});

export type AddExerciseDto = z.infer<typeof addExerciseDto>;

export const updateExerciseDto = z.object({
  order: z.number().optional(),
  supersetGroup: z.number().nullable().optional(),
  notes: z.string().optional(),
  restSeconds: z.number().nullable().optional(),
  weightUnit: z.string().optional(),
});

export type UpdateExerciseDto = z.infer<typeof updateExerciseDto>;

export const reorderExercisesDto = z.object({
  exerciseIds: z.array(z.string()),
});

export type ReorderExercisesDto = z.infer<typeof reorderExercisesDto>;

export const addSetDto = z.object({
  setType: z.string().optional(),
  weight: z.number().nullable().optional(),
  reps: z.number().nullable().optional(),
  rpe: z.number().min(1).max(10).nullable().optional(),
  rir: z.number().min(0).max(5).nullable().optional(),
  isBodyweight: z.boolean().optional(),
  distance: z.number().nullable().optional(),
  durationSec: z.number().nullable().optional(),
});

export type AddSetDto = z.infer<typeof addSetDto>;

export const updateSetDto = z.object({
  setType: z.string().optional(),
  weight: z.number().nullable().optional(),
  reps: z.number().nullable().optional(),
  rpe: z.number().min(1).max(10).nullable().optional(),
  rir: z.number().min(0).max(5).nullable().optional(),
  completed: z.boolean().optional(),
  isBodyweight: z.boolean().optional(),
  distance: z.number().nullable().optional(),
  durationSec: z.number().nullable().optional(),
});

export type UpdateSetDto = z.infer<typeof updateSetDto>;

export const batchUpdateSetsDto = z.object({
  sets: z.array(
    updateSetDto.extend({
      id: z.string(),
      setNumber: z.number().optional(),
    }),
  ),
});

export type BatchUpdateSetsDto = z.infer<typeof batchUpdateSetsDto>;

export const previousSetsQuery = z.object({
  exerciseId: z.string(),
});

export type PreviousSetsQuery = z.infer<typeof previousSetsQuery>;
```

**Step 2: Verify it compiles**

Run: `npx tsc --noEmit --pretty`
Expected: No errors in `workout.dto.ts`

**Step 3: Commit**

```bash
git add src/lib/dto/workout.dto.ts
git commit -m "feat: add Zod input DTOs for workout domain"
```

---

### Task 3: Create workout service — core workout CRUD

**Files:**
- Create: `src/lib/services/workout.service.ts`

**Context:** This extracts the Prisma queries and business logic from the route handlers. The `workoutIncludes` object is currently duplicated across 2 route files — it lives here now.

**Step 1: Create the service file with core CRUD**

```ts
import { prisma } from "@/lib/db";
import { NotFoundError } from "@/lib/api-helpers";
import type {
  CreateWorkoutDto,
  UpdateWorkoutDto,
  ListWorkoutsQuery,
  AddExerciseDto,
  UpdateExerciseDto,
  ReorderExercisesDto,
  AddSetDto,
  UpdateSetDto,
  BatchUpdateSetsDto,
  PreviousSetsQuery,
} from "@/lib/dto/workout.dto";

// ── Shared include shape ──

const workoutIncludes = {
  exercises: {
    include: {
      exercise: true,
      sets: { orderBy: { setNumber: "asc" as const } },
    },
    orderBy: { order: "asc" as const },
  },
};

const workoutExerciseIncludes = {
  exercise: true,
  sets: { orderBy: { setNumber: "asc" as const } },
};

// ── Helper: map exercises to Prisma create input ──

function mapExercisesToCreate(
  exercises: NonNullable<CreateWorkoutDto["exercises"]>,
  opts?: { markCompleted?: boolean },
) {
  return exercises.map((ex, index) => ({
    exercise: { connect: { id: ex.exerciseId } },
    order: ex.order ?? index,
    restSeconds: ex.restSeconds ?? undefined,
    supersetGroup: ex.supersetGroup ?? undefined,
    notes: ex.notes ?? "",
    sets: {
      create: (ex.sets && ex.sets.length > 0
        ? ex.sets
        : [{ setNumber: 1, setType: "working" as const }]
      ).map((s) => ({
        setNumber: s.setNumber,
        setType: s.setType ?? "working",
        weight: s.weight ?? undefined,
        reps: s.reps ?? undefined,
        rpe: s.rpe ?? undefined,
        completed: opts?.markCompleted
          ? (s.weight != null && s.reps != null)
          : false,
      })),
    },
  }));
}

// ── Personal records detection ──

async function checkPersonalRecords(workoutId: string, userId: string) {
  const workout = await prisma.workout.findFirst({
    where: { id: workoutId },
    include: {
      exercises: {
        include: { exercise: true, sets: true },
      },
    },
  });

  if (!workout) return;

  for (const we of workout.exercises) {
    for (const set of we.sets) {
      if (!set.completed || set.weight == null || set.reps == null) continue;

      // Max weight PR
      const existingWeightPR = await prisma.personalRecord.findFirst({
        where: { userId, exerciseId: we.exerciseId, recordType: "max_weight" },
        orderBy: { value: "desc" },
      });

      if (!existingWeightPR || set.weight > existingWeightPR.value) {
        await prisma.personalRecord.create({
          data: {
            recordType: "max_weight",
            value: set.weight,
            achievedAt: new Date(),
            user: { connect: { id: userId } },
            exercise: { connect: { id: we.exerciseId } },
          },
        });
      }

      // Estimated 1RM (Epley formula)
      const estimated1RM =
        set.reps === 1 ? set.weight : set.weight * (1 + set.reps / 30);

      const existing1RMPR = await prisma.personalRecord.findFirst({
        where: { userId, exerciseId: we.exerciseId, recordType: "estimated_1rm" },
        orderBy: { value: "desc" },
      });

      if (!existing1RMPR || estimated1RM > existing1RMPR.value) {
        await prisma.personalRecord.create({
          data: {
            recordType: "estimated_1rm",
            value: estimated1RM,
            achievedAt: new Date(),
            user: { connect: { id: userId } },
            exercise: { connect: { id: we.exerciseId } },
          },
        });
      }

      // Max volume PR
      const volume = set.weight * set.reps;
      const existingVolumePR = await prisma.personalRecord.findFirst({
        where: { userId, exerciseId: we.exerciseId, recordType: "max_volume" },
        orderBy: { value: "desc" },
      });

      if (!existingVolumePR || volume > existingVolumePR.value) {
        await prisma.personalRecord.create({
          data: {
            recordType: "max_volume",
            value: volume,
            achievedAt: new Date(),
            user: { connect: { id: userId } },
            exercise: { connect: { id: we.exerciseId } },
          },
        });
      }
    }
  }
}

// ── Workout CRUD ──

export async function listWorkouts(userId: string, filters: ListWorkoutsQuery) {
  const where: Record<string, unknown> = { userId };

  if (filters.status) {
    where.status = filters.status;
  } else {
    where.status = { not: "template" };
  }

  if (filters.from || filters.to) {
    const startedAt: Record<string, Date> = {};
    if (filters.from) startedAt.gte = new Date(filters.from);
    if (filters.to) startedAt.lte = new Date(filters.to);
    where.startedAt = startedAt;
  }

  const orderBy = filters.status === "template"
    ? { name: "asc" as const }
    : { startedAt: "desc" as const };

  return prisma.workout.findMany({
    where,
    include: workoutIncludes,
    orderBy,
  });
}

export async function getWorkout(userId: string, id: string) {
  const workout = await prisma.workout.findFirst({
    where: { id, userId },
    include: workoutIncludes,
  });

  if (!workout) throw new NotFoundError("Workout");
  return workout;
}

export async function createWorkout(userId: string, input: CreateWorkoutDto) {
  const isTemplate = input.status === "template";
  const isPlanned = input.status === "planned";
  const workoutStatus = isTemplate ? "template" : isPlanned ? "planned" : "in_progress";
  const workoutStartedAt = isTemplate || isPlanned ? undefined : new Date();

  // Path 1: From source workout
  if (input.sourceWorkoutId) {
    const source = await prisma.workout.findFirst({
      where: { id: input.sourceWorkoutId, userId },
      include: workoutIncludes,
    });

    if (!source) throw new NotFoundError("Source workout");

    const workout = await prisma.workout.create({
      data: {
        name: input.name || source.name,
        description: input.description ?? source.description ?? "",
        status: workoutStatus,
        startedAt: workoutStartedAt,
        sourceWorkoutId: input.sourceWorkoutId,
        notes: input.notes || "",
        bodyweight: input.bodyweight ?? undefined,
        user: { connect: { id: userId } },
        exercises: {
          create: source.exercises.map((we) => ({
            exercise: { connect: { id: we.exerciseId } },
            order: we.order,
            supersetGroup: we.supersetGroup,
            notes: we.notes,
            restSeconds: we.restSeconds,
            sets: {
              create: we.sets.map((ws) => ({
                setNumber: ws.setNumber,
                setType: ws.setType,
                weight: ws.weight ?? undefined,
                completed: false,
                isBodyweight: ws.isBodyweight,
              })),
            },
          })),
        },
      },
      include: workoutIncludes,
    });

    await prisma.workout.update({
      where: { id: input.sourceWorkoutId },
      data: { lastUsedAt: new Date() },
    });

    return workout;
  }

  // Path 2: With exercises array
  if (input.exercises && input.exercises.length > 0) {
    return prisma.workout.create({
      data: {
        name: input.name || (isTemplate ? "New Template" : "Workout"),
        description: input.description || "",
        status: workoutStatus,
        startedAt: workoutStartedAt,
        notes: input.notes || "",
        bodyweight: input.bodyweight ?? undefined,
        user: { connect: { id: userId } },
        exercises: { create: mapExercisesToCreate(input.exercises) },
      },
      include: workoutIncludes,
    });
  }

  // Path 3: Empty workout
  return prisma.workout.create({
    data: {
      name: input.name || "Workout",
      description: input.description || "",
      status: workoutStatus,
      startedAt: workoutStartedAt,
      notes: input.notes || "",
      bodyweight: input.bodyweight ?? undefined,
      user: { connect: { id: userId } },
    },
    include: workoutIncludes,
  });
}

export async function updateWorkout(
  userId: string,
  id: string,
  input: UpdateWorkoutDto,
) {
  const existing = await prisma.workout.findFirst({
    where: { id, userId },
  });

  if (!existing) throw new NotFoundError("Workout");

  const updateData: Record<string, unknown> = {};
  if (input.name !== undefined) updateData.name = input.name;
  if (input.description !== undefined) updateData.description = input.description;
  if (input.notes !== undefined) updateData.notes = input.notes;
  if (input.bodyweight !== undefined) updateData.bodyweight = input.bodyweight;

  const isLogCompletion =
    input.exercises !== undefined &&
    input.status === "completed" &&
    existing.status === "planned";

  // Batch exercises update (template/planned mode)
  if (
    input.exercises !== undefined &&
    (existing.status === "template" || existing.status === "planned")
  ) {
    await prisma.workoutExercise.deleteMany({ where: { workoutId: id } });
    updateData.exercises = {
      create: mapExercisesToCreate(input.exercises, {
        markCompleted: isLogCompletion,
      }),
    };
  }

  // Status transitions
  if (input.status === "in_progress" && existing.status === "planned") {
    updateData.status = "in_progress";
    updateData.startedAt = new Date();
  } else if (input.status === "completed" && existing.status !== "completed") {
    updateData.status = "completed";
    updateData.completedAt = input.completedAt
      ? new Date(input.completedAt)
      : new Date();

    if (input.startedAt) {
      updateData.startedAt = new Date(input.startedAt);
    }

    const effectiveStartedAt = input.startedAt
      ? new Date(input.startedAt)
      : existing.startedAt;
    const effectiveCompletedAt = input.completedAt
      ? new Date(input.completedAt)
      : new Date();
    if (effectiveStartedAt) {
      updateData.durationSec = Math.floor(
        (effectiveCompletedAt.getTime() -
          new Date(effectiveStartedAt).getTime()) /
          1000,
      );
    }

    if (!isLogCompletion) {
      await checkPersonalRecords(id, userId);
    }
  } else if (input.status !== undefined) {
    updateData.status = input.status;
  }

  const workout = await prisma.workout.update({
    where: { id },
    data: updateData,
    include: workoutIncludes,
  });

  if (isLogCompletion) {
    await checkPersonalRecords(id, userId);
  }

  return workout;
}

export async function deleteWorkout(userId: string, id: string) {
  const existing = await prisma.workout.findFirst({
    where: { id, userId },
  });

  if (!existing) throw new NotFoundError("Workout");

  await prisma.workout.delete({ where: { id } });
}

// ── Exercise sub-resource operations ──

export async function addExercise(
  userId: string,
  workoutId: string,
  input: AddExerciseDto,
) {
  const workout = await prisma.workout.findFirst({
    where: { id: workoutId, userId },
    include: { exercises: true },
  });

  if (!workout) throw new NotFoundError("Workout");

  const exercise = await prisma.exercise.findFirst({
    where: {
      id: input.exerciseId,
      OR: [{ userId: null }, { userId }],
    },
  });

  if (!exercise) throw new NotFoundError("Exercise");

  const maxOrder = workout.exercises.reduce(
    (max, e) => Math.max(max, e.order),
    -1,
  );

  const numSets = input.sets || 3;

  return prisma.workoutExercise.create({
    data: {
      workout: { connect: { id: workoutId } },
      exercise: { connect: { id: input.exerciseId } },
      order: maxOrder + 1,
      supersetGroup: input.supersetGroup ?? undefined,
      notes: input.notes || "",
      isWarmup: input.isWarmup ?? false,
      sets: {
        create: Array.from({ length: numSets }, (_, i) => ({
          setNumber: i + 1,
          setType: "working",
          completed: false,
          isBodyweight: exercise.isBodyweight,
        })),
      },
    },
    include: workoutExerciseIncludes,
  });
}

export async function updateExercise(
  userId: string,
  workoutId: string,
  exerciseId: string,
  input: UpdateExerciseDto,
) {
  const workout = await prisma.workout.findFirst({
    where: { id: workoutId, userId },
  });

  if (!workout) throw new NotFoundError("Workout");

  const workoutExercise = await prisma.workoutExercise.findFirst({
    where: { id: exerciseId, workoutId },
  });

  if (!workoutExercise) throw new NotFoundError("Workout exercise");

  const updateData: Record<string, unknown> = {};
  if (input.order !== undefined) updateData.order = input.order;
  if (input.supersetGroup !== undefined) updateData.supersetGroup = input.supersetGroup;
  if (input.notes !== undefined) updateData.notes = input.notes;
  if (input.restSeconds !== undefined) updateData.restSeconds = input.restSeconds;
  if (input.weightUnit !== undefined) updateData.weightUnit = input.weightUnit;

  return prisma.workoutExercise.update({
    where: { id: exerciseId },
    data: updateData,
    include: workoutExerciseIncludes,
  });
}

export async function deleteExercise(
  userId: string,
  workoutId: string,
  exerciseId: string,
) {
  const workout = await prisma.workout.findFirst({
    where: { id: workoutId, userId },
  });

  if (!workout) throw new NotFoundError("Workout");

  const workoutExercise = await prisma.workoutExercise.findFirst({
    where: { id: exerciseId, workoutId },
  });

  if (!workoutExercise) throw new NotFoundError("Workout exercise");

  await prisma.workoutExercise.delete({ where: { id: exerciseId } });
}

export async function reorderExercises(
  userId: string,
  workoutId: string,
  input: ReorderExercisesDto,
) {
  const workout = await prisma.workout.findFirst({
    where: { id: workoutId, userId },
  });

  if (!workout) throw new NotFoundError("Workout");

  await prisma.$transaction(
    input.exerciseIds.map((exerciseId, index) =>
      prisma.workoutExercise.update({
        where: { id: exerciseId },
        data: { order: index },
      }),
    ),
  );
}

// ── Set sub-resource operations ──

async function verifyWorkoutExercise(
  userId: string,
  workoutId: string,
  exerciseId: string,
) {
  const workout = await prisma.workout.findFirst({
    where: { id: workoutId, userId },
  });

  if (!workout) throw new NotFoundError("Workout");

  const workoutExercise = await prisma.workoutExercise.findFirst({
    where: { id: exerciseId, workoutId },
    include: { sets: true },
  });

  if (!workoutExercise) throw new NotFoundError("Workout exercise");

  return workoutExercise;
}

export async function addSet(
  userId: string,
  workoutId: string,
  exerciseId: string,
  input: AddSetDto,
) {
  const workoutExercise = await verifyWorkoutExercise(userId, workoutId, exerciseId);

  const maxSetNumber = workoutExercise.sets.reduce(
    (max, s) => Math.max(max, s.setNumber),
    0,
  );

  return prisma.workoutSet.create({
    data: {
      workoutExerciseId: exerciseId,
      setNumber: maxSetNumber + 1,
      setType: input.setType || "working",
      weight: input.weight ?? null,
      reps: input.reps ?? null,
      rpe: input.rpe ?? null,
      rir: input.rir ?? null,
      completed: false,
      isBodyweight: input.isBodyweight ?? false,
      distance: input.distance ?? null,
      durationSec: input.durationSec ?? null,
    },
  });
}

export async function updateSet(
  userId: string,
  workoutId: string,
  exerciseId: string,
  setId: string,
  input: UpdateSetDto,
) {
  await verifyWorkoutExercise(userId, workoutId, exerciseId);

  const existingSet = await prisma.workoutSet.findFirst({
    where: { id: setId, workoutExerciseId: exerciseId },
  });

  if (!existingSet) throw new NotFoundError("Set");

  const updateData: Record<string, unknown> = {};
  if (input.setType !== undefined) updateData.setType = input.setType;
  if (input.weight !== undefined) updateData.weight = input.weight;
  if (input.reps !== undefined) updateData.reps = input.reps;
  if (input.rpe !== undefined) updateData.rpe = input.rpe;
  if (input.rir !== undefined) updateData.rir = input.rir;
  if (input.isBodyweight !== undefined) updateData.isBodyweight = input.isBodyweight;
  if (input.distance !== undefined) updateData.distance = input.distance;
  if (input.durationSec !== undefined) updateData.durationSec = input.durationSec;

  if (input.completed !== undefined) {
    updateData.completed = input.completed;
    updateData.completedAt = input.completed ? new Date() : null;
  }

  return prisma.workoutSet.update({
    where: { id: setId },
    data: updateData,
  });
}

export async function batchUpdateSets(
  userId: string,
  workoutId: string,
  exerciseId: string,
  input: BatchUpdateSetsDto,
) {
  await verifyWorkoutExercise(userId, workoutId, exerciseId);

  return Promise.all(
    input.sets.map((set) =>
      prisma.workoutSet.update({
        where: { id: set.id },
        data: {
          ...(set.setNumber !== undefined && { setNumber: set.setNumber }),
          ...(set.setType !== undefined && { setType: set.setType }),
          ...(set.weight !== undefined && { weight: set.weight }),
          ...(set.reps !== undefined && { reps: set.reps }),
          ...(set.rpe !== undefined && { rpe: set.rpe }),
          ...(set.rir !== undefined && { rir: set.rir }),
          ...(set.completed !== undefined && {
            completed: set.completed,
            ...(set.completed && { completedAt: new Date() }),
          }),
          ...(set.isBodyweight !== undefined && { isBodyweight: set.isBodyweight }),
          ...(set.distance !== undefined && { distance: set.distance }),
          ...(set.durationSec !== undefined && { durationSec: set.durationSec }),
        },
      }),
    ),
  );
}

export async function deleteSet(
  userId: string,
  workoutId: string,
  exerciseId: string,
  setId: string,
) {
  await verifyWorkoutExercise(userId, workoutId, exerciseId);

  const existingSet = await prisma.workoutSet.findFirst({
    where: { id: setId, workoutExerciseId: exerciseId },
  });

  if (!existingSet) throw new NotFoundError("Set");

  await prisma.workoutSet.delete({ where: { id: setId } });
}

// ── Previous workout data ──

export async function getPreviousSets(userId: string, query: PreviousSetsQuery) {
  const previousWorkoutExercise = await prisma.workoutExercise.findFirst({
    where: {
      exerciseId: query.exerciseId,
      workout: { userId, status: "completed" },
    },
    orderBy: { workout: { completedAt: "desc" } },
    include: { sets: { orderBy: { setNumber: "asc" } } },
  });

  if (!previousWorkoutExercise) return [];

  return previousWorkoutExercise.sets.map((s) => ({
    setNumber: s.setNumber,
    weight: s.weight,
    reps: s.reps,
    rpe: s.rpe,
  }));
}
```

**Step 2: Verify it compiles**

Run: `npx tsc --noEmit --pretty`
Expected: No errors

**Step 3: Commit**

```bash
git add src/lib/services/workout.service.ts
git commit -m "feat: add workout service with all CRUD and business logic"
```

---

### Task 4: Refactor `/api/workouts/route.ts` (GET + POST)

**Files:**
- Modify: `src/app/api/workouts/route.ts`

**Step 1: Replace route with thin handlers**

Replace the entire contents of `src/app/api/workouts/route.ts` with:

```ts
import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { unauthorized, validationError, notFound, serverError, NotFoundError } from "@/lib/api-helpers";
import { createWorkoutDto, listWorkoutsQuery } from "@/lib/dto/workout.dto";
import * as workoutService from "@/lib/services/workout.service";

export async function GET(req: NextRequest) {
  const session = await auth();
  if (!session?.user?.id) return unauthorized();

  const { searchParams } = new URL(req.url);
  const parsed = listWorkoutsQuery.safeParse({
    status: searchParams.get("status") ?? undefined,
    from: searchParams.get("from") ?? undefined,
    to: searchParams.get("to") ?? undefined,
  });
  if (!parsed.success) return validationError(parsed.error);

  try {
    const workouts = await workoutService.listWorkouts(session.user.id, parsed.data);
    return NextResponse.json(workouts);
  } catch (error) {
    return serverError("GET /api/workouts", error);
  }
}

export async function POST(req: NextRequest) {
  const session = await auth();
  if (!session?.user?.id) return unauthorized();

  const body = await req.json();
  const parsed = createWorkoutDto.safeParse(body);
  if (!parsed.success) return validationError(parsed.error);

  try {
    const workout = await workoutService.createWorkout(session.user.id, parsed.data);
    return NextResponse.json(workout, { status: 201 });
  } catch (error) {
    if (error instanceof NotFoundError) return notFound("Source workout");
    return serverError("POST /api/workouts", error);
  }
}
```

**Step 2: Verify it compiles**

Run: `npx tsc --noEmit --pretty`
Expected: No errors

**Step 3: Verify app starts**

Run: `npm run dev` (check for no startup errors, test a GET/POST if possible)

**Step 4: Commit**

```bash
git add src/app/api/workouts/route.ts
git commit -m "refactor: thin out /api/workouts route with service + DTOs"
```

---

### Task 5: Refactor `/api/workouts/[id]/route.ts` (GET + PUT + DELETE)

**Files:**
- Modify: `src/app/api/workouts/[id]/route.ts`

**Step 1: Replace route with thin handlers**

Replace the entire contents of `src/app/api/workouts/[id]/route.ts` with:

```ts
import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { unauthorized, validationError, notFound, serverError, NotFoundError } from "@/lib/api-helpers";
import { updateWorkoutDto } from "@/lib/dto/workout.dto";
import * as workoutService from "@/lib/services/workout.service";

type RouteParams = { params: Promise<{ id: string }> };

export async function GET(req: NextRequest, { params }: RouteParams) {
  const session = await auth();
  if (!session?.user?.id) return unauthorized();

  try {
    const { id } = await params;
    const workout = await workoutService.getWorkout(session.user.id, id);
    return NextResponse.json(workout);
  } catch (error) {
    if (error instanceof NotFoundError) return notFound("Workout");
    return serverError("GET /api/workouts/[id]", error);
  }
}

export async function PUT(req: NextRequest, { params }: RouteParams) {
  const session = await auth();
  if (!session?.user?.id) return unauthorized();

  const body = await req.json();
  const parsed = updateWorkoutDto.safeParse(body);
  if (!parsed.success) return validationError(parsed.error);

  try {
    const { id } = await params;
    const workout = await workoutService.updateWorkout(session.user.id, id, parsed.data);
    return NextResponse.json(workout);
  } catch (error) {
    if (error instanceof NotFoundError) return notFound("Workout");
    return serverError("PUT /api/workouts/[id]", error);
  }
}

export async function DELETE(req: NextRequest, { params }: RouteParams) {
  const session = await auth();
  if (!session?.user?.id) return unauthorized();

  try {
    const { id } = await params;
    await workoutService.deleteWorkout(session.user.id, id);
    return NextResponse.json({ message: "Workout deleted" });
  } catch (error) {
    if (error instanceof NotFoundError) return notFound("Workout");
    return serverError("DELETE /api/workouts/[id]", error);
  }
}
```

**Step 2: Verify it compiles**

Run: `npx tsc --noEmit --pretty`

**Step 3: Commit**

```bash
git add src/app/api/workouts/\\[id\\]/route.ts
git commit -m "refactor: thin out /api/workouts/[id] route with service + DTOs"
```

---

### Task 6: Refactor `/api/workouts/previous/route.ts`

**Files:**
- Modify: `src/app/api/workouts/previous/route.ts`

**Step 1: Replace route**

```ts
import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { unauthorized, validationError, serverError } from "@/lib/api-helpers";
import { previousSetsQuery } from "@/lib/dto/workout.dto";
import * as workoutService from "@/lib/services/workout.service";

export async function GET(req: NextRequest) {
  const session = await auth();
  if (!session?.user?.id) return unauthorized();

  const parsed = previousSetsQuery.safeParse({
    exerciseId: req.nextUrl.searchParams.get("exerciseId") ?? undefined,
  });
  if (!parsed.success) return validationError(parsed.error);

  try {
    const sets = await workoutService.getPreviousSets(session.user.id, parsed.data);
    return NextResponse.json(sets);
  } catch (error) {
    return serverError("GET /api/workouts/previous", error);
  }
}
```

**Step 2: Commit**

```bash
git add src/app/api/workouts/previous/route.ts
git commit -m "refactor: thin out /api/workouts/previous route"
```

---

### Task 7: Refactor `/api/workouts/[id]/exercises/route.ts` (POST)

**Files:**
- Modify: `src/app/api/workouts/[id]/exercises/route.ts`

**Step 1: Replace route**

```ts
import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { unauthorized, validationError, notFound, serverError, NotFoundError } from "@/lib/api-helpers";
import { addExerciseDto } from "@/lib/dto/workout.dto";
import * as workoutService from "@/lib/services/workout.service";

type RouteParams = { params: Promise<{ id: string }> };

export async function POST(req: NextRequest, { params }: RouteParams) {
  const session = await auth();
  if (!session?.user?.id) return unauthorized();

  const body = await req.json();
  const parsed = addExerciseDto.safeParse(body);
  if (!parsed.success) return validationError(parsed.error);

  try {
    const { id: workoutId } = await params;
    const exercise = await workoutService.addExercise(session.user.id, workoutId, parsed.data);
    return NextResponse.json(exercise, { status: 201 });
  } catch (error) {
    if (error instanceof NotFoundError) return notFound(error.message.replace(" not found", ""));
    return serverError("POST /api/workouts/[id]/exercises", error);
  }
}
```

**Step 2: Commit**

```bash
git add src/app/api/workouts/\\[id\\]/exercises/route.ts
git commit -m "refactor: thin out /api/workouts/[id]/exercises route"
```

---

### Task 8: Refactor `/api/workouts/[id]/exercises/[exerciseId]/route.ts` (PUT + DELETE)

**Files:**
- Modify: `src/app/api/workouts/[id]/exercises/[exerciseId]/route.ts`

**Step 1: Replace route**

```ts
import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { unauthorized, validationError, notFound, serverError, NotFoundError } from "@/lib/api-helpers";
import { updateExerciseDto } from "@/lib/dto/workout.dto";
import * as workoutService from "@/lib/services/workout.service";

type RouteParams = { params: Promise<{ id: string; exerciseId: string }> };

export async function PUT(req: NextRequest, { params }: RouteParams) {
  const session = await auth();
  if (!session?.user?.id) return unauthorized();

  const body = await req.json();
  const parsed = updateExerciseDto.safeParse(body);
  if (!parsed.success) return validationError(parsed.error);

  try {
    const { id: workoutId, exerciseId } = await params;
    const exercise = await workoutService.updateExercise(
      session.user.id, workoutId, exerciseId, parsed.data,
    );
    return NextResponse.json(exercise);
  } catch (error) {
    if (error instanceof NotFoundError) return notFound(error.message.replace(" not found", ""));
    return serverError("PUT /api/workouts/[id]/exercises/[exerciseId]", error);
  }
}

export async function DELETE(req: NextRequest, { params }: RouteParams) {
  const session = await auth();
  if (!session?.user?.id) return unauthorized();

  try {
    const { id: workoutId, exerciseId } = await params;
    await workoutService.deleteExercise(session.user.id, workoutId, exerciseId);
    return NextResponse.json({ message: "Exercise removed from workout" });
  } catch (error) {
    if (error instanceof NotFoundError) return notFound(error.message.replace(" not found", ""));
    return serverError("DELETE /api/workouts/[id]/exercises/[exerciseId]", error);
  }
}
```

**Step 2: Commit**

```bash
git add src/app/api/workouts/\\[id\\]/exercises/\\[exerciseId\\]/route.ts
git commit -m "refactor: thin out /api/workouts/[id]/exercises/[exerciseId] route"
```

---

### Task 9: Refactor `/api/workouts/[id]/exercises/reorder/route.ts`

**Files:**
- Modify: `src/app/api/workouts/[id]/exercises/reorder/route.ts`

**Step 1: Replace route**

```ts
import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { unauthorized, validationError, notFound, serverError, NotFoundError } from "@/lib/api-helpers";
import { reorderExercisesDto } from "@/lib/dto/workout.dto";
import * as workoutService from "@/lib/services/workout.service";

type RouteParams = { params: Promise<{ id: string }> };

export async function PUT(req: NextRequest, { params }: RouteParams) {
  const session = await auth();
  if (!session?.user?.id) return unauthorized();

  const body = await req.json();
  const parsed = reorderExercisesDto.safeParse(body);
  if (!parsed.success) return validationError(parsed.error);

  try {
    const { id } = await params;
    await workoutService.reorderExercises(session.user.id, id, parsed.data);
    return NextResponse.json({ success: true });
  } catch (error) {
    if (error instanceof NotFoundError) return notFound("Workout");
    return serverError("PUT /api/workouts/[id]/exercises/reorder", error);
  }
}
```

**Step 2: Commit**

```bash
git add src/app/api/workouts/\\[id\\]/exercises/reorder/route.ts
git commit -m "refactor: thin out /api/workouts/[id]/exercises/reorder route"
```

---

### Task 10: Refactor `/api/workouts/[id]/exercises/[exerciseId]/sets/route.ts` (POST + PUT)

**Files:**
- Modify: `src/app/api/workouts/[id]/exercises/[exerciseId]/sets/route.ts`

**Step 1: Replace route**

```ts
import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { unauthorized, validationError, notFound, serverError, NotFoundError } from "@/lib/api-helpers";
import { addSetDto, batchUpdateSetsDto } from "@/lib/dto/workout.dto";
import * as workoutService from "@/lib/services/workout.service";

type RouteParams = { params: Promise<{ id: string; exerciseId: string }> };

export async function POST(req: NextRequest, { params }: RouteParams) {
  const session = await auth();
  if (!session?.user?.id) return unauthorized();

  const body = await req.json();
  const parsed = addSetDto.safeParse(body);
  if (!parsed.success) return validationError(parsed.error);

  try {
    const { id: workoutId, exerciseId } = await params;
    const set = await workoutService.addSet(
      session.user.id, workoutId, exerciseId, parsed.data,
    );
    return NextResponse.json(set, { status: 201 });
  } catch (error) {
    if (error instanceof NotFoundError) return notFound(error.message.replace(" not found", ""));
    return serverError("POST /api/workouts/[id]/exercises/[exerciseId]/sets", error);
  }
}

export async function PUT(req: NextRequest, { params }: RouteParams) {
  const session = await auth();
  if (!session?.user?.id) return unauthorized();

  const body = await req.json();
  const parsed = batchUpdateSetsDto.safeParse(body);
  if (!parsed.success) return validationError(parsed.error);

  try {
    const { id: workoutId, exerciseId } = await params;
    const sets = await workoutService.batchUpdateSets(
      session.user.id, workoutId, exerciseId, parsed.data,
    );
    return NextResponse.json(sets);
  } catch (error) {
    if (error instanceof NotFoundError) return notFound(error.message.replace(" not found", ""));
    return serverError("PUT /api/workouts/[id]/exercises/[exerciseId]/sets", error);
  }
}
```

**Step 2: Commit**

```bash
git add src/app/api/workouts/\\[id\\]/exercises/\\[exerciseId\\]/sets/route.ts
git commit -m "refactor: thin out /api/workouts/[id]/exercises/[exerciseId]/sets route"
```

---

### Task 11: Refactor `/api/workouts/[id]/exercises/[exerciseId]/sets/[setId]/route.ts` (PUT + DELETE)

**Files:**
- Modify: `src/app/api/workouts/[id]/exercises/[exerciseId]/sets/[setId]/route.ts`

**Step 1: Replace route**

```ts
import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { unauthorized, validationError, notFound, serverError, NotFoundError } from "@/lib/api-helpers";
import { updateSetDto } from "@/lib/dto/workout.dto";
import * as workoutService from "@/lib/services/workout.service";

type RouteParams = {
  params: Promise<{ id: string; exerciseId: string; setId: string }>;
};

export async function PUT(req: NextRequest, { params }: RouteParams) {
  const session = await auth();
  if (!session?.user?.id) return unauthorized();

  const body = await req.json();
  const parsed = updateSetDto.safeParse(body);
  if (!parsed.success) return validationError(parsed.error);

  try {
    const { id: workoutId, exerciseId, setId } = await params;
    const set = await workoutService.updateSet(
      session.user.id, workoutId, exerciseId, setId, parsed.data,
    );
    return NextResponse.json(set);
  } catch (error) {
    if (error instanceof NotFoundError) return notFound(error.message.replace(" not found", ""));
    return serverError("PUT /api/workouts/[id]/exercises/[exerciseId]/sets/[setId]", error);
  }
}

export async function DELETE(req: NextRequest, { params }: RouteParams) {
  const session = await auth();
  if (!session?.user?.id) return unauthorized();

  try {
    const { id: workoutId, exerciseId, setId } = await params;
    await workoutService.deleteSet(session.user.id, workoutId, exerciseId, setId);
    return NextResponse.json({ message: "Set deleted" });
  } catch (error) {
    if (error instanceof NotFoundError) return notFound(error.message.replace(" not found", ""));
    return serverError("DELETE /api/workouts/[id]/exercises/[exerciseId]/sets/[setId]", error);
  }
}
```

**Step 2: Commit**

```bash
git add src/app/api/workouts/\\[id\\]/exercises/\\[exerciseId\\]/sets/\\[setId\\]/route.ts
git commit -m "refactor: thin out /api/workouts/[id]/exercises/[exerciseId]/sets/[setId] route"
```

---

### Task 12: Final verification

**Step 1: Full type check**

Run: `npx tsc --noEmit --pretty`
Expected: No errors

**Step 2: Build check**

Run: `npm run build`
Expected: Build succeeds

**Step 3: Manual smoke test**

Run: `npm run dev`
Test: Create a workout, add exercises, complete sets, complete workout — verify the full lifecycle works.

**Step 4: Squash commit (optional)**

If all tasks were committed individually, you may want to keep them as-is for clear history, or squash into a single commit. User preference.
