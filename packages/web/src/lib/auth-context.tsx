import { createContext, useContext, useState, useCallback, useEffect, type ReactNode } from "react"
import { useQueryClient } from "@tanstack/react-query"
import { useNavigate } from "@tanstack/react-router"
import { Sentry } from "./sentry"

type User = {
  id: string
  email: string
  name?: string | null
}

type AuthState = {
  sessionId: string | null
  user: User | null
  isAuthenticated: boolean
  login: (sessionId: string, user: User) => void
  logout: () => void
}

const AuthContext = createContext<AuthState | null>(null)

function loadSession(): { sessionId: string | null; user: User | null } {
  const sessionId = localStorage.getItem("skwotty_session")
  const userJson = localStorage.getItem("skwotty_user")
  const user = userJson ? JSON.parse(userJson) : null
  return { sessionId, user }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState(loadSession)

  useEffect(() => {
    if (state.user) {
      Sentry.setUser({ id: state.user.id, email: state.user.email, ...(state.user.name ? { username: state.user.name } : {}) })
    }
    // Run only once on mount — subsequent changes go through login/logout
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const queryClient = useQueryClient()

  const login = useCallback((sessionId: string, user: User) => {
    localStorage.setItem("skwotty_session", sessionId)
    localStorage.setItem("skwotty_user", JSON.stringify(user))
    setState({ sessionId, user })
    Sentry.setUser({ id: user.id, email: user.email, ...(user.name ? { username: user.name } : {}) })
    queryClient.clear()
  }, [queryClient])

  const logout = useCallback(() => {
    // Fire-and-forget logout request
    const sid = localStorage.getItem("skwotty_session")
    if (sid) {
      const apiUrl = import.meta.env.VITE_API_URL || "https://skwotty-api.dvillegaspro.workers.dev"
      fetch(`${apiUrl}/v1/auth/logout`, {
        method: "POST",
        headers: { Authorization: `Bearer ${sid}` },
      }).catch(() => {})
    }
    localStorage.removeItem("skwotty_session")
    localStorage.removeItem("skwotty_user")
    setState({ sessionId: null, user: null })
    Sentry.setUser(null)
    queryClient.clear()
  }, [queryClient])

  return (
    <AuthContext.Provider value={{
      sessionId: state.sessionId,
      user: state.user,
      isAuthenticated: !!state.sessionId,
      login,
      logout,
    }}>
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error("useAuth must be used within AuthProvider")
  return ctx
}
