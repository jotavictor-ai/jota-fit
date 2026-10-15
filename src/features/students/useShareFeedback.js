import { useEffect, useRef, useState } from 'react'
import { copyText, shareOrCopy } from '@/lib/share'

const MESSAGES = {
  copied: 'Link copiado.',
  shared: null,
  cancelled: null,
  failed: 'Não deu para copiar. Toque e segure no link para copiar.',
}

// Estado curto de "Copiado" + mensagem para leitor de tela.
export function useShareFeedback() {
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
    message: result ? MESSAGES[result] : null,
    copy: async (url) => show(await copyText(url)),
    share: async (payload) => show(await shareOrCopy(payload)),
  }
}
