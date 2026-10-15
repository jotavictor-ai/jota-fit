import { useCallback, useEffect, useState } from 'react'
import { briefly } from '@/features/food/shared'
import { errorMessage } from '@/lib/errors'
import { LIMITS } from '@/lib/supplements/model'

export function supplementErrorMessage(error) {
  if (error?.code === 'supplements/limit') return `A lista chegou a ${LIMITS.items} itens. Apague algum que você não usa mais.`
  return errorMessage(error)
}

const TIME = new Intl.DateTimeFormat('pt-BR', { hour: '2-digit', minute: '2-digit' })

// Marcação nova, com a hora do toque (chamada só no clique, nunca durante o render).
export function markNow() {
  return { at: Date.now() }
}

// "08:12" (hora do aparelho).
export function formatTime(ms) {
  return ms ? TIME.format(new Date(ms)) : ''
}

// Desfazer a última marcação: { message, undo } por alguns segundos (some sozinho; trocar de tela também).
export function useUndo(ms = 6000) {
  const [current, setCurrent] = useState(null)
  useEffect(() => {
    if (!current) return undefined
    const timer = setTimeout(() => setCurrent(null), ms)
    return () => clearTimeout(timer)
  }, [current, ms])
  const offer = useCallback((message, undo) => setCurrent({ id: Date.now(), message, undo }), [])
  const clear = useCallback(() => setCurrent(null), [])
  return { current, offer, clear }
}

// A folha fecha assim que a gravação não foi recusada na hora (limite, permissão): sem internet, ela segue na
// fila do aparelho e a lista já mostra. Recusa tardia: as ações relêem a lista.
export function soon(saving) {
  saving.catch(() => {})
  return briefly(saving)
}
