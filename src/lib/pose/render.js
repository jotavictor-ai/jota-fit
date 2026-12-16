// Figura de pose: recebe a pose (YAML da skill) e o estado, devolve o SVG em texto. Puro (sem DOM, sem React):
// o gerador das páginas públicas e o app usam a mesma função.
// FUNDAÇÃO (A.N.A.): desenho provisório (um círculo e uma linha). A frente das figuras troca o miolo, mantendo
// a assinatura e os nomes exportados abaixo.

export const POSE_STATES = ['bloqueada', 'disponivel', 'em_progresso', 'conquistada']

const escape = (text) => String(text).replace(/[&<>"]/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[char])

// options: { state = 'disponivel', title, size (px do lado, opcional), idSuffix (único por página) }
// Sem pose (skill ainda sem figura) devolve null: quem chama mostra outra coisa.
export function renderPoseSvg(pose, { state = 'disponivel', title = '', size, idSuffix = '' } = {}) {
  if (!pose) return null
  const dims = size ? ` width="${size}" height="${size}"` : ''
  const id = `pose-t${idSuffix}`
  return `<svg class="jf-pose jf-pose--${state}" viewBox="0 0 200 200"${dims} role="img" aria-labelledby="${id}" xmlns="http://www.w3.org/2000/svg"><title id="${id}">${escape(title)}</title><circle cx="100" cy="60" r="14" fill="none" stroke="currentColor" stroke-width="8"/><path d="M100 74 V150" stroke="currentColor" stroke-width="8" stroke-linecap="round"/></svg>`
}
