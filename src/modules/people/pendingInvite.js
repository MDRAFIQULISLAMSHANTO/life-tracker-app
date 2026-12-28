/** Keeps an invite across sign-in, which always lands on the dashboard. */
const KEY = 'livio_pending_invite'
export function rememberInvite(token) { try { sessionStorage.setItem(KEY, token) } catch { /* private mode */ } }
export function takeInvite() {
  try {
    const token = sessionStorage.getItem(KEY)
    sessionStorage.removeItem(KEY)
    return /^[\w-]{32}$/.test(token || '') ? token : null
  } catch { return null }
}
