import * as FileSystem from "expo-file-system"

const PHOTO_DIR = `${FileSystem.documentDirectory}progress-photos/`
const PHOTO_INDEX_FILE = `${PHOTO_DIR}index.json`

export interface ProgressPhoto {
  id: string
  uri: string
  date: string // ISO timestamp
  note?: string
}

export async function ensurePhotoDir(): Promise<void> {
  const info = await FileSystem.getInfoAsync(PHOTO_DIR)
  if (!info.exists) {
    await FileSystem.makeDirectoryAsync(PHOTO_DIR, { intermediates: true })
  }
}

export async function getPhotoIndex(): Promise<ProgressPhoto[]> {
  await ensurePhotoDir()
  const info = await FileSystem.getInfoAsync(PHOTO_INDEX_FILE)
  if (!info.exists) return []
  const json = await FileSystem.readAsStringAsync(PHOTO_INDEX_FILE)
  return JSON.parse(json)
}

async function savePhotoIndex(photos: ProgressPhoto[]): Promise<void> {
  await FileSystem.writeAsStringAsync(PHOTO_INDEX_FILE, JSON.stringify(photos))
}

export async function saveProgressPhoto(tempUri: string, note?: string): Promise<ProgressPhoto> {
  await ensurePhotoDir()
  const id = Date.now().toString()
  const ext = tempUri.includes(".png") ? "png" : "jpg"
  const permanentUri = `${PHOTO_DIR}${id}.${ext}`
  await FileSystem.copyAsync({ from: tempUri, to: permanentUri })

  const photo: ProgressPhoto = {
    id,
    uri: permanentUri,
    date: new Date().toISOString(),
    note,
  }

  const photos = await getPhotoIndex()
  photos.unshift(photo)
  await savePhotoIndex(photos)
  return photo
}

export async function deleteProgressPhoto(id: string): Promise<void> {
  const photos = await getPhotoIndex()
  const photo = photos.find((p) => p.id === id)
  if (photo) {
    await FileSystem.deleteAsync(photo.uri, { idempotent: true })
    await savePhotoIndex(photos.filter((p) => p.id !== id))
  }
}
