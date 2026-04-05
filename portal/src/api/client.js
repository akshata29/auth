/**
 * Lightweight fetch wrapper.
 *
 * - Always sends the session cookie (_abc_session).
 * - On 401 (session expired / no session), redirects to oauth2-proxy sign-in
 *   which kicks off the OIDC Auth Code + PKCE flow.
 * - Throws an enriched Error on any non-OK response.
 */

async function request(path, options = {}) {
  const resp = await fetch(path, {
    ...options,
    credentials: 'include',
    headers: { 'Content-Type': 'application/json', ...options.headers },
  })

  if (resp.status === 401) {
    // Session expired mid-use — bounce back through OIDC.
    // Always target abc.authstack.local (Caddy), never the raw Vite port.
    window.location.href =
      `http://abc.authstack.local/oauth2/sign_in?rd=${encodeURIComponent('/portal/dashboard')}`
    return null
  }

  if (!resp.ok) {
    const body = await resp.json().catch(() => ({ detail: resp.statusText }))
    const err  = new Error(body.detail || 'Request failed')
    err.status = resp.status
    err.data   = body
    throw err
  }

  return resp.json()
}

export const api = {
  get:  (path)       => request(path),
  post: (path, body) => request(path, { method: 'POST', body: JSON.stringify(body) }),
}
