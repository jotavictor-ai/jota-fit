import { clsx } from 'clsx'
import { twMerge } from 'tailwind-merge'

export function cn(...inputs) {
  return twMerge(clsx(inputs))
}

// "João Victor Gonçalves" -> "JV"; e-mail vira a primeira letra.
export function initials(name, email) {
  const words = (name ?? '').trim().split(/\s+/).filter(Boolean)
  if (words.length >= 2) return (words[0][0] + words[1][0]).toUpperCase()
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase()
  return (email ?? '?').trim().charAt(0).toUpperCase() || '?'
}

export function firstName(name) {
  return (name ?? '').trim().split(/\s+/)[0] ?? ''
}

export function greeting(date = new Date()) {
  const hour = date.getHours()
  if (hour < 5) return 'Boa noite'
  if (hour < 12) return 'Bom dia'
  if (hour < 18) return 'Boa tarde'
  return 'Boa noite'
}

export function todayLabel(date = new Date()) {
  const text = new Intl.DateTimeFormat('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' }).format(date)
  return text.charAt(0).toUpperCase() + text.slice(1)
}

// Celular/tablet: login do Google por redirect (popup costuma ser bloqueado ou abre aba solta).
export function prefersRedirect(env = globalThis) {
  const coarse = env.matchMedia?.('(pointer: coarse)').matches ?? false
  const ua = env.navigator?.userAgent ?? ''
  return coarse || /Android|iPhone|iPad|iPod|Mobile/i.test(ua)
}

// "22 de outubro" (com o ano só se não for o ano corrente). Escrita pendente (sem data) vira ''.
export function dayMonth(ms, now = new Date()) {
  if (ms == null) return ''
  const date = new Date(ms)
  const options = { day: 'numeric', month: 'long' }
  if (date.getFullYear() !== now.getFullYear()) options.year = 'numeric'
  return new Intl.DateTimeFormat('pt-BR', options).format(date)
}

export function plural(count, one, many) {
  return `${count} ${count === 1 ? one : many}`
}
