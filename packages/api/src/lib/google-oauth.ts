interface GoogleUserInfo {
  id: string
  email: string
  name: string
}

export async function verifyGoogleToken(token: string): Promise<GoogleUserInfo> {
  // Try as access_token first (fetch userinfo)
  const res = await fetch("https://www.googleapis.com/oauth2/v2/userinfo", {
    headers: { Authorization: `Bearer ${token}` },
  })

  if (res.ok) {
    const data = await res.json() as { id: string; email: string; name: string }
    return { id: data.id, email: data.email, name: data.name }
  }

  // Try as id_token (JWT decode)
  try {
    const parts = token.split(".")
    if (parts.length === 3) {
      const payload = JSON.parse(atob(parts[1])) as { sub: string; email: string; name?: string }
      if (payload.sub && payload.email) {
        return { id: payload.sub, email: payload.email, name: payload.name ?? "" }
      }
    }
  } catch {
    // Fall through
  }

  throw new Error("Invalid Google token")
}
