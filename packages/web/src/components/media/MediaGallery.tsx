import { useState, useEffect } from "react"
import { Trash2 } from "lucide-react"
import { getMediaUrl, deleteMedia } from "@/lib/media"

interface MediaItem {
  id: string
  path: string
  thumbnailPath?: string
  type: "photo" | "video"
}

interface MediaGalleryProps {
  items: MediaItem[]
  onDelete?: (id: string) => void
  onSelect?: (item: MediaItem) => void
}

function MediaThumbnail({
  item,
  onClick,
}: {
  item: MediaItem
  onClick?: () => void
}) {
  const [url, setUrl] = useState<string>("")

  useEffect(() => {
    const path = item.thumbnailPath || item.path
    getMediaUrl(path).then(setUrl)
    return () => {
      if (url) URL.revokeObjectURL(url)
    }
  }, [item.thumbnailPath, item.path])

  return (
    <button
      onClick={onClick}
      className="relative aspect-square overflow-hidden rounded-lg border border-border bg-secondary"
    >
      {url ? (
        <img src={url} alt="" className="h-full w-full object-cover" />
      ) : (
        <div className="flex h-full w-full items-center justify-center text-muted-foreground text-xs">
          Loading...
        </div>
      )}
      {item.type === "video" && (
        <div className="absolute bottom-1 right-1 rounded bg-black/70 px-1.5 py-0.5 text-xs text-white">
          Video
        </div>
      )}
    </button>
  )
}

export function MediaGallery({ items, onDelete, onSelect }: MediaGalleryProps) {
  if (items.length === 0) {
    return (
      <div className="py-8 text-center text-sm text-muted-foreground">
        No media yet
      </div>
    )
  }

  return (
    <div className="grid grid-cols-3 gap-2">
      {items.map((item) => (
        <div key={item.id} className="group relative">
          <MediaThumbnail item={item} onClick={() => onSelect?.(item)} />
          {onDelete && (
            <button
              onClick={() => onDelete(item.id)}
              className="absolute right-1 top-1 rounded-full bg-black/70 p-1 opacity-0 transition-opacity group-hover:opacity-100"
            >
              <Trash2 className="h-3 w-3 text-white" />
            </button>
          )}
        </div>
      ))}
    </div>
  )
}
