import { NotFoundError } from "../errors";
import type {
  ListExercisesQuery,
  CreateExerciseDto,
  UpdateExerciseDto,
} from "../dto/exercise.dto";

export function createExerciseService(db: any) {
  return {
    async list(userId: string, filters: ListExercisesQuery) {
      const where: Record<string, unknown> = {
        OR: [{ userId: null }, { userId }],
      };

      if (filters.category) {
        where.category = filters.category;
      }

      if (filters.equipment) {
        where.equipment = filters.equipment;
      }

      if (filters.search) {
        where.name = { contains: filters.search, mode: "insensitive" };
      }

      if (filters.muscle) {
        where.OR = [
          { userId: null, primaryMuscles: { contains: filters.muscle, mode: "insensitive" } },
          { userId, primaryMuscles: { contains: filters.muscle, mode: "insensitive" } },
          { userId: null, secondaryMuscles: { contains: filters.muscle, mode: "insensitive" } },
          { userId, secondaryMuscles: { contains: filters.muscle, mode: "insensitive" } },
        ];
      }

      return db.exercise.findMany({
        where,
        orderBy: { name: "asc" },
      });
    },

    async getById(userId: string, id: string) {
      const exercise = await db.exercise.findFirst({
        where: {
          id,
          OR: [{ userId: null }, { userId }],
        },
      });

      if (!exercise) throw new NotFoundError("Exercise");
      return exercise;
    },

    async create(userId: string, input: CreateExerciseDto) {
      return db.exercise.create({
        data: {
          name: input.name,
          category: input.category,
          primaryMuscles: JSON.stringify(input.primaryMuscles),
          secondaryMuscles: JSON.stringify(input.secondaryMuscles),
          equipment: input.equipment,
          instructions: input.instructions,
          isCustom: true,
          isBodyweight: input.isBodyweight,
          user: { connect: { id: userId } },
        },
      });
    },

    async update(
      userId: string,
      id: string,
      input: UpdateExerciseDto,
    ) {
      const existing = await db.exercise.findFirst({
        where: { id, userId },
      });

      if (!existing) throw new NotFoundError("Exercise");

      return db.exercise.update({
        where: { id },
        data: {
          ...(input.name !== undefined && { name: input.name }),
          ...(input.category !== undefined && { category: input.category }),
          ...(input.primaryMuscles !== undefined && {
            primaryMuscles: JSON.stringify(input.primaryMuscles),
          }),
          ...(input.secondaryMuscles !== undefined && {
            secondaryMuscles: JSON.stringify(input.secondaryMuscles),
          }),
          ...(input.equipment !== undefined && { equipment: input.equipment }),
          ...(input.instructions !== undefined && { instructions: input.instructions }),
          ...(input.isBodyweight !== undefined && { isBodyweight: input.isBodyweight }),
        },
      });
    },

    async delete(userId: string, id: string) {
      const existing = await db.exercise.findFirst({
        where: { id, userId },
      });

      if (!existing) throw new NotFoundError("Exercise");

      await db.exercise.delete({ where: { id } });
    },
  };
}
