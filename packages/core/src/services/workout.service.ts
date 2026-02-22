import { NotFoundError } from "../errors";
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
} from "../dto/workout.dto";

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

export function createWorkoutService(db: any) {
  // ── Personal records detection ──

  async function checkPersonalRecords(workoutId: string, userId: string) {
    const workout = await db.workout.findFirst({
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
        const existingWeightPR = await db.personalRecord.findFirst({
          where: { userId, exerciseId: we.exerciseId, recordType: "max_weight" },
          orderBy: { value: "desc" },
        });

        if (!existingWeightPR || set.weight > existingWeightPR.value) {
          await db.personalRecord.create({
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

        const existing1RMPR = await db.personalRecord.findFirst({
          where: { userId, exerciseId: we.exerciseId, recordType: "estimated_1rm" },
          orderBy: { value: "desc" },
        });

        if (!existing1RMPR || estimated1RM > existing1RMPR.value) {
          await db.personalRecord.create({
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
        const existingVolumePR = await db.personalRecord.findFirst({
          where: { userId, exerciseId: we.exerciseId, recordType: "max_volume" },
          orderBy: { value: "desc" },
        });

        if (!existingVolumePR || volume > existingVolumePR.value) {
          await db.personalRecord.create({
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

  // ── Verify ownership helper ──

  async function verifyWorkoutOwnership(
    userId: string,
    workoutId: string,
    exerciseId: string,
  ) {
    const workout = await db.workout.findFirst({
      where: { id: workoutId, userId },
    });

    if (!workout) throw new NotFoundError("Workout");

    const workoutExercise = await db.workoutExercise.findFirst({
      where: { id: exerciseId, workoutId },
    });

    if (!workoutExercise) throw new NotFoundError("Workout exercise");

    return workoutExercise;
  }

  return {
    // ── Workout CRUD ──

    async list(userId: string, filters: ListWorkoutsQuery) {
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

      return db.workout.findMany({
        where,
        include: workoutIncludes,
        orderBy,
      });
    },

    async getById(userId: string, id: string) {
      const workout = await db.workout.findFirst({
        where: { id, userId },
        include: workoutIncludes,
      });

      if (!workout) throw new NotFoundError("Workout");
      return workout;
    },

    async create(userId: string, input: CreateWorkoutDto) {
      const isTemplate = input.status === "template";
      const isPlanned = input.status === "planned";
      const workoutStatus = isTemplate ? "template" : isPlanned ? "planned" : "in_progress";
      const workoutStartedAt = isTemplate || isPlanned ? undefined : new Date();

      // Path 1: From source workout
      if (input.sourceWorkoutId) {
        const source = await db.workout.findFirst({
          where: { id: input.sourceWorkoutId, userId },
          include: workoutIncludes,
        });

        if (!source) throw new NotFoundError("Source workout");

        const workout = await db.workout.create({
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
              create: source.exercises.map((we: any) => ({
                exercise: { connect: { id: we.exerciseId } },
                order: we.order,
                supersetGroup: we.supersetGroup,
                notes: we.notes,
                restSeconds: we.restSeconds,
                sets: {
                  create: we.sets.map((ws: any) => ({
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

        await db.workout.update({
          where: { id: input.sourceWorkoutId },
          data: { lastUsedAt: new Date() },
        });

        return workout;
      }

      // Path 2: With exercises array
      if (input.exercises && input.exercises.length > 0) {
        return db.workout.create({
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
      return db.workout.create({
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
    },

    async update(
      userId: string,
      id: string,
      input: UpdateWorkoutDto,
    ) {
      const existing = await db.workout.findFirst({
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
        await db.workoutExercise.deleteMany({ where: { workoutId: id } });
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

      const workout = await db.workout.update({
        where: { id },
        data: updateData,
        include: workoutIncludes,
      });

      if (isLogCompletion) {
        await checkPersonalRecords(id, userId);
      }

      return workout;
    },

    async delete(userId: string, id: string) {
      const existing = await db.workout.findFirst({
        where: { id, userId },
      });

      if (!existing) throw new NotFoundError("Workout");

      await db.workout.delete({ where: { id } });
    },

    // ── Exercise sub-resource operations ──

    async addExercise(
      userId: string,
      workoutId: string,
      input: AddExerciseDto,
    ) {
      const workout = await db.workout.findFirst({
        where: { id: workoutId, userId },
        include: { exercises: true },
      });

      if (!workout) throw new NotFoundError("Workout");

      const exercise = await db.exercise.findFirst({
        where: {
          id: input.exerciseId,
          OR: [{ userId: null }, { userId }],
        },
      });

      if (!exercise) throw new NotFoundError("Exercise");

      const maxOrder = workout.exercises.reduce(
        (max: number, e: any) => Math.max(max, e.order),
        -1,
      );

      const numSets = input.sets || 3;

      return db.workoutExercise.create({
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
    },

    async updateExercise(
      userId: string,
      workoutId: string,
      exerciseId: string,
      input: UpdateExerciseDto,
    ) {
      const workout = await db.workout.findFirst({
        where: { id: workoutId, userId },
      });

      if (!workout) throw new NotFoundError("Workout");

      const workoutExercise = await db.workoutExercise.findFirst({
        where: { id: exerciseId, workoutId },
      });

      if (!workoutExercise) throw new NotFoundError("Workout exercise");

      const updateData: Record<string, unknown> = {};
      if (input.order !== undefined) updateData.order = input.order;
      if (input.supersetGroup !== undefined) updateData.supersetGroup = input.supersetGroup;
      if (input.notes !== undefined) updateData.notes = input.notes;
      if (input.restSeconds !== undefined) updateData.restSeconds = input.restSeconds;
      if (input.weightUnit !== undefined) updateData.weightUnit = input.weightUnit;

      return db.workoutExercise.update({
        where: { id: exerciseId },
        data: updateData,
        include: workoutExerciseIncludes,
      });
    },

    async deleteExercise(
      userId: string,
      workoutId: string,
      exerciseId: string,
    ) {
      const workout = await db.workout.findFirst({
        where: { id: workoutId, userId },
      });

      if (!workout) throw new NotFoundError("Workout");

      const workoutExercise = await db.workoutExercise.findFirst({
        where: { id: exerciseId, workoutId },
      });

      if (!workoutExercise) throw new NotFoundError("Workout exercise");

      await db.workoutExercise.delete({ where: { id: exerciseId } });
    },

    async reorderExercises(
      userId: string,
      workoutId: string,
      input: ReorderExercisesDto,
    ) {
      const workout = await db.workout.findFirst({
        where: { id: workoutId, userId },
      });

      if (!workout) throw new NotFoundError("Workout");

      await db.$transaction(
        input.exerciseIds.map((exerciseId: string, index: number) =>
          db.workoutExercise.update({
            where: { id: exerciseId },
            data: { order: index },
          }),
        ),
      );
    },

    // ── Set sub-resource operations ──

    async addSet(
      userId: string,
      workoutId: string,
      exerciseId: string,
      input: AddSetDto,
    ) {
      const workout = await db.workout.findFirst({
        where: { id: workoutId, userId },
      });
      if (!workout) throw new NotFoundError("Workout");

      const workoutExercise = await db.workoutExercise.findFirst({
        where: { id: exerciseId, workoutId },
        include: { sets: true },
      });
      if (!workoutExercise) throw new NotFoundError("Workout exercise");

      const maxSetNumber = workoutExercise.sets.reduce(
        (max: number, s: any) => Math.max(max, s.setNumber),
        0,
      );

      return db.workoutSet.create({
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
    },

    async updateSet(
      userId: string,
      workoutId: string,
      exerciseId: string,
      setId: string,
      input: UpdateSetDto,
    ) {
      await verifyWorkoutOwnership(userId, workoutId, exerciseId);

      const existingSet = await db.workoutSet.findFirst({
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

      return db.workoutSet.update({
        where: { id: setId },
        data: updateData,
      });
    },

    async batchUpdateSets(
      userId: string,
      workoutId: string,
      exerciseId: string,
      input: BatchUpdateSetsDto,
    ) {
      await verifyWorkoutOwnership(userId, workoutId, exerciseId);

      return Promise.all(
        input.sets.map((set) =>
          db.workoutSet.update({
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
    },

    async deleteSet(
      userId: string,
      workoutId: string,
      exerciseId: string,
      setId: string,
    ) {
      await verifyWorkoutOwnership(userId, workoutId, exerciseId);

      const existingSet = await db.workoutSet.findFirst({
        where: { id: setId, workoutExerciseId: exerciseId },
      });

      if (!existingSet) throw new NotFoundError("Set");

      await db.workoutSet.delete({ where: { id: setId } });
    },

    // ── Previous workout data ──

    async getPreviousSets(userId: string, query: PreviousSetsQuery) {
      const previousWorkoutExercise = await db.workoutExercise.findFirst({
        where: {
          exerciseId: query.exerciseId,
          workout: { userId, status: "completed" },
        },
        orderBy: { workout: { completedAt: "desc" } },
        include: { sets: { orderBy: { setNumber: "asc" } } },
      });

      if (!previousWorkoutExercise) return [];

      return previousWorkoutExercise.sets.map((s: any) => ({
        setNumber: s.setNumber,
        weight: s.weight,
        reps: s.reps,
        rpe: s.rpe,
      }));
    },
  };
}
