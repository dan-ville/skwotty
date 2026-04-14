import { z } from "zod"
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js"
import type { SkwottyClient } from "../client.js"

export function registerUserTools(server: McpServer, client: SkwottyClient) {
  server.tool(
    "skwotty_get_profile",
    "Get the current user's profile and settings (name, email, unit system, workout defaults).",
    {},
    async () => {
      try {
        const data = await client.get("/v1/me")
        return { content: [{ type: "text" as const, text: JSON.stringify(data, null, 2) }] }
      } catch (e: any) {
        return { isError: true, content: [{ type: "text" as const, text: e.message }] }
      }
    },
  )

  server.tool(
    "skwotty_update_settings",
    "Update user preferences: name, unit system (imperial/metric), default rest timer, default sets/reps, RPE/RIR visibility, bodyweight.",
    {
      name: z.string().optional().describe("Display name"),
      unitSystem: z.enum(["imperial", "metric"]).optional(),
      defaultRestSec: z.number().optional().describe("Default rest timer in seconds"),
      defaultSets: z.number().optional().describe("Default number of sets per exercise"),
      defaultRepsMin: z.number().optional().describe("Default minimum reps"),
      defaultRepsMax: z.number().optional().describe("Default maximum reps"),
      showRpe: z.boolean().optional().describe("Show RPE (Rate of Perceived Exertion) column"),
      showRir: z.boolean().optional().describe("Show RIR (Reps in Reserve) column"),
      bodyweight: z.number().optional().describe("User's bodyweight"),
    },
    async (args) => {
      try {
        const data = await client.put("/v1/me", args)
        return { content: [{ type: "text" as const, text: JSON.stringify(data, null, 2) }] }
      } catch (e: any) {
        return { isError: true, content: [{ type: "text" as const, text: e.message }] }
      }
    },
  )
}
