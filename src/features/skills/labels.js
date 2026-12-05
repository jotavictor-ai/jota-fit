// Textos e cores das telas de skills (fora dos componentes, para o recarregamento rápido do Vite).
import { formatAttempt, missingPrereqs } from '@/lib/skills/model'
import { formatDayMonth } from '@/lib/training/dates'

// Texto curto do estado (leitores de tela e legendas).
export const STATE_LABEL = {
  conquistada: 'Conquistada',
  aguardando: 'Aguardando validação',
  em_progresso: 'Em progresso',
  disponivel: 'Disponível',
  bloqueada: 'Bloqueada',
}

// Quem ainda não registrou nada começa por aqui; depois, "Próxima".
export function nextLabelFor(view) {
  return Object.keys(view.progress.skills).length === 0 ? 'Comece aqui' : 'Próxima'
}

// "Precisa de Barra fixa e Paralela" (no máximo duas; mais que isso, "e mais 1").
function needsText(skills) {
  const names = skills.map((skill) => skill.name)
  if (names.length <= 2) return names.join(' e ')
  return `${names.slice(0, 2).join(', ')} e mais ${names.length - 2}`
}

// O que a linha do caminho diz do estado (e o leitor de tela também).
export function stateText({ skill, state, entry, view, coachName }) {
  if (state === 'conquistada') return entry?.achievedAt ? `Conquistada em ${formatDayMonth(entry.achievedAt)}` : 'Conquistada'
  if (state === 'aguardando') return coachName ? `Aguardando ${coachName} validar` : 'Aguardando validação'
  if (state === 'em_progresso') return entry?.best ? `Melhor: ${formatAttempt(skill, entry.best)}` : 'Em progresso'
  if (state === 'bloqueada') {
    const missing = missingPrereqs(view.catalog, skill, view.progress)
    return missing.length ? `Precisa de ${needsText(missing)}` : STATE_LABEL.bloqueada
  }
  return STATE_LABEL.disponivel
}

// Cor da trilha (tom de ouro do catálogo): `tone` = "matiz saturação% luz%".
export function trackColor(track, alpha = 1) {
  return `hsl(${track?.tone ?? '41 92% 58%'} / ${alpha})`
}

export const CONSEQUENCE_NOTICE = 'Muita gente destrava esta treinando outras.'

export function attemptLabel(skill, attempt) {
  if (!attempt) return ''
  const value = formatAttempt(skill, attempt)
  return attempt.assist?.length ? value : `${value} · sem elástico`
}
