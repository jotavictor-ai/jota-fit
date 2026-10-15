import { useEffect, useState } from 'react'
import { errorMessage } from '@/lib/errors'
import { localDateKey } from '@/lib/training/dates'

export const DISCLAIMER = 'Valores aproximados; não substitui nutricionista.'

export function foodErrorMessage(error) {
  if (error?.code === 'food/limit') return 'O dia chegou a 120 itens. Junte alguns ou use outro dia.'
  if (error?.code === 'invalid-argument') return error.message
  return errorMessage(error)
}

// Espera curta pelo que o servidor recusa na hora (limite, permissão) sem prender a tela na fila offline.
export function briefly(promise, ms = 600) {
  return Promise.race([promise, new Promise((resolve) => setTimeout(resolve, ms))])
}

// Mensagem curta que some sozinha (lançou, copiou, salvou).
export function useFlash(ms = 4000) {
  const [flash, setFlash] = useState(null)
  useEffect(() => {
    if (!flash) return undefined
    const timer = setTimeout(() => setFlash(null), ms)
    return () => clearTimeout(timer)
  }, [flash, ms])
  return [flash, setFlash]
}

// "Hoje" que acompanha o relógio: o app aberto ontem à noite e retomado de manhã (PWA em segundo plano)
// passa a lançar no dia certo. Atualiza ao voltar para o app e na virada da meia-noite local.
export function useToday() {
  const [today, setToday] = useState(() => localDateKey())
  useEffect(() => {
    let timer = null
    const refresh = () => setToday(localDateKey())
    const schedule = () => {
      clearTimeout(timer)
      const now = new Date()
      const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 5)
      timer = setTimeout(() => {
        refresh()
        schedule()
      }, midnight - now)
    }
    const onVisible = () => {
      if (document.visibilityState !== 'visible') return
      refresh()
      schedule()
    }
    schedule()
    document.addEventListener('visibilitychange', onVisible)
    window.addEventListener('focus', onVisible)
    return () => {
      clearTimeout(timer)
      document.removeEventListener('visibilitychange', onVisible)
      window.removeEventListener('focus', onVisible)
    }
  }, [])
  return today
}
