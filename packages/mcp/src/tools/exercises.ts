import { z } from "zod"
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js"
import type { SkwottyClient } from "../client.js"

export function registerExerciseTools(server: McpServer, client: SkwottyClient) {
  server.tool(
    "skwotty_list_exercises",
    "Search the exercise library by name, muscle group, category, or equipment. Returns both built-in exercises and user-created custom exercises.",
    {
      search: z.string().optional().describe("Search by exercise name"),
      category: z.string().optional().describe("Filter by category (e.g. 'Chest', 'Back', 'Legs')"),
      equipment: z.string().optional().describe("Filter by equipment (e.g. 'Barbell', 'Dumbbell', 'Cable')"),
      muscle: z.string().optional().describe("Filter by primary or secondary muscle group"),
      limit: z.number().min(1).max(100).optional().describe("Results per page (default 50, max 100)"),
      offset: z.number().min(0).optional().describe("Pagination offset"),
    },
    async (args) => {
      try {
        const params: Record<string, string | undefined> = {
          search: args.search,
          category: args.category,
          equipment: args.equipment,
          muscle: args.muscle,
          limit: args.limit?.toString(),
          offset: args.offset?.toString(),
        }
        const data = await client.get("/v1/exercises", params)
        return { content: [{ type: "text" as const, text: JSON.stringify(data, null, 2) }] }
      } catch (e: any) {
        return { isError: true, content: [{ type: "text" as const, text: e.message }] }
      }
    },
  )

  server.tool(
    "skwotty_get_exercise",
    "Get full details of a specific exercise by ID, including instructions and muscle groups.",
    {
      id: z.string().describe("Exercise ID"),
    },
    async (args) => {
      try {
        const data = await client.get(`/v1/exercises/${args.id}`)
        return { content: [{ type: "text" as const, text: JSON.stringify(data, null, 2) }] }
      } catch (e: any) {
        return { isError: true, content: [{ type: "text" as const, text: e.message }] }
      }
    },
  )

  server.tool(
    "skwotty_create_exercise",
    "Create a new custom exercise in the user's library.",
    {
      name: z.string().describe("Exercise name"),
      category: z.string().describe("Category (e.g. 'Chest', 'Back', 'Legs', 'Shoulders', 'Arms', 'Core', 'Cardio')"),
      equipment: z.string().describe("Equipment needed (e.g. 'Barbell', 'Dumbbell', 'Cable', 'Machine', 'Bodyweight')"),
      primaryMuscles: z.array(z.string()).describe("Primary muscle groups targeted"),
      secondaryMuscles: z.array(z.string()).optional().describe("Secondary muscle groups targeted"),
      instructions: z.string().optional().describe("Exercise instructions"),
      isBodyweight: z.boolean().optional().describe("Whether this is a bodyweight exercise"),
    },
    async (args) => {
      try {
        const data = await client.post("/v1/exercises", args)
        return { content: [{ type: "text" as const, text: JSON.stringify(data, null, 2) }] }
      } catch (e: any) {
        return { isError: true, content: [{ type: "text" as const, text: e.message }] }
      }
    },
  )
}
