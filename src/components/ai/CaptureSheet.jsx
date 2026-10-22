'use client'

import { useRef, useState } from 'react'
import { Camera, ImagePlus, Loader2, Mic, MicOff, Sparkles, X } from 'lucide-react'
import { useFinance } from '../../context/FinanceContext'
import { Button, Sheet } from '../ui'
import useSpeech from '../../hooks/useSpeech'
import { captureContext, photoToPayload, postAI, resolveAction } from '../../lib/aiClient'
import ActionCard from './ActionCard'

const LANGS = [{ value: 'en-US', label: 'EN' }, { value: 'bn-BD', label: 'বাংলা' }]

/**
 * Add anything by talking, typing or taking a photo. One AI call per "Read it";
 * the result is a set of cards to check and confirm.
 *
 * @param hint 'card_statement' to read a photo as a credit card bill
 */
export default function CaptureSheet({ open, onClose, hint, title = 'Add with AI' }) {
  const finance = useFinance()
  const camRef = useRef(null)
  const galleryRef = useRef(null)
  const [text, setText] = useState('')
  const [photo, setPhoto] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [note, setNote] = useState('')
  const [actions, setActions] = useState([])
  const [lang, setLang] = useState(() => { try { return localStorage.getItem('livio_voice_lang') || 'en-US' } catch { return 'en-US' } })

  const speech = useSpeech((t) => setText((prev) => (prev ? `${prev} ${t}` : t)))

  const pickPhoto = async (e) => {
    const f = e.target.files?.[0]
    e.target.value = ''
    if (!f) return
    setError('')
    try { setPhoto(await photoToPayload(f)) } catch (err) { setError(err.message) }
  }

  const read = async () => {
    if (!text.trim() && !photo) return
    setBusy(true); setError(''); setNote('')
    try {
      const out = await postAI('/api/ai/capture', {
        text, hint, context: captureContext(finance),
        image: photo ? { mimeType: photo.mimeType, data: photo.data } : undefined,
      })
      const list = (out.actions || []).map((a) => ({ ...resolveAction(a, finance), _id: Math.random().toString(36).slice(2) }))
      setActions(list)
      setNote(out.note || (list.length ? '' : 'Nothing to add was found. Add more detail and try again.'))
    } catch (err) {
      setError(err.message)
    }
    setBusy(false)
  }

  const remove = (id) => setActions((l) => l.filter((x) => x._id !== id))
  const setVoiceLang = (v) => { setLang(v); try { localStorage.setItem('livio_voice_lang', v) } catch { /* private mode */ } }

  return (
    <Sheet open={open} onClose={onClose} title={title}>
      <div className="flex flex-col gap-3">
        <p className="text-xs" style={{ color: 'var(--text-2)' }}>
          {hint === 'card_statement'
            ? 'Photograph the bill or statement — Livio reads the statement balance, minimum due, due date and outstanding.'
            : 'Say or type it — "lunch 450 with City card", "salary 60000 to bank", "paid card bill 12000" — or photograph a receipt.'}
        </p>

        <div className="relative">
          <textarea
            value={speech.listening ? speech.interim || text : text}
            onChange={(e) => setText(e.target.value)}
            rows={3}
            placeholder={speech.listening ? 'Listening…' : 'e.g. Bazar 1250 cash, Uber 320 with card yesterday'}
            className="w-full resize-none rounded-2xl px-3.5 py-3 pr-12 text-sm outline-none"
            style={{ background: 'var(--input-bg)', border: `1px solid ${speech.listening ? 'var(--accent)' : 'var(--card-border)'}`, color: 'var(--text-1)' }}
          />
          {speech.supported && (
            <button type="button" onClick={() => (speech.listening ? speech.stop() : speech.start(lang))}
              className="absolute right-2 top-2 w-9 h-9 rounded-xl flex items-center justify-center"
              style={{ background: speech.listening ? 'var(--danger)' : 'rgba(var(--accent-rgb),0.12)', color: speech.listening ? '#fff' : 'var(--accent)' }}
              aria-label={speech.listening ? 'Stop listening' : 'Speak'}>
              {speech.listening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input ref={camRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={pickPhoto} />
          <input ref={galleryRef} type="file" accept="image/*" className="hidden" onChange={pickPhoto} />
          <Button size="sm" variant="secondary" onClick={() => camRef.current?.click()}><Camera className="w-3.5 h-3.5" /> Camera</Button>
          <Button size="sm" variant="secondary" onClick={() => galleryRef.current?.click()}><ImagePlus className="w-3.5 h-3.5" /> Photo</Button>
          {speech.supported && (
            <div className="ml-auto flex gap-1">
              {LANGS.map((l) => (
                <button key={l.value} type="button" onClick={() => setVoiceLang(l.value)}
                  className="px-2 py-1 rounded-lg text-[11px] font-bold"
                  style={{ background: lang === l.value ? 'rgba(var(--accent-rgb),0.12)' : 'transparent', color: lang === l.value ? 'var(--accent)' : 'var(--text-3)' }}>
                  {l.label}
                </button>
              ))}
            </div>
          )}
        </div>

        {photo && (
          <div className="relative w-28">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={photo.preview} alt="Selected" className="w-28 h-28 object-cover rounded-xl" style={{ border: '1px solid var(--card-border)' }} />
            <button type="button" onClick={() => setPhoto(null)} className="absolute -top-2 -right-2 w-6 h-6 rounded-full flex items-center justify-center"
              style={{ background: 'var(--danger)', color: '#fff' }} aria-label="Remove photo"><X className="w-3.5 h-3.5" /></button>
          </div>
        )}

        {(speech.error || error) && <p className="text-xs font-semibold" style={{ color: 'var(--danger)' }}>{speech.error || error}</p>}

        <Button onClick={read} disabled={busy || (!text.trim() && !photo)} full>
          {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
          {busy ? 'Reading…' : 'Read it'}
        </Button>

        {note && <p className="text-xs" style={{ color: 'var(--text-2)' }}>{note}</p>}
        {actions.map((a) => (
          <ActionCard key={a._id} action={a} onDiscard={() => remove(a._id)} />
        ))}
      </div>
    </Sheet>
  )
}
