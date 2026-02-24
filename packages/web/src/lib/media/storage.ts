import { Capacitor } from "@capacitor/core"
import { Filesystem, Directory } from "@capacitor/filesystem"

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => {
      const result = reader.result as string
      resolve(result.split(",")[1]) // strip data:xxx;base64, prefix
    }
    reader.onerror = reject
    reader.readAsDataURL(blob)
  })
}

export async function saveMedia(file: Blob, filename: string): Promise<string> {
  if (Capacitor.isNativePlatform()) {
    const base64 = await blobToBase64(file)
    await Filesystem.writeFile({
      path: `media/${filename}`,
      data: base64,
      directory: Directory.Documents,
    })
    return `media/${filename}`
  } else {
    const root = await navigator.storage.getDirectory()
    const mediaDir = await root.getDirectoryHandle("media", { create: true })
    const fileHandle = await mediaDir.getFileHandle(filename, { create: true })
    const writable = await fileHandle.createWritable()
    await writable.write(file)
    await writable.close()
    return `media/${filename}`
  }
}

export async function loadMedia(path: string): Promise<Blob | null> {
  const filename = path.replace("media/", "")
  if (Capacitor.isNativePlatform()) {
    try {
      const result = await Filesystem.readFile({
        path: `media/${filename}`,
        directory: Directory.Documents,
      })
      // result.data is base64 string
      const response = await fetch(`data:application/octet-stream;base64,${result.data}`)
      return response.blob()
    } catch {
      return null
    }
  } else {
    try {
      const root = await navigator.storage.getDirectory()
      const mediaDir = await root.getDirectoryHandle("media")
      const fileHandle = await mediaDir.getFileHandle(filename)
      const file = await fileHandle.getFile()
      return file
    } catch {
      return null
    }
  }
}

export async function deleteMedia(path: string): Promise<void> {
  const filename = path.replace("media/", "")
  if (Capacitor.isNativePlatform()) {
    await Filesystem.deleteFile({
      path: `media/${filename}`,
      directory: Directory.Documents,
    })
  } else {
    try {
      const root = await navigator.storage.getDirectory()
      const mediaDir = await root.getDirectoryHandle("media")
      await mediaDir.removeEntry(filename)
    } catch {
      // File may not exist
    }
  }
}

export function getMediaUrl(path: string): Promise<string> {
  return loadMedia(path).then((blob) => {
    if (!blob) return ""
    return URL.createObjectURL(blob)
  })
}
