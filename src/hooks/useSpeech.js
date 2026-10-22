'use client'

import { useCallback, useEffect, useRef, useState } from 'react'

/**
 * Speech to text in the browser (Web Speech API). Free — it never touches the
 * AI key; the transcript is sent like typed text. Chrome, Edge, Samsung
 * Internet and Safari support it; Firefox does not, so `supported` hides the
 * mic there.
 *
 * @param {(text: string) => void} onFinal called once with the full transcript
 */
export default function useSpeech(onFinal) {
  const [supported, setSupported] = useState(false)
  const [listening, setListening] = useState(false)
  const [interim, setInterim] = useState('')
  const [error, setError] = useState('')
  const recRef = useRef(null)
  const finalRef = useRef('')
  const cbRef = useRef(onFinal)
  useEffect(() => { cbRef.current = onFinal }, [onFinal])

  useEffect(() => {
    setSupported(typeof window !== 'undefined' && !!(window.SpeechRecognition || window.webkitSpeechRecognition))
    return () => recRef.current?.abort?.()
  }, [])

  const start = useCallback((lang = 'en-US') => {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition
    if (!SR) { setError('Voice input is not supported in this browser.'); return }
    recRef.current?.abort?.()
    const rec = new SR()
    rec.lang = lang
    rec.interimResults = true
    rec.continuous = false
    rec.maxAlternatives = 1
    finalRef.current = ''
    rec.onresult = (e) => {
      let live = ''
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const t = e.results[i][0].transcript
        if (e.results[i].isFinal) finalRef.current += t
        else live += t
      }
      setInterim(finalRef.current + live)
    }
    rec.onerror = (e) => {
      setError(e.error === 'not-allowed' ? 'Microphone permission was denied.' : e.error === 'no-speech' ? 'Didn’t catch that — try again.' : `Voice error: ${e.error}`)
    }
    rec.onend = () => {
      setListening(false)
      const text = finalRef.current.trim()
      setInterim('')
      if (text) cbRef.current?.(text)
    }
    setError('')
    setListening(true)
    recRef.current = rec
    rec.start()
  }, [])

  const stop = useCallback(() => recRef.current?.stop?.(), [])

  return { supported, listening, interim, error, start, stop }
}
