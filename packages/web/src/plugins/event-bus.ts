import type { SkwottyEvent, SkwottyEvents } from "@skwotty/plugin-sdk"

type Handler = { pluginId: string; handler: Function }

export class EventBus {
  private handlers = new Map<string, Handler[]>()

  on<E extends SkwottyEvent>(
    pluginId: string,
    event: E,
    handler: (data: SkwottyEvents[E]) => void | Promise<void>,
  ): void {
    const list = this.handlers.get(event) ?? []
    list.push({ pluginId, handler })
    this.handlers.set(event, list)
  }

  off<E extends SkwottyEvent>(
    pluginId: string,
    event: E,
    handler: (data: SkwottyEvents[E]) => void | Promise<void>,
  ): void {
    const list = this.handlers.get(event)
    if (!list) return
    const idx = list.findIndex((h) => h.pluginId === pluginId && h.handler === handler)
    if (idx !== -1) list.splice(idx, 1)
  }

  removeAllForPlugin(pluginId: string): void {
    for (const [event, list] of this.handlers) {
      this.handlers.set(
        event,
        list.filter((h) => h.pluginId !== pluginId),
      )
    }
  }

  async emit<E extends SkwottyEvent>(event: E, data: SkwottyEvents[E]): Promise<void> {
    for (const { pluginId, handler } of this.handlers.get(event) ?? []) {
      try {
        await handler(data)
      } catch (err) {
        console.error(`Plugin ${pluginId} failed on ${event}:`, err)
      }
    }
  }
}
