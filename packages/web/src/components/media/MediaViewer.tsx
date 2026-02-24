import { useState, useEffect } from "react"
import { X } from "lucide-react"
import { getMediaUrl } from "@/lib/media"

interface MediaViewerProps {
  path: string
  type: "photo" | "video"
  onClose: () => void
}

export function MediaViewer({ path, type, onClose }: MediaViewerProps) {
  const [url, setUrl] = useState<string>("")

  useEffect(() => {
    getMediaUrl(path).then(setUrl)
    return () => {
      if (url) URL.revokeObjectURL(url)
    }
  }, [path])

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black">
      <button
        onClick={onClose}
        className="absolute right-4 top-4 z-10 rounded-full bg-black/50 p-2"
      >
        <X className="h-6 w-6 text-white" />
      </button>

      {url && type === "photo" && (
        <img src={url} alt="" className="max-h-full max-w-full object-contain" />
      )}

      {url && type === "video" && (
        <video src={url} controls autoPlay className="max-h-full max-w-full" />
      )}
    </div>
  )
}
