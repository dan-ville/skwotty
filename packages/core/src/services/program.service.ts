import { NotFoundError, ForbiddenError } from "../errors";
import type { CreateProgramDto, UpdateProgramDto, StartWorkoutDto } from "../dto/program.dto";

const programIncludes = {
  coach: { select: { id: true, name: true, email: true } },
  client: { select: { id: true, name: true, email: true } },
  workouts: {
    include: {
      linkedWorkouts: {
        select: { id: true, status: true, startedAt: true },
        orderBy: { startedAt: "desc" as const },
      },
    },
    orderBy: [
      { weekNumber: "asc" as const },
      { dayOfWeek: "asc" as const },
      { order: "asc" as const },
    ],
  },
};

export function createProgramService(db: any) {
  async function enrichWorkoutsWithSource(
    workouts: { sourceWorkoutId: string | null; [key: string]: unknown }[],
  ) {
    return Promise.all(
      workouts.map(async (pw) => {
        if (pw.sourceWorkoutId) {
          const sourceWorkout = await db.workout.findFirst({
            where: { id: pw.sourceWorkoutId as string },
            select: {
              id: true,
              name: true,
              exercises: {
                include: { exercise: { select: { name: true, equipment: true } } },
                orderBy: { order: "asc" },
              },
            },
          });
          return { ...pw, sourceWorkout };
        }
        return { ...pw, sourceWorkout: null };
      }),
    );
  }

  return {
    async list(userId: string) {
      const programs = await db.program.findMany({
        where: {
          OR: [{ coachId: userId }, { clientId: userId }],
        },
        include: programIncludes,
        orderBy: { createdAt: "desc" },
      });

      return Promise.all(
        programs.map(async (program: any) => ({
          ...program,
          workouts: await enrichWorkoutsWithSource(program.workouts),
        })),
      );
    },

    async getById(userId: string, id: string) {
      const program = await db.program.findFirst({
        where: {
          id,
          OR: [{ coachId: userId }, { clientId: userId }],
        },
        include: {
          coach: { select: { id: true, name: true, email: true } },
          client: { select: { id: true, name: true, email: true } },
          workouts: {
            include: {
              linkedWorkouts: {
                select: { id: true, status: true, startedAt: true, completedAt: true },
                orderBy: { startedAt: "desc" },
              },
            },
            orderBy: [{ weekNumber: "asc" }, { dayOfWeek: "asc" }, { order: "asc" }],
          },
        },
      });

      if (!program) throw new NotFoundError("Program");

      return {
        ...program,
        workouts: await enrichWorkoutsWithSource(program.workouts),
      };
    },

    async create(coachId: string, input: CreateProgramDto) {
      if (input.clientId) {
        const relationship = await db.coachClient.findFirst({
          where: { coachId, clientId: input.clientId, status: "accepted" },
        });
        if (!relationship) throw new ForbiddenError("Not a valid coach-client relationship");
      }

      // Verify all referenced templates exist
      const sourceWorkoutIds = input.workouts
        .map((w) => w.sourceWorkoutId)
        .filter((id): id is string => !!id);

      if (sourceWorkoutIds.length > 0) {
        const uniqueIds = [...new Set(sourceWorkoutIds)];
        const found = await db.workout.findMany({
          where: { id: { in: uniqueIds }, userId: coachId, status: "template" },
          select: { id: true },
        });
        if (found.length !== uniqueIds.length) {
          throw new NotFoundError("One or more template workouts");
        }
      }

      return db.program.create({
        data: {
          name: input.name,
          description: input.description,
          startDate: new Date(input.startDate),
          weeks: input.weeks,
          coach: { connect: { id: coachId } },
          ...(input.clientId ? { client: { connect: { id: input.clientId } } } : {}),
          workouts: {
            create: input.workouts.map((w) => ({
              name: w.name,
              dayOfWeek: w.dayOfWeek,
              weekNumber: w.weekNumber,
              order: w.order,
              sourceWorkoutId: w.sourceWorkoutId ?? undefined,
            })),
          },
        },
        include: programIncludes,
      });
    },

    async update(
      coachId: string,
      id: string,
      input: UpdateProgramDto,
    ) {
      const existing = await db.program.findFirst({
        where: { id, coachId },
      });

      if (!existing) throw new NotFoundError("Program");

      if (input.clientId && input.clientId !== existing.clientId) {
        const relationship = await db.coachClient.findFirst({
          where: { coachId, clientId: input.clientId, status: "accepted" },
        });
        if (!relationship) throw new ForbiddenError("Not a valid coach-client relationship");
      }

      const updateData: Record<string, unknown> = {};
      if (input.name !== undefined) updateData.name = input.name;
      if (input.description !== undefined) updateData.description = input.description;
      if (input.startDate !== undefined) updateData.startDate = new Date(input.startDate);
      if (input.weeks !== undefined) updateData.weeks = input.weeks;
      if (input.status !== undefined) updateData.status = input.status;
      if (input.clientId !== undefined) {
        updateData.client = input.clientId
          ? { connect: { id: input.clientId } }
          : { disconnect: true };
      }

      if (input.workouts) {
        await db.programWorkout.deleteMany({ where: { programId: id } });

        const sourceWorkoutIds = input.workouts
          .map((w) => w.sourceWorkoutId)
          .filter((id): id is string => !!id);

        if (sourceWorkoutIds.length > 0) {
          const uniqueIds = [...new Set(sourceWorkoutIds)];
          const found = await db.workout.findMany({
            where: { id: { in: uniqueIds }, userId: coachId, status: "template" },
            select: { id: true },
          });
          if (found.length !== uniqueIds.length) {
            throw new NotFoundError("One or more template workouts");
          }
        }

        updateData.workouts = {
          create: input.workouts.map((w) => ({
            name: w.name,
            dayOfWeek: w.dayOfWeek,
            weekNumber: w.weekNumber,
            order: w.order,
            sourceWorkoutId: w.sourceWorkoutId ?? undefined,
          })),
        };
      }

      return db.program.update({
        where: { id },
        data: updateData,
        include: {
          coach: { select: { id: true, name: true, email: true } },
          client: { select: { id: true, name: true, email: true } },
          workouts: {
            orderBy: [{ weekNumber: "asc" }, { dayOfWeek: "asc" }, { order: "asc" }],
          },
        },
      });
    },

    async delete(coachId: string, id: string) {
      const program = await db.program.findFirst({
        where: { id, coachId },
      });

      if (!program) throw new NotFoundError("Program");

      await db.program.delete({ where: { id } });
    },

    async startWorkout(
      userId: string,
      programId: string,
      input: StartWorkoutDto,
    ) {
      const program = await db.program.findFirst({
        where: {
          id: programId,
          status: "active",
          OR: [{ clientId: userId }, { coachId: userId }],
        },
      });

      if (!program) throw new NotFoundError("Program");

      const programWorkout = await db.programWorkout.findFirst({
        where: { id: input.programWorkoutId, programId },
      });

      if (!programWorkout) throw new NotFoundError("Program workout");

      if (!programWorkout.sourceWorkoutId) {
        throw new NotFoundError("Source workout for this program workout");
      }

      const sourceWorkout = await db.workout.findFirst({
        where: { id: programWorkout.sourceWorkoutId },
        include: {
          exercises: {
            include: {
              exercise: true,
              sets: { orderBy: { setNumber: "asc" } },
            },
            orderBy: { order: "asc" },
          },
        },
      });

      if (!sourceWorkout) throw new NotFoundError("Source workout template");

      return db.workout.create({
        data: {
          name: programWorkout.name,
          status: "in_progress",
          startedAt: new Date(),
          sourceWorkoutId: programWorkout.sourceWorkoutId,
          user: { connect: { id: userId } },
          programWorkout: { connect: { id: input.programWorkoutId } },
          exercises: {
            create: sourceWorkout.exercises.map((we: any) => ({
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
        include: {
          exercises: {
            include: {
              exercise: true,
              sets: { orderBy: { setNumber: "asc" } },
            },
            orderBy: { order: "asc" },
          },
        },
      });
    },
  };
}
