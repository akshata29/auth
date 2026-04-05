import { createContext, useContext, useState, useEffect } from 'react'

/**
 * AuthContext — loads the current session once on mount.
 *
 * Calls /session-api/info (goes through Caddy → oauth2-proxy → APIM sim).
 * APIM sim returns the enriched user context built from the session JWT
 * stored in Valkey. The browser never sees a raw JWT.
 *
 * Exposed values:
 *   user    — session payload (user_id, user_email, user_tier, accounts …)
 *             or null if not authenticated / session expired
 *   loading — true until the first fetch settles
 */

const AuthCtx = createContext(null)

export function AuthProvider({ children }) {
  const [user,    setUser]    = useState(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    // Use raw fetch here (not the api wrapper) so a 401 doesn't auto-redirect;
    // ProtectedRoute handles the unauthenticated case by showing LoginPage.
    fetch('/session-api/info', { credentials: 'include' })
      .then(r => (r.ok ? r.json() : null))
      .then(data => { setUser(data); setLoading(false) })
      .catch(() => { setUser(null); setLoading(false) })
  }, [])

  return (
    <AuthCtx.Provider value={{ user, loading }}>
      {children}
    </AuthCtx.Provider>
  )
}

/** Convenience hook — throws if used outside AuthProvider. */
export function useAuth() {
  const ctx = useContext(AuthCtx)
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider')
  return ctx
}
