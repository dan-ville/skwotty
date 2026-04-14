import { z } from "zod"
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js"
import type { SkwottyClient } from "../client.js"

export function registerTemplateTools(server: McpServer, client: SkwottyClient) {
  server.tool(
    "skwotty_list_templates",
    "List all workout templates. Templates are reusable workout blueprints with pre-defined exercises and sets.",
    {
      limit: z.number().min(1).max(100).optional().describe("Results per page (default 50, max 100)"),
      offset: z.number().min(0).optional().describe("Pagination offset"),
    },
    async (args) => {
      try {
        const params: Record<string, string | undefined> = {
          limit: args.limit?.toString(),
          offset: args.offset?.toString(),
        }
        const data = await client.get("/v1/templates", params)
        return { content: [{ type: "text" as const, text: JSON.stringify(data, null, 2) }] }
      } catch (e: any) {
        return { isError: true, content: [{ type: "text" as const, text: e.message }] }
      }
    },
  )

  server.tool(
    "skwotty_get_template",
    "Get a workout template by ID with its full exercise and set details.",
    {
      id: z.string().describe("Template ID"),
    },
    async (args) => {
      try {
        const data = await client.get(`/v1/templates/${args.id}`)
        return { content: [{ type: "text" as const, text: JSON.stringify(data, null, 2) }] }
      } catch (e: any) {
        return { isError: true, content: [{ type: "text" as const, text: e.message }] }
      }
    },
  )

  server.tool(
    "skwotty_create_template",
    "Create a new workout template with exercises and sets. Templates can later be used to start workouts.",
    {
      name: z.string().describe("Template name"),
      description: z.string().optional().describe("Template description"),
      exercises: z.array(z.object({
        exerciseId: z.string().describe("Exercise ID from the exercise library"),
        order: z.number().describe("Order in the template (1-based)"),
        supersetGroup: z.number().optional().describe("Superset group number (exercises with same group are supersetted)"),
        notes: z.string().optional().describe("Notes for this exercise"),
        restSeconds: z.number().optional().describe("Rest time between sets in seconds"),
        sets: z.array(z.object({
          setNumber: z.number().describe("Set number (1-based)"),
          setType: z.enum(["working", "warmup", "dropset"]).optional().describe("Set type (default: working)"),
          weight: z.number().optional().describe("Target weight"),
          reps: z.number().optional().describe("Target reps"),
          rpe: z.number().optional().describe("Target RPE (1-10)"),
        })).optional().describe("Pre-defined sets (default: 3 working sets)"),
      })).describe("Exercises in the template"),
    },
    async (args) => {
      try {
        const data = await client.post("/v1/templates", args)
        return { content: [{ type: "text" as const, text: JSON.stringify(data, null, 2) }] }
      } catch (e: any) {
        return { isError: true, content: [{ type: "text" as const, text: e.message }] }
      }
    },
  )
}
