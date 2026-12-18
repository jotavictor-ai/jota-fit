import { useEffect, useRef, useState } from 'react'
import { copyText, shareOrCopy } from '@/lib/share'

const SHARE_MESSAGES = {
  copied: 'Link copiado.',
  shared: null,
  cancelled: null,
  failed: 'Não deu para copiar. Toque e segure no link para copiar.',
}

export function useClubShareFeedback() {
  const [result, setResult] = useState(null)
  const timer = useRef(null)

  useEffect(() => () => clearTimeout(timer.current), [])

  function show(next) {
    clearTimeout(timer.current)
    setResult(next)
    if (next !== 'failed') timer.current = setTimeout(() => setResult(null), 2500)
  }

  return {
    result,
    message: result ? SHARE_MESSAGES[result] : null,
    copy: async (url) => show(await copyText(url)),
    share: async (payload) => show(await shareOrCopy(payload)),
  }
}
