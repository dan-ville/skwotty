/**
 * Media sync — uploads/downloads media files to/from R2 via the sync server.
 * Separate from data sync: large files upload in the background.
 * Thumbnails sync immediately; full files download on demand.
 */
import { loadMedia } from "../media/storage"
import type { SyncAccount } from "@skwotty/core"

export type MediaSyncStatus = "idle" | "uploading" | "downloading" | "error"

export interface MediaSyncQueueItem {
  mediaId: string
  filename: string
  path: string
  direction: "upload" | "download"
  status: "pending" | "in_progress" | "done" | "error"
  progress: number // 0-100
  error?: string
}

export class MediaSyncManager {
  private account: SyncAccount
  private queue: MediaSyncQueueItem[] = []
  private processing = false
  private enabled: boolean
  private onStatusChange?: (status: MediaSyncStatus) => void
  private onQueueChange?: (queue: MediaSyncQueueItem[]) => void

  constructor(
    account: SyncAccount,
    opts?: {
      onStatusChange?: (status: MediaSyncStatus) => void
      onQueueChange?: (queue: MediaSyncQueueItem[]) => void
    },
  ) {
    this.account = account
    this.enabled = localStorage.getItem("media_sync_enabled") === "true"
    this.onStatusChange = opts?.onStatusChange
    this.onQueueChange = opts?.onQueueChange
  }

  isEnabled(): boolean {
    return this.enabled
  }

  setEnabled(enabled: boolean): void {
    this.enabled = enabled
    localStorage.setItem("media_sync_enabled", String(enabled))
  }

  getQueue(): MediaSyncQueueItem[] {
    return [...this.queue]
  }

  /** Queue a media file for upload to R2 */
  queueUpload(mediaId: string, filename: string, path: string): void {
    if (!this.enabled) return

    // Skip if already queued
    if (this.queue.some((item) => item.mediaId === mediaId && item.direction === "upload")) return

    this.queue.push({
      mediaId,
      filename,
      path,
      direction: "upload",
      status: "pending",
      progress: 0,
    })
    this.onQueueChange?.(this.getQueue())
    this.processQueue()
  }

  /** Queue a media file for download from R2 */
  queueDownload(mediaId: string, filename: string): void {
    if (!this.enabled) return

    if (this.queue.some((item) => item.mediaId === mediaId && item.direction === "download")) return

    this.queue.push({
      mediaId,
      filename,
      path: "",
      direction: "download",
      status: "pending",
      progress: 0,
    })
    this.onQueueChange?.(this.getQueue())
    this.processQueue()
  }

  /** Process the next item in the queue */
  private async processQueue(): Promise<void> {
    if (this.processing) return
    this.processing = true

    while (true) {
      const next = this.queue.find((item) => item.status === "pending")
      if (!next) break

      next.status = "in_progress"
      this.onQueueChange?.(this.getQueue())

      try {
        if (next.direction === "upload") {
          this.onStatusChange?.("uploading")
          await this.uploadFile(next)
        } else {
          this.onStatusChange?.("downloading")
          await this.downloadFile(next)
        }
        next.status = "done"
        next.progress = 100
      } catch (err) {
        next.status = "error"
        next.error = err instanceof Error ? err.message : String(err)
        this.onStatusChange?.("error")
      }

      this.onQueueChange?.(this.getQueue())
    }

    // Clean up completed items
    this.queue = this.queue.filter((item) => item.status !== "done")
    this.onQueueChange?.(this.getQueue())

    this.processing = false
    this.onStatusChange?.("idle")
  }

  private async uploadFile(item: MediaSyncQueueItem): Promise<void> {
    const blob = await loadMedia(item.path)
    if (!blob) throw new Error("File not found locally")

    const arrayBuffer = await blob.arrayBuffer()

    const res = await fetch(
      `${this.account.serverUrl}/media/upload/${encodeURIComponent(item.filename)}`,
      {
        method: "PUT",
        headers: {
          Authorization: `Bearer ${this.account.sessionId}`,
          "Content-Type": blob.type || "application/octet-stream",
        },
        body: arrayBuffer,
      },
    )

    if (!res.ok) throw new Error(`Upload failed: ${res.status}`)
    item.progress = 100
  }

  private async downloadFile(item: MediaSyncQueueItem): Promise<Blob> {
    const res = await fetch(
      `${this.account.serverUrl}/media/download/${encodeURIComponent(item.filename)}`,
      {
        headers: { Authorization: `Bearer ${this.account.sessionId}` },
      },
    )

    if (!res.ok) throw new Error(`Download failed: ${res.status}`)

    const blob = await res.blob()
    item.progress = 100
    return blob
  }

  /** List all media files on the server for this user */
  async listRemoteFiles(): Promise<{ key: string; size: number; uploaded: string }[]> {
    const res = await fetch(`${this.account.serverUrl}/media/list`, {
      headers: { Authorization: `Bearer ${this.account.sessionId}` },
    })

    if (!res.ok) throw new Error(`List failed: ${res.status}`)

    const data = (await res.json()) as { files: { key: string; size: number; uploaded: string }[] }
    return data.files
  }
}
