/**
 * Sends email through Resend. Off until RESEND_API_KEY and EMAIL_FROM are set:
 * everything else keeps working, and `sendEmail` just returns false.
 */
const ENDPOINT = process.env.EMAIL_API_URL || 'https://api.resend.com/emails'
const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || 'https://livio.rishanto.com'

export const emailReady = () => !!(process.env.RESEND_API_KEY && process.env.EMAIL_FROM)
const esc = (v) => String(v).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)
/**
 * People choose their own names and project names, and mail apps turn anything
 * like "site.com" into a link. This breaks such text up: no hidden characters,
 * no look-alike dots, no dot or "://" inside a word.
 */
export const noLinks = (v) => String(v).normalize('NFKC').replace(/[\p{Cf}\p{Cc}]/gu, ' ').replace(/[\u3002\u2024\uFE52\uFF0E\uFF61]/g, '.').replace(/:\/\/|(?<=\S)\.(?=\S)/g, ' ')
const oneLine = (v) => String(v).replace(/\s+/g, ' ').trim()

/**
 * @param {{ to: string, subject: string, intro: string, items?: Array<{text, href}>, action: {label, path}, footer?: string, key?: string }} mail
 * `key` stops a repeated request from sending twice. Paths are inside Livio.
 * @returns {Promise<boolean>} whether it was sent. Never throws.
 */
export async function sendEmail({ to, action, footer, key, ...raw }) {
  if (!emailReady() || !to) return false
  const [subject, intro] = [noLinks(raw.subject), noLinks(raw.intro)]
  const items = (raw.items || []).map((i) => ({ ...i, text: noLinks(i.text) }))
  const url = (path) => `${SITE_URL}${path}`
  const why = footer || 'You can turn these emails off in Livio, under Settings, Notifications.'
  const text = [intro, ...items.map((i) => `- ${i.text}`), `${action.label}: ${url(action.path)}`, why].join('\n\n')
  const html = `<div style="font-family:Arial,sans-serif;font-size:16px;line-height:1.5;color:#1f2937;max-width:520px;margin:0 auto;padding:24px 16px">
<p style="margin:0 0 16px">${esc(intro)}</p>
${items.length ? `<ul style="margin:0 0 20px;padding-left:20px">${items.map((i) => `<li style="margin:0 0 8px"><a href="${esc(url(i.href))}" style="color:#1f2937">${esc(i.text)}</a></li>`).join('')}</ul>` : ''}
<p style="margin:0 0 24px"><a href="${esc(url(action.path))}" style="display:inline-block;background:#1f2937;color:#ffffff;text-decoration:none;font-weight:bold;padding:12px 20px;border-radius:10px">${esc(action.label)}</a></p>
<p style="margin:0;font-size:13px;color:#6b7280">${esc(why)}</p></div>`
  try {
    const res = await fetch(ENDPOINT, {
      method: 'POST',
      headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'Content-Type': 'application/json', ...(key ? { 'Idempotency-Key': key } : {}) },
      body: JSON.stringify({ from: process.env.EMAIL_FROM, to: [to], subject: oneLine(subject).slice(0, 200), html, text }),
      signal: AbortSignal.timeout(8000),
    })
    if (!res.ok) console.error('[email] refused:', res.status, (await res.text()).slice(0, 300))
    return res.ok
  } catch (e) {
    console.error('[email] failed:', e?.message || e)
    return false
  }
}
