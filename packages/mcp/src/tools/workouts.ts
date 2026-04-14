import { z } from "zod"
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js"
import type { SkwottyClient } from "../client.js"

export function registerWorkoutTools(server: McpServer, client: SkwottyClient) {
  // ── Workout CRUD ──

  server.tool(
    "skwotty_list_workouts",
    "List workouts with optional filters for status and date range. Returns workouts with their exercises and sets.",
    {
      status: z.enum(["in_progress", "completed", "draft"]).optional().describe("Filter by workout status"),
      from: z.string().optional().describe("Start date filter (ISO date, e.g. '2026-01-01')"),
      to: z.string().optional().describe("End date filter (ISO date)"),
      limit: z.number().min(1).max(100).optional().describe("Results per page (default 50, max 100)"),
      offset: z.number().min(0).optional().describe("Pagination offset"),
    },
    async (args) => {
      try {
        const params: Record<string, string | undefined> = {
          status: args.status,
          from: args.from,
          to: args.to,
          limit: args.limit?.toString(),
          offset: args.offset?.toString(),
        }
        const data = await client.get("/v1/workouts", params)
        return { content: [{ type: "text" as const, text: JSON.stringify(data, null, 2) }] }
      } catch (e: any) {
        return { isError: true, content: [{ type: "text" as const, text: e.message }] }
      }
    },
  )

  server.tool(
    "skwotty_get_workout",
    "Get full details of a workout by ID, including all exercises and their sets with weights, reps, RPE, and completion status.",
    {
      id: z.string().describe("Workout ID"),
    },
    async (args) => {
      try {
        const data = await client.get(`/v1/workouts/${args.id}`)
        return { content: [{ type: "text" as const, text: JSON.stringify(data, null, 2) }] }
      } catch (e: any) {
        return { isError: true, content: [{ type: "text" as const, text: e.message }] }
      }
    },
  )

  server.tool(
    "skwotty_create_workout",
    "Create a new workout. Can be blank, or pre-populated with exercises and sets. Use sourceWorkoutId to clone from a template or previous workout.",
    {
      name: z.string().optional().describe("Workout name"),
      description: z.string().optional(),
      notes: z.string().optional(),
      status: z.enum(["in_progress", "completed", "draft"]).optional().describe("Workout status (default: in_progress)"),
      bodyweight: z.number().optional().describe("User's bodyweight at time of workout"),
      sourceWorkoutId: z.string().optional().describe("Clone exercises and sets from this workout or template ID"),
      exercises: z.array(z.object({
        exerciseId: z.string().describe("Exercise ID"),
        order: z.number().describe("Order in workout (1-based)"),
        restSeconds: z.number().optional().describe("Rest time between sets in seconds"),
        supersetGroup: z.number().optional().describe("Superset group number"),
        notes: z.string().optional(),
        sets: z.array(z.object({
          setNumber: z.number().describe("Set number (1-based)"),
          setType: z.enum(["working", "warmup", "dropset"]).optional(),
          weight: z.number().optional(),
          reps: z.number().optional(),
          rpe: z.number().optional().describe("Rate of Perceived Exertion (1-10)"),
        })).optional(),
      })).optional().describe("Exercises to include (ignored if sourceWorkoutId is provided)"),
    },
    async (args) => {
      try {
        const data = await client.post("/v1/workouts", args)
        return { content: [{ type: "text" as const, text: JSON.stringify(data, null, 2) }] }
      } catch (e: any) {
        return { isError: true, content: [{ type: "text" as const, text: e.message }] }
      }
    },
  )

  server.tool(
    "skwotty_update_workout",
    "Update a workout's name, notes, status, or other metadata. Set status to 'completed' to finish a workout (triggers personal record checks).",
    {
      id: z.string().describe("Workout ID"),
      name: z.string().optional(),
      description: z.string().optional(),
      notes: z.string().optional(),
      status: z.enum(["in_progress", "completed", "draft"]).optional(),
      bodyweight: z.number().optional(),
    },
    async (args) => {
      try {
        const { id, ...body } = args
        const data = await client.put(`/v1/workouts/${id}`, body)
        return { content: [{ type: "text" as const, text: JSON.stringify(data, null, 2) }] }
      } catch (e: any) {
        return { isError: true, content: [{ type: "text" as const, text: e.message }] }
      }
    },
  )

  server.tool(
    "skwotty_delete_workout",
    "Permanently delete a workout and all its exercises and sets. This cannot be undone.",
    {
      id: z.string().describe("Workout ID"),
    },
    async (args) => {
      try {
        await client.delete(`/v1/workouts/${args.id}`)
        return { content: [{ type: "text" as const, text: "Workout deleted successfully." }] }
      } catch (e: any) {
        return { isError: true, content: [{ type: "text" as const, text: e.message }] }
      }
    },
  )

  // ── Workout Exercises ──

  server.tool(
    "skwotty_add_exercise_to_workout",
    "Add an exercise to an existing workout. The exercise must exist in the exercise library.",
    {
      workoutId: z.string().describe("Workout ID"),
      exerciseId: z.string().describe("Exercise ID from the library"),
      sets: z.number().optional().describe("Number of empty sets to create (default: 1)"),
      supersetGroup: z.number().optional().describe("Superset group number"),
      notes: z.string().optional(),
    },
    async (args) => {
      try {
        const { workoutId, ...body } = args
        const data = await client.post(`/v1/workouts/${workoutId}/exercises`, body)
        return { content: [{ type: "text" as const, text: JSON.stringify(data, null, 2) }] }
      } catch (e: any) {
        return { isError: true, content: [{ type: "text" as const, text: e.message }] }
      }
    },
  )

  server.tool(
    "skwotty_update_workout_exercise",
    "Update a workout exercise entry's order, notes, rest time, or other settings.",
    {
      workoutId: z.string().describe("Workout ID"),
      entryId: z.string().describe("Workout exercise entry ID"),
      order: z.number().optional().describe("New order position"),
      supersetGroup: z.number().optional(),
      notes: z.string().optional(),
      restSeconds: z.number().optional().describe("Rest time between sets in seconds"),
    },
    async (args) => {
      try {
        const { workoutId, entryId, ...body } = args
        const data = await client.put(`/v1/workouts/${workoutId}/exercises/${entryId}`, body)
        return { content: [{ type: "text" as const, text: JSON.stringify(data, null, 2) }] }
      } catch (e: any) {
        return { isError: true, content: [{ type: "text" as const, text: e.message }] }
      }
    },
  )

  server.tool(
    "skwotty_remove_exercise_from_workout",
    "Remove an exercise and all its sets from a workout.",
    {
      workoutId: z.string().describe("Workout ID"),
      entryId: z.string().describe("Workout exercise entry ID"),
    },
    async (args) => {
      try {
        await client.delete(`/v1/workouts/${args.workoutId}/exercises/${args.entryId}`)
        return { content: [{ type: "text" as const, text: "Exercise removed from workout." }] }
      } catch (e: any) {
        return { isError: true, content: [{ type: "text" as const, text: e.message }] }
      }
    },
  )

  // ── Sets ──

  server.tool(
    "skwotty_add_set",
    "Add a new set to a workout exercise.",
    {
      workoutId: z.string().describe("Workout ID"),
      entryId: z.string().describe("Workout exercise entry ID"),
      setNumber: z.number().describe("Set number (1-based)"),
      setType: z.enum(["working", "warmup", "dropset", "amrap", "myor"]).optional().describe("Set type (default: working)"),
      weight: z.number().optional().describe("Weight used"),
      reps: z.number().optional().describe("Reps performed"),
      rpe: z.number().optional().describe("Rate of Perceived Exertion (1-10)"),
      rir: z.number().optional().describe("Reps in Reserve (0-5)"),
      isBodyweight: z.boolean().optional(),
      durationSec: z.number().optional().describe("Duration in seconds (for timed exercises)"),
    },
    async (args) => {
      try {
        const { workoutId, entryId, ...body } = args
        const data = await client.post(`/v1/workouts/${workoutId}/exercises/${entryId}/sets`, body)
        return { content: [{ type: "text" as const, text: JSON.stringify(data, null, 2) }] }
      } catch (e: any) {
        return { isError: true, content: [{ type: "text" as const, text: e.message }] }
      }
    },
  )

  server.tool(
    "skwotty_update_set",
    "Update a set's weight, reps, RPE, completion status, or other fields.",
    {
      workoutId: z.string().describe("Workout ID"),
      entryId: z.string().describe("Workout exercise entry ID"),
      setId: z.string().describe("Set ID"),
      setNumber: z.number().optional(),
      setType: z.enum(["working", "warmup", "dropset", "amrap", "myor"]).optional(),
      weight: z.number().optional(),
      reps: z.number().optional(),
      rpe: z.number().optional(),
      rir: z.number().optional(),
      isBodyweight: z.boolean().optional(),
      durationSec: z.number().optional(),
      completed: z.boolean().optional().describe("Mark set as completed"),
    },
    async (args) => {
      try {
        const { workoutId, entryId, setId, ...body } = args
        const data = await client.put(`/v1/workouts/${workoutId}/exercises/${entryId}/sets/${setId}`, body)
        return { content: [{ type: "text" as const, text: JSON.stringify(data, null, 2) }] }
      } catch (e: any) {
        return { isError: true, content: [{ type: "text" as const, text: e.message }] }
      }
    },
  )

  server.tool(
    "skwotty_delete_set",
    "Delete a set from a workout exercise.",
    {
      workoutId: z.string().describe("Workout ID"),
      entryId: z.string().describe("Workout exercise entry ID"),
      setId: z.string().describe("Set ID"),
    },
    async (args) => {
      try {
        await client.delete(`/v1/workouts/${args.workoutId}/exercises/${args.entryId}/sets/${args.setId}`)
        return { content: [{ type: "text" as const, text: "Set deleted." }] }
      } catch (e: any) {
        return { isError: true, content: [{ type: "text" as const, text: e.message }] }
      }
    },
  )
}
