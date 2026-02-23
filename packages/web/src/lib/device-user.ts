const DEVICE_USER_KEY = "skwotty_device_user_id"

export function getDeviceUserId(): string {
  let id = localStorage.getItem(DEVICE_USER_KEY)
  if (!id) {
    id = crypto.randomUUID()
    localStorage.setItem(DEVICE_USER_KEY, id)
  }
  return id
}
