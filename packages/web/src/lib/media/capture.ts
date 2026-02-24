import { useCamera, type CapturedPhoto } from "@/platform"

/**
 * Captures a photo using native camera or web file input.
 * Returns the photo as a Blob with metadata.
 */
export interface CapturedMedia {
  blob: Blob
  filename: string
  type: "photo" | "video"
  mimeType: string
}

export async function capturePhoto(camera: ReturnType<typeof useCamera>): Promise<CapturedMedia | null> {
  const photo = await camera.takePhoto()
  if (!photo) return null
  return dataUrlToMedia(photo, "photo")
}

export async function pickFromGallery(camera: ReturnType<typeof useCamera>): Promise<CapturedMedia | null> {
  const photo = await camera.pickPhoto()
  if (!photo) return null
  return dataUrlToMedia(photo, "photo")
}

async function dataUrlToMedia(photo: CapturedPhoto, type: "photo" | "video"): Promise<CapturedMedia> {
  const response = await fetch(photo.dataUrl)
  const blob = await response.blob()
  const ext = photo.format === "image/png" ? "png" : "jpg"
  const filename = `${Date.now()}.${ext}`
  return { blob, filename, type, mimeType: blob.type || `image/${ext}` }
}

/**
 * Pick a file from the device using file input.
 * Works on both web and native.
 */
export function pickFile(accept = "image/*,video/*"): Promise<CapturedMedia | null> {
  return new Promise((resolve) => {
    const input = document.createElement("input")
    input.type = "file"
    input.accept = accept
    input.onchange = () => {
      const file = input.files?.[0]
      if (!file) return resolve(null)
      const type = file.type.startsWith("video/") ? "video" : "photo"
      resolve({ blob: file, filename: file.name, type, mimeType: file.type })
    }
    input.click()
  })
}
