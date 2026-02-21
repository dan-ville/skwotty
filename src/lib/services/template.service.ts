import { prisma } from "@/lib/db";
import { NotFoundError } from "@/lib/api-helpers";
import type { CreateTemplateDto, UpdateTemplateDto } from "@/lib/dto/template.dto";

const workoutIncludes = {
  exercises: {
    include: {
      exercise: true,
      sets: { orderBy: { setNumber: "asc" as const } },
    },
    orderBy: { order: "asc" as const },
  },
};

function mapExercisesToCreate(exercises: CreateTemplateDto["exercises"]) {
  return exercises.map((ex, index) => {
    const setsData =
      ex.sets && ex.sets.length > 0
        ? ex.sets
        : Array.from({ length: 3 }, (_, i) => ({
            setNumber: i + 1,
            setType: "working" as const,
          }));

    return {
      exercise: { connect: { id: ex.exerciseId } },
      order: ex.order ?? index,
      restSeconds: ex.restSeconds ?? undefined,
      supersetGroup: ex.supersetGroup ?? undefined,
      notes: ex.notes ?? "",
      sets: {
        create: setsData.map((s) => ({
          setNumber: s.setNumber,
          setType: s.setType ?? "working",
          weight: "weight" in s ? (s.weight ?? undefined) : undefined,
          reps: "reps" in s ? (s.reps ?? undefined) : undefined,
          rpe: "rpe" in s ? (s.rpe ?? undefined) : undefined,
          completed: false,
        })),
      },
    };
  });
}

export async function listTemplates(userId: string) {
  return prisma.workout.findMany({
    where: { userId, status: "template" },
    include: workoutIncludes,
    orderBy: { name: "asc" },
  });
}

export async function getTemplate(userId: string, id: string) {
  const template = await prisma.workout.findFirst({
    where: { id, userId, status: "template" },
    include: workoutIncludes,
  });

  if (!template) throw new NotFoundError("Template");
  return template;
}

export async function createTemplate(userId: string, input: CreateTemplateDto) {
  return prisma.workout.create({
    data: {
      name: input.name,
      description: input.description,
      status: "template",
      user: { connect: { id: userId } },
      exercises: {
        create: mapExercisesToCreate(input.exercises),
      },
    },
    include: workoutIncludes,
  });
}

export async function updateTemplate(
  userId: string,
  id: string,
  input: UpdateTemplateDto,
) {
  const existing = await prisma.workout.findFirst({
    where: { id, userId, status: "template" },
  });

  if (!existing) throw new NotFoundError("Template");

  const updateData: Record<string, unknown> = {};
  if (input.name !== undefined) updateData.name = input.name;
  if (input.description !== undefined) updateData.description = input.description;

  if (input.exercises !== undefined) {
    await prisma.workoutExercise.deleteMany({ where: { workoutId: id } });
    updateData.exercises = {
      create: mapExercisesToCreate(input.exercises),
    };
  }

  return prisma.workout.update({
    where: { id },
    data: updateData,
    include: workoutIncludes,
  });
}

export async function deleteTemplate(userId: string, id: string) {
  const existing = await prisma.workout.findFirst({
    where: { id, userId, status: "template" },
  });

  if (!existing) throw new NotFoundError("Template");

  await prisma.workout.delete({ where: { id } });
}
