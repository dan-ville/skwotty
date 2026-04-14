#!/usr/bin/env node
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js"
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js"
import { SkwottyClient } from "./client.js"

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

// Tools will be registered here in subsequent tasks

const transport = new StdioServerTransport()
await server.connect(transport)
