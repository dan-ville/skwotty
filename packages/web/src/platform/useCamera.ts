import { Camera, CameraResultType, CameraSource } from "@capacitor/camera"
import { isNative } from "./usePlatform"

export interface CapturedPhoto {
  dataUrl: string
  format: string
}

export function useCamera() {
  const takePhoto = async (): Promise<CapturedPhoto | null> => {
    if (!isNative()) {
      // Web fallback: use file input
      return new Promise((resolve) => {
        const input = document.createElement("input")
        input.type = "file"
        input.accept = "image/*"
        input.capture = "environment"
        input.onchange = () => {
          const file = input.files?.[0]
          if (!file) return resolve(null)
          const reader = new FileReader()
          reader.onload = () =>
            resolve({ dataUrl: reader.result as string, format: file.type })
          reader.readAsDataURL(file)
        }
        input.click()
      })
    }

    try {
      const photo = await Camera.getPhoto({
        quality: 90,
        allowEditing: false,
        resultType: CameraResultType.DataUrl,
        source: CameraSource.Camera,
      })
      return photo.dataUrl
        ? { dataUrl: photo.dataUrl, format: photo.format }
        : null
    } catch {
      return null
    }
  }

  const pickPhoto = async (): Promise<CapturedPhoto | null> => {
    if (!isNative()) {
      return new Promise((resolve) => {
        const input = document.createElement("input")
        input.type = "file"
        input.accept = "image/*"
        input.onchange = () => {
          const file = input.files?.[0]
          if (!file) return resolve(null)
          const reader = new FileReader()
          reader.onload = () =>
            resolve({ dataUrl: reader.result as string, format: file.type })
          reader.readAsDataURL(file)
        }
        input.click()
      })
    }

    try {
      const photo = await Camera.getPhoto({
        quality: 90,
        allowEditing: false,
        resultType: CameraResultType.DataUrl,
        source: CameraSource.Photos,
      })
      return photo.dataUrl
        ? { dataUrl: photo.dataUrl, format: photo.format }
        : null
    } catch {
      return null
    }
  }

  return { takePhoto, pickPhoto }
}
