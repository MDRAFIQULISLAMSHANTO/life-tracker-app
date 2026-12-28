import { actionsPrompt, budget, gemini, sanitizeActions } from '../../../lib/aiServer'

/**
 * Livio AI chat. One call does both jobs: it answers, and if the message
 * records money ("paid 450 for lunch with City card") it also returns
 * structured actions. The app shows those as cards to confirm — nothing is
 * saved by the model.
 */
export async function POST(req) {
  const gate = await budget(req)
  if (gate.error) return gate.error
  try {
    const { messages, financeContext, captureContext } = await req.json()
    if (!Array.isArray(messages) || !messages.length) {
      return Response.json({ error: 'messages array required' }, { status: 400 })
    }
    // The snapshot is built by the client, so bound what reaches the model.
    const snapshot = financeContext ? JSON.stringify(financeContext).slice(0, 6000) : ''

    const system = `You are Livio AI, the assistant inside the user's personal finance and life app. Warm, direct, practical. Keep replies short (1-3 short paragraphs) unless asked for detail. Relate advice to the user's actual numbers.

User's current financial snapshot:
${snapshot || 'No data yet'}

${actionsPrompt(captureContext)}

Respond with JSON only: {"reply": "your message to the user", "actions": [ ... ]}.
"actions" is [] unless the latest user message asks to record something. When there are actions, "reply" is one short sentence like "Here's what I'll add — check and confirm." Do not claim anything was saved.`

    // Gemini wants alternating turns starting with the user; keep the last 12.
    const recent = messages.slice(-12)
    const first = recent.findIndex((m) => m.role === 'user')
    const contents = (first >= 0 ? recent.slice(first) : recent).map((m) => ({
      role: m.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: String(m.content || '').slice(0, 4000) }],
    }))

    const out = await gemini(gate.key, { system, contents, json: true, maxTokens: 2048, temperature: 0.5 })
    return Response.json({
      reply: String(out?.reply || '').trim() || 'Done.',
      actions: sanitizeActions(out?.actions, captureContext?.today),
    })
  } catch (err) {
    console.error('[AI chat]', err)
    return Response.json({ error: err.message || 'AI service error' }, { status: err.status || 500 })
  }
}
