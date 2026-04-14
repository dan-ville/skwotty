#!/usr/bin/env node
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js"
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js"
import { SkwottyClient } from "./client.js"
import { registerUserTools } from "./tools/user.js"
import { registerExerciseTools } from "./tools/exercises.js"
import { registerTemplateTools } from "./tools/templates.js"
import { registerWorkoutTools } from "./tools/workouts.js"

const DEFAULT_API_URL = "https://skwotty-api.dvillegaspro.workers.dev"

const apiKey = process.env.SKWOTTY_API_KEY
if (!apiKey) {
  console.error("SKWOTTY_API_KEY environment variable is required")
  process.exit(1)
}

const apiUrl = process.env.SKWOTTY_API_URL || DEFAULT_API_URL
const client = new SkwottyClient(apiKey, apiUrl)

const server = new McpServer({
  name: "skwotty",
  version: "0.1.0",
})

registerUserTools(server, client)
registerExerciseTools(server, client)
registerTemplateTools(server, client)
registerWorkoutTools(server, client)

const transport = new StdioServerTransport()
await server.connect(transport)
