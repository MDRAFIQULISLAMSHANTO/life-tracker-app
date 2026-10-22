/**
 * Read a Google Sheet from the browser with the user's own Google account.
 *
 * Asks only for `spreadsheets.readonly`. The access token lives in memory for
 * this tab (about an hour) and is never stored or sent to our server — the
 * browser calls the Sheets API directly.
 *
 * Two ways to get the token:
 *  1. Google Identity Services, when NEXT_PUBLIC_GOOGLE_CLIENT_ID is set
 *     (the OAuth web client of this Firebase project). Cleanest: it is a pure
 *     OAuth grant and never touches Firebase sign-in.
 *  2. Otherwise a Google popup through a *separate*, in-memory Firebase app,
 *     so the user's main session (email, phone or Google) is left alone.
 */
import { initializeApp, getApps } from 'firebase/app'
import {
  GoogleAuthProvider, browserPopupRedirectResolver, inMemoryPersistence, initializeAuth, signInWithPopup, signOut,
} from 'firebase/auth'
import { firebaseConfig } from './firebase'

const SCOPE = 'https://www.googleapis.com/auth/spreadsheets.readonly'
const API = 'https://sheets.googleapis.com/v4/spreadsheets'

let cached = null // { token, expires }

function loadGis() {
  if (window.google?.accounts?.oauth2) return Promise.resolve()
  return new Promise((resolve, reject) => {
    const s = document.createElement('script')
    s.src = 'https://accounts.google.com/gsi/client'
    s.async = true
    s.onload = resolve
    s.onerror = () => reject(new Error('Could not load Google sign-in.'))
    document.head.appendChild(s)
  })
}

async function tokenViaGis(clientId) {
  await loadGis()
  return new Promise((resolve, reject) => {
    const client = window.google.accounts.oauth2.initTokenClient({
      client_id: clientId,
      scope: SCOPE,
      callback: (r) => (r.error ? reject(new Error(r.error_description || r.error)) : resolve({ token: r.access_token, ttl: Number(r.expires_in) || 3600 })),
      error_callback: (e) => reject(new Error(e?.message || 'Google sign-in was closed.')),
    })
    client.requestAccessToken({ prompt: '' })
  })
}

async function tokenViaFirebase() {
  const app = getApps().find((a) => a.name === 'sheets-oauth') || initializeApp(firebaseConfig, 'sheets-oauth')
  let auth
  try {
    auth = initializeAuth(app, { persistence: inMemoryPersistence, popupRedirectResolver: browserPopupRedirectResolver })
  } catch {
    const { getAuth } = await import('firebase/auth')
    auth = getAuth(app)
  }
  const provider = new GoogleAuthProvider()
  provider.addScope(SCOPE)
  provider.setCustomParameters({ prompt: 'select_account' })
  const result = await signInWithPopup(auth, provider)
  const token = GoogleAuthProvider.credentialFromResult(result)?.accessToken
  await signOut(auth).catch(() => {})
  if (!token) throw new Error('Google did not grant Sheets access.')
  return { token, ttl: 3300 }
}

export async function connectGoogle({ force = false } = {}) {
  if (!force && cached && cached.expires > Date.now()) return cached.token
  const clientId = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID
  let res
  try {
    res = clientId ? await tokenViaGis(clientId) : await tokenViaFirebase()
  } catch (e) {
    const code = e?.code || ''
    if (code === 'auth/popup-blocked') throw new Error('Your browser blocked the Google window. Allow pop-ups for this site and try again.')
    if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') throw new Error('Google sign-in was closed.')
    if (code === 'auth/account-exists-with-different-credential') {
      throw new Error('That Google email is already used by a non-Google Livio login. Ask the admin to set NEXT_PUBLIC_GOOGLE_CLIENT_ID, or share the sheet with a different Google account.')
    }
    throw e
  }
  cached = { token: res.token, expires: Date.now() + (res.ttl - 60) * 1000 }
  return cached.token
}

export function isGoogleConnected() {
  return !!cached && cached.expires > Date.now()
}

export function disconnectGoogle() {
  if (cached?.token && window.google?.accounts?.oauth2) window.google.accounts.oauth2.revoke(cached.token, () => {})
  cached = null
}

/** Spreadsheet id (+ tab gid if the link had one) from any Google Sheets URL, or a bare id. */
export function parseSheetUrl(input) {
  const s = String(input || '').trim()
  const m = s.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]{20,})/)
  const id = m ? m[1] : /^[a-zA-Z0-9-_]{20,}$/.test(s) ? s : null
  const gid = s.match(/[#?&]gid=(\d+)/)?.[1] ?? null
  return id ? { id, gid } : null
}

async function call(url) {
  const token = await connectGoogle()
  const res = await fetch(url, { headers: { Authorization: `Bearer ${token}` } })
  if (res.status === 401) cached = null
  if (!res.ok) {
    const body = await res.json().catch(() => ({}))
    const msg = body?.error?.message || ''
    if (res.status === 404) throw new Error('Sheet not found. Check the link.')
    if (res.status === 403) throw new Error('This Google account can’t open that sheet. Share it with the account you signed in with.')
    throw new Error(msg || `Google Sheets error ${res.status}`)
  }
  return res.json()
}

export async function listTabs(spreadsheetId) {
  const data = await call(`${API}/${spreadsheetId}?fields=properties.title,sheets.properties(sheetId,title)`)
  return {
    title: data?.properties?.title || 'Spreadsheet',
    tabs: (data?.sheets || []).map((s) => ({ id: String(s.properties.sheetId), title: s.properties.title })),
  }
}

/** All values in a tab as a 2-D array. Dates come as serial numbers, so the sheet's locale (M/D vs D/M) can't misread them. */
export async function readTab(spreadsheetId, title) {
  const range = encodeURIComponent(`'${title.replace(/'/g, "''")}'`)
  const data = await call(`${API}/${spreadsheetId}/values/${range}?valueRenderOption=UNFORMATTED_VALUE&dateTimeRenderOption=SERIAL_NUMBER`)
  return data?.values || []
}
