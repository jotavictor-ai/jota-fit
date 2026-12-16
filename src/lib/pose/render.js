// Figura de pose do Jota Fit: recebe a pose (YAML da skill) e o estado, devolve o SVG em texto.
// Puro (sem DOM, sem React), determinístico, leve (< 4 kB) e autossuficiente (cores com variáveis do tokens.css
// e fallbacks HSL embutidos). Mesmo viewBox fixo (240 × 240) e mesma escala humana em todas as figuras.

import { solvePose } from './kinematics.js'
import { headAndNeckPaths, r1, sideLimbPaths, torsoPath } from './geometry.js'

export const POSE_STATES = ['bloqueada', 'disponivel', 'em_progresso', 'conquistada']

const STATE_LABEL = {
  bloqueada: 'bloqueada',
  disponivel: 'disponível',
  em_progresso: 'em progresso',
  conquistada: 'conquistada',
}

const escape = (text) => String(text).replace(/[&<>"]/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[char])
const safeId = (value) => String(value ?? '').replace(/[^a-zA-Z0-9_-]/g, '')

function stateTheme(state, gradId) {
  if (state === 'bloqueada') {
    const color = 'var(--jf-state-bloqueada, hsl(240 5% 38%))'
    return {
      nearFill: color,
      farFill: color,
      nearOpacity: '0.88',
      farOpacity: '0.52',
      groundStroke: 'hsl(240 5% 26%)',
      groundAccent: null,
      propStroke: 'hsl(240 5% 30%)',
      propFill: 'hsl(240 5% 16%)',
      bandStroke: 'hsl(41 26% 52%)',
      defs: '',
    }
  }
  if (state === 'em_progresso') {
    const color = 'var(--jf-state-em_progresso, hsl(41 92% 58%))'
    return {
      nearFill: color,
      farFill: color,
      nearOpacity: '0.78',
      farOpacity: '0.36',
      groundStroke: 'hsl(240 5% 24%)',
      groundAccent: color,
      propStroke: 'hsl(41 25% 38%)',
      propFill: 'hsl(240 6% 14%)',
      bandStroke: 'hsl(42 96% 68%)',
      defs: '',
    }
  }
  if (state === 'conquistada') {
    const color = 'var(--jf-state-conquistada, hsl(42 96% 66%))'
    const defs = `<defs><linearGradient id="${gradId}" gradientUnits="userSpaceOnUse" x1="0" y1="22" x2="0" y2="214"><stop offset="0%" stop-color="hsl(48 100% 86%)"/><stop offset="48%" stop-color="${color}"/><stop offset="100%" stop-color="hsl(39 92% 52%)"/></linearGradient></defs>`
    return {
      nearFill: `url(#${gradId})`,
      farFill: color,
      nearOpacity: '1',
      farOpacity: '0.50',
      groundStroke: color,
      groundAccent: color,
      propStroke: 'hsl(41 46% 48%)',
      propFill: 'hsl(38 14% 15%)',
      bandStroke: color,
      defs,
    }
  }
  const color = 'var(--jf-state-disponivel, hsl(40 20% 88%))'
  return {
    nearFill: color,
    farFill: color,
    nearOpacity: '1',
    farOpacity: '0.46',
    groundStroke: 'hsl(240 5% 32%)',
    groundAccent: null,
    propStroke: 'hsl(240 5% 38%)',
    propFill: 'hsl(240 6% 14%)',
    bandStroke: 'var(--jf-gold, hsl(41 92% 58%))',
    defs: '',
  }
}

function renderPropsBack(props, shadows, theme, state) {
  const parts = []

  for (const prop of props) {
    if (prop.type === 'chao') {
      const y = r1(prop.y)
      if (state === 'em_progresso' && theme.groundAccent) {
        parts.push(`<line class="jf-pose-line" x1="${r1(prop.x1)}" y1="${y}" x2="${r1(prop.x2)}" y2="${y}" stroke="${theme.groundStroke}" stroke-width="2" stroke-linecap="round"/>`)
        parts.push(`<line class="jf-pose-line" x1="${r1(prop.x1)}" y1="${y}" x2="132" y2="${y}" stroke="${theme.groundAccent}" stroke-width="2.6" stroke-linecap="round"/>`)
        parts.push(`<circle cx="132" cy="${y}" r="2.8" fill="${theme.groundAccent}"/>`)
      } else if (state === 'conquistada') {
        parts.push(`<line class="jf-pose-line" x1="${r1(prop.x1)}" y1="${y}" x2="${r1(prop.x2)}" y2="${y}" stroke="${theme.groundStroke}" stroke-width="2.4" stroke-linecap="round" opacity="0.88"/>`)
      } else {
        const dash = state === 'bloqueada' ? ' stroke-dasharray="4 5" opacity="0.65"' : ' opacity="0.72"'
        parts.push(`<line class="jf-pose-line" x1="${r1(prop.x1)}" y1="${y}" x2="${r1(prop.x2)}" y2="${y}" stroke="${theme.groundStroke}" stroke-width="1.8" stroke-linecap="round"${dash}/>`)
      }
    } else if (prop.type === 'parede') {
      const x = r1(prop.x)
      const slabW = 10
      const rectX = prop.side === 'right' ? x : r1(x - slabW)
      parts.push(`<rect x="${rectX}" y="${r1(prop.y1)}" width="${slabW}" height="${r1(prop.y2 - prop.y1)}" rx="2" fill="${theme.propFill}" opacity="0.78"/>`)
      parts.push(`<line class="jf-pose-line" x1="${x}" y1="${r1(prop.y1)}" x2="${x}" y2="${r1(prop.y2)}" stroke="${theme.propStroke}" stroke-width="2.4" stroke-linecap="round"/>`)
    } else if (prop.type === 'banco') {
      const x = r1(prop.x)
      const y = r1(prop.y)
      const w = r1(prop.width)
      const h = r1(prop.height)
      const legL = r1(prop.x + 8)
      const legR = r1(prop.x + prop.width - 8)
      parts.push(`<rect x="${x}" y="${y}" width="${w}" height="6" rx="2.5" fill="${theme.propFill}" stroke="${theme.propStroke}" stroke-width="1.5"/>`)
      parts.push(`<path d="M${legL} ${r1(prop.y + 6)}V${r1(prop.groundY)}M${legR} ${r1(prop.y + 6)}V${r1(prop.groundY)}" stroke="${theme.propStroke}" stroke-width="2.6" stroke-linecap="round"/>`)
      if (h > 30) {
        const braceY = r1(prop.groundY - h * 0.34)
        parts.push(`<line x1="${legL}" y1="${braceY}" x2="${legR}" y2="${braceY}" stroke="${theme.propStroke}" stroke-width="1.4" opacity="0.65"/>`)
      }
    } else if (prop.type === 'barra') {
      const y = r1(prop.y)
      const x1 = r1(prop.x1)
      const x2 = r1(prop.x2)
      parts.push(`<path class="jf-pose-line" d="M${x1} ${y}H${x2}" stroke="${theme.propStroke}" stroke-width="4" stroke-linecap="round"/>`)
      if (prop.y >= 100 && prop.groundY) {
        // Barra em altura média/alta com o atleta por cima (ex.: muscle-up): postes descendo até o chão.
        parts.push(`<path d="M${r1(prop.x1 + 10)} ${y}V${r1(prop.groundY)}M${r1(prop.x2 - 10)} ${y}V${r1(prop.groundY)}" stroke="${theme.propStroke}" stroke-width="2.2" stroke-linecap="round" opacity="0.48"/>`)
      } else {
        parts.push(`<path d="M${r1(prop.x1 + 10)} ${r1(Math.max(8, prop.y - 16))}V${y}M${r1(prop.x2 - 10)} ${r1(Math.max(8, prop.y - 16))}V${y}" stroke="${theme.propStroke}" stroke-width="2" stroke-linecap="round" opacity="0.55"/>`)
      }
    } else if (prop.type === 'paralelas') {
      if (prop.mode === 'rack') {
        // Duas barras verticais (estrutura do agachamento) em perspectiva: barra distante + barra próxima + topo.
        const x1 = r1(prop.x1)
        const x2 = r1(prop.x2)
        const y1 = r1(prop.y1)
        const y2 = r1(prop.y2)
        const lx = r1(Math.min(prop.x1, prop.x2) - 4)
        const rx = r1(Math.max(prop.x1, prop.x2) + 4)
        parts.push(`<path d="M${x2} ${y1}V${y2}M${lx} ${y1}H${rx}" stroke="${theme.propStroke}" stroke-width="2.4" stroke-linecap="round" opacity="0.5"/>`)
        parts.push(`<line class="jf-pose-line" x1="${x1}" y1="${y1}" x2="${x1}" y2="${y2}" stroke="${theme.propStroke}" stroke-width="3.6" stroke-linecap="round"/>`)
      } else {
        const y = r1(prop.y)
        const x1 = r1(prop.x1)
        const x2 = r1(prop.x2)
        const fy = r1(prop.y - 6)
        // Barra distante em profundidade + barra próxima com suportes até o chão.
        parts.push(`<line x1="${r1(prop.x1 + 8)}" y1="${fy}" x2="${r1(prop.x2 + 6)}" y2="${fy}" stroke="${theme.propStroke}" stroke-width="2.8" stroke-linecap="round" opacity="0.45"/>`)
        parts.push(`<path class="jf-pose-line" d="M${x1} ${y}H${x2}" stroke="${theme.propStroke}" stroke-width="3.6" stroke-linecap="round"/>`)
        parts.push(`<path d="M${r1(prop.x1 + 8)} ${y}V${r1(prop.groundY)}M${r1(prop.x2 - 8)} ${y}V${r1(prop.groundY)}" stroke="${theme.propStroke}" stroke-width="2.4" stroke-linecap="round" opacity="0.72"/>`)
      }
    }
  }

  for (const sh of shadows) {
    parts.push(`<ellipse cx="${r1(sh.cx)}" cy="${r1(sh.cy)}" rx="${r1(sh.rx)}" ry="${r1(sh.ry)}" fill="hsl(0 0% 0%)" opacity="${state === 'bloqueada' ? '0.28' : '0.45'}"/>`)
  }

  return parts.join('')
}

const ELASTIC_STROKE = {
  grosso: 5.0,
  medio: 2.9,
  fino: 1.4,
}

function renderPropsFront(props, theme) {
  const parts = []
  for (const prop of props) {
    if (prop.type !== 'elastico') continue
    const sw = ELASTIC_STROKE[prop.weight] ?? 2.4
    if (prop.mode === 'sling') {
      // Faixa elástica presa nas duas barras verticais passando em curva contínua sob a cintura/quadril.
      const x1 = r1(prop.x1)
      const x2 = r1(prop.x2)
      const y1 = r1(prop.y1)
      const tx = r1(prop.tx)
      const cY = r1(prop.ty + 18)
      parts.push(`<path d="M${x1} ${y1}Q${tx} ${cY} ${x2} ${y1}" fill="none" stroke="${theme.bandStroke}" stroke-width="${sw}" stroke-linecap="round" opacity="0.92"/>`)
    } else {
      const y1 = r1(prop.y1)
      const x2 = r1(prop.x2)
      const y2 = r1(prop.y2)
      const cx = r1((prop.x1 + prop.x2) / 2)
      const cy = r1((prop.y1 + prop.y2) / 2)
      // Duas faixas tensionadas em laço saindo da barra até o apoio no corpo.
      parts.push(`<path d="M${r1(prop.x1 - 2.2)} ${y1}Q${r1(cx - 5)} ${cy} ${r1(prop.x2 - 1.6)} ${y2}Q${x2} ${r1(prop.y2 + 3.2)} ${r1(prop.x2 + 2.2)} ${y2}Q${r1(cx + 4)} ${cy} ${r1(prop.x1 + 2.2)} ${y1}" fill="none" stroke="${theme.bandStroke}" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round" opacity="0.88"/>`)
    }
  }
  return parts.join('')
}

// options: { state = 'disponivel', title, size (px do lado, opcional), idSuffix (único por página) }
// Sem pose (skill ainda sem figura) devolve null: quem chama mostra outra coisa.
export function renderPoseSvg(pose, { state = 'disponivel', title = '', size, idSuffix = '' } = {}) {
  if (!pose) return null
  const activeState = POSE_STATES.includes(state) ? state : 'disponivel'
  const suffix = safeId(idSuffix)
  const titleId = `pose-t${suffix}`
  const descId = `pose-d${suffix}`
  const gradId = `pose-g${suffix}`
  const dims = size ? ` width="${size}" height="${size}"` : ''

  const solved = solvePose(pose)
  const { skeleton, props, shadows, viewBox, groundY } = solved
  const theme = stateTheme(activeState, gradId)

  const far = sideLimbPaths(skeleton.far, skeleton.dir, groundY)
  const near = sideLimbPaths(skeleton.near, skeleton.dir, groundY)
  const torso = torsoPath(skeleton)
  const { neck, head } = headAndNeckPaths(skeleton)

  const accessibleTitle = title || pose.alt || 'Figura de pose'
  const baseDesc = pose.alt && pose.alt !== accessibleTitle ? pose.alt : accessibleTitle
  const accessibleDesc = `${baseDesc.replace(/\.$/, '')}. Estado: ${STATE_LABEL[activeState]}.`

  const backProps = renderPropsBack(props, shadows, theme, activeState)
  const frontProps = renderPropsFront(props, theme)
  const bodyOpen = theme.nearOpacity !== '1' ? `<g opacity="${theme.nearOpacity}">` : ''
  const bodyClose = theme.nearOpacity !== '1' ? '</g>' : ''

  return `<svg class="jf-pose jf-pose--${activeState}" viewBox="0 0 ${viewBox} ${viewBox}"${dims} role="img" aria-labelledby="${titleId} ${descId}" xmlns="http://www.w3.org/2000/svg"><title id="${titleId}">${escape(accessibleTitle)}</title><desc id="${descId}">${escape(accessibleDesc)}</desc>${theme.defs}${backProps}<g class="jf-pose-body">${bodyOpen}<g class="jf-pose-far" fill="${theme.farFill}" opacity="${theme.farOpacity}"><path d="${far.leg}"/><path d="${far.arm}"/></g><g class="jf-pose-near" fill="${theme.nearFill}"><path d="${torso}${neck}${head}"/><path d="${near.leg}"/><path d="${near.arm}"/></g>${bodyClose}</g>${frontProps}</svg>`
}
