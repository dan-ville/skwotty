import { createRemoteServices, type LocalServices } from "../../services"

let _services: LocalServices | null = null

function getServices(): LocalServices {
  if (_services) return _services
  _services = createRemoteServices()
  return _services
}

/**
 * Initialize the API layer.
 */
export function initApi(): void {
  _services = null
  getServices()
}

/**
 * The `api` object — a proxy that lazily initializes remote services on first access.
 * All hooks import `api` and call methods like `api.workouts.list()`.
 */
export const api = new Proxy({} as LocalServices, {
  get(_target, prop: string) {
    return getServices()[prop as keyof LocalServices]
  },
})
