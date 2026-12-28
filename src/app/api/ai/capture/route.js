import { actionsPrompt, budget, gemini, sanitizeActions } from '../../../../lib/aiServer'

/**
 * Turn a photo (receipt, invoice, bank SMS screenshot, card statement) and/or
 * a sentence into records to confirm. One model call per capture; the image is
 * downscaled in the browser before it gets here, so a photo costs about as
 * much as a paragraph of text.
 */
const MAX_IMAGE_CHARS = 3_000_000 // base64, ~2.2 MB — well under the 4.5 MB body cap
const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif', 'application/pdf']

export async function POST(req) {
  const gate = await budget(req)
  if (gate.error) return gate.error
  try {
    const { text, image, hint, context } = await req.json()
    const parts = []
    if (image?.data) {
      if (!IMAGE_TYPES.includes(image.mimeType) || String(image.data).length > MAX_IMAGE_CHARS) {
        return Response.json({ error: 'File too large (max ~2 MB) or not a photo/PDF.' }, { status: 400 })
      }
      parts.push({ inlineData: { mimeType: image.mimeType, data: image.data } })
    }
    const said = String(text || '').trim().slice(0, 2000)
    if (said) parts.push({ text: said })
    if (!parts.length) return Response.json({ error: 'Say, type or photograph something.' }, { status: 400 })
    const isDoc = image?.mimeType === 'application/pdf' || hint === 'bank_statement'
    if (hint === 'card_statement') parts.push({ text: 'This is a credit card statement. Return one card_statement action.' })
    else if (isDoc) {
      parts.push({ text: 'This is a bank or card statement. Return one expense/income action per transaction line (debits = expense, credits = income; skip opening/closing balance rows). If it is a credit card bill, also return one card_statement action with its summary.' })
    }

    const system = `You read receipts, bills, bank messages and credit card statements for a personal finance app, and turn them into records.
${actionsPrompt(context)}

Respond with JSON only: {"actions": [ ... ], "note": "one short sentence for the user, e.g. what you read or what was unclear"}.`

    const out = await gemini(gate.key, {
      system,
      contents: [{ role: 'user', parts }],
      json: true,
      maxTokens: isDoc ? 6000 : 1200,
      temperature: 0.1,
    })
    return Response.json({
      actions: sanitizeActions(out?.actions, context?.today, isDoc ? 80 : 10),
      note: String(out?.note || '').slice(0, 300),
    })
  } catch (err) {
    console.error('[AI capture]', err)
    return Response.json({ error: err.message || 'AI service error' }, { status: err.status || 500 })
  }
}
