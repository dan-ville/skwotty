import { createLocalServices, type LocalServices } from "../../services"
import { getSQLocal } from "../../database"
import { getDeviceUserId } from "../../device-user"

export class ApiError extends Error {
  status: number
  constructor(message: string, status = 500) {
    super(message)
    this.name = "ApiError"
    this.status = status
  }
}

let _services: LocalServices | null = null

function getServices(): LocalServices {
  if (_services) return _services
  const sq = getSQLocal()
  if (!sq) throw new ApiError("Database not initialized. Call initApi() first.", 500)
  _services = createLocalServices(sq, getDeviceUserId())
  return _services
}

/**
 * Initialize the API layer. Must be called after the database is ready.
 */
export function initApi(): void {
  _services = null // reset so getServices() re-creates with current sqlocal
  getServices()
}

/**
 * The `api` object — a proxy that lazily initializes local services on first access.
 * All hooks import `api` and call methods like `api.workouts.list()`.
 */
export const api = new Proxy({} as LocalServices, {
  get(_target, prop: string) {
    return getServices()[prop as keyof LocalServices]
  },
})
