import { prisma } from "@/lib/db";
import { NotFoundError, ForbiddenError } from "@/lib/api-helpers";
import type { CreateProgramDto, UpdateProgramDto, StartWorkoutDto } from "@/lib/dto/program.dto";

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

async function enrichWorkoutsWithSource(
  workouts: { sourceWorkoutId: string | null; [key: string]: unknown }[],
) {
  return Promise.all(
    workouts.map(async (pw) => {
      if (pw.sourceWorkoutId) {
        const sourceWorkout = await prisma.workout.findFirst({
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

export async function listPrograms(userId: string) {
  const programs = await prisma.program.findMany({
    where: {
      OR: [{ coachId: userId }, { clientId: userId }],
    },
    include: programIncludes,
    orderBy: { createdAt: "desc" },
  });

  return Promise.all(
    programs.map(async (program) => ({
      ...program,
      workouts: await enrichWorkoutsWithSource(program.workouts),
    })),
  );
}

export async function getProgram(userId: string, id: string) {
  const program = await prisma.program.findFirst({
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
}

export async function createProgram(coachId: string, input: CreateProgramDto) {
  if (input.clientId) {
    const relationship = await prisma.coachClient.findFirst({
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
    const found = await prisma.workout.findMany({
      where: { id: { in: uniqueIds }, userId: coachId, status: "template" },
      select: { id: true },
    });
    if (found.length !== uniqueIds.length) {
      throw new NotFoundError("One or more template workouts");
    }
  }

  return prisma.program.create({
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
}

export async function updateProgram(
  coachId: string,
  id: string,
  input: UpdateProgramDto,
) {
  const existing = await prisma.program.findFirst({
    where: { id, coachId },
  });

  if (!existing) throw new NotFoundError("Program");

  if (input.clientId && input.clientId !== existing.clientId) {
    const relationship = await prisma.coachClient.findFirst({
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
    await prisma.programWorkout.deleteMany({ where: { programId: id } });

    const sourceWorkoutIds = input.workouts
      .map((w) => w.sourceWorkoutId)
      .filter((id): id is string => !!id);

    if (sourceWorkoutIds.length > 0) {
      const uniqueIds = [...new Set(sourceWorkoutIds)];
      const found = await prisma.workout.findMany({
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

  return prisma.program.update({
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
}

export async function deleteProgram(coachId: string, id: string) {
  const program = await prisma.program.findFirst({
    where: { id, coachId },
  });

  if (!program) throw new NotFoundError("Program");

  await prisma.program.delete({ where: { id } });
}

export async function startWorkout(
  userId: string,
  programId: string,
  input: StartWorkoutDto,
) {
  const program = await prisma.program.findFirst({
    where: {
      id: programId,
      status: "active",
      OR: [{ clientId: userId }, { coachId: userId }],
    },
  });

  if (!program) throw new NotFoundError("Program");

  const programWorkout = await prisma.programWorkout.findFirst({
    where: { id: input.programWorkoutId, programId },
  });

  if (!programWorkout) throw new NotFoundError("Program workout");

  if (!programWorkout.sourceWorkoutId) {
    throw new NotFoundError("Source workout for this program workout");
  }

  const sourceWorkout = await prisma.workout.findFirst({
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

  return prisma.workout.create({
    data: {
      name: programWorkout.name,
      status: "in_progress",
      startedAt: new Date(),
      sourceWorkoutId: programWorkout.sourceWorkoutId,
      user: { connect: { id: userId } },
      programWorkout: { connect: { id: input.programWorkoutId } },
      exercises: {
        create: sourceWorkout.exercises.map((we) => ({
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
}
