const THUMB_SIZE = 200

/**
 * Generate a thumbnail from an image blob using canvas.
 * Returns a small JPEG blob.
 */
export async function generateThumbnail(blob: Blob): Promise<Blob> {
  const img = await createImageBitmap(blob)
  const canvas = new OffscreenCanvas(THUMB_SIZE, THUMB_SIZE)
  const ctx = canvas.getContext("2d")!

  // Calculate crop to square
  const size = Math.min(img.width, img.height)
  const sx = (img.width - size) / 2
  const sy = (img.height - size) / 2

  ctx.drawImage(img, sx, sy, size, size, 0, 0, THUMB_SIZE, THUMB_SIZE)
  return canvas.convertToBlob({ type: "image/jpeg", quality: 0.7 })
}

/**
 * Generate a video thumbnail from the first frame.
 */
export async function generateVideoThumbnail(blob: Blob): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const video = document.createElement("video")
    video.muted = true
    video.src = URL.createObjectURL(blob)

    video.onloadeddata = () => {
      video.currentTime = 0.5 // seek to 0.5s for a better frame
    }

    video.onseeked = () => {
      const canvas = document.createElement("canvas")
      canvas.width = THUMB_SIZE
      canvas.height = THUMB_SIZE
      const ctx = canvas.getContext("2d")!
      const size = Math.min(video.videoWidth, video.videoHeight)
      const sx = (video.videoWidth - size) / 2
      const sy = (video.videoHeight - size) / 2
      ctx.drawImage(video, sx, sy, size, size, 0, 0, THUMB_SIZE, THUMB_SIZE)
      canvas.toBlob(
        (b) => {
          URL.revokeObjectURL(video.src)
          b ? resolve(b) : reject(new Error("Failed to create thumbnail"))
        },
        "image/jpeg",
        0.7,
      )
    }

    video.onerror = () => {
      URL.revokeObjectURL(video.src)
      reject(new Error("Failed to load video"))
    }
  })
}
