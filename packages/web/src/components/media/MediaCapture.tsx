import { useState } from "react"
import { Camera, Upload } from "lucide-react"
import { useCamera } from "@/platform"
import { capturePhoto, pickFromGallery, pickFile, type CapturedMedia } from "@/lib/media"

interface MediaCaptureProps {
  onCapture: (media: CapturedMedia) => void
}

export function MediaCapture({ onCapture }: MediaCaptureProps) {
  const camera = useCamera()
  const [loading, setLoading] = useState(false)

  const handleCamera = async () => {
    setLoading(true)
    try {
      const result = await capturePhoto(camera)
      if (result) onCapture(result)
    } finally {
      setLoading(false)
    }
  }

  const handleGallery = async () => {
    setLoading(true)
    try {
      const result = await pickFromGallery(camera)
      if (result) onCapture(result)
    } finally {
      setLoading(false)
    }
  }

  const handleFile = async () => {
    setLoading(true)
    try {
      const result = await pickFile()
      if (result) onCapture(result)
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="flex gap-2">
      <button
        onClick={handleCamera}
        disabled={loading}
        className="flex items-center gap-1.5 rounded-lg border border-border px-3 py-2 text-sm hover:bg-secondary disabled:opacity-50"
      >
        <Camera className="h-4 w-4" />
        Camera
      </button>
      <button
        onClick={handleFile}
        disabled={loading}
        className="flex items-center gap-1.5 rounded-lg border border-border px-3 py-2 text-sm hover:bg-secondary disabled:opacity-50"
      >
        <Upload className="h-4 w-4" />
        Upload
      </button>
    </div>
  )
}
