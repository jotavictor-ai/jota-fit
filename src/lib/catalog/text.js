// Texto do catálogo: busca sem acento e sem caixa, ids estáveis. Sem dependências (roda no build e no app).

const MARKS = /[̀-ͯ]/g

// "Tríceps Testa" -> "triceps testa". Pontuação vira espaço (pull-up -> "pull up").
export function normalize(value) {
  return String(value ?? '')
    .normalize('NFD')
    .replace(MARKS, '')
    .toLowerCase()
    .replace(/[^a-z0-9°]+/g, ' ')
    .trim()
}

export function slugify(value) {
  return normalize(value).replace(/°/g, '').trim().replace(/\s+/g, '-')
}

// Espaços duplicados, "()" vazio e espaço antes de pontuação.
export function tidy(value) {
  return String(value ?? '')
    .replace(/\(\s*\)/g, '')
    .replace(/\s+([),.;:])/g, '$1')
    .replace(/\(\s+/g, '(')
    .replace(/\s+/g, ' ')
    .trim()
}

export function capitalize(value) {
  return value ? value.charAt(0).toUpperCase() + value.slice(1) : value
}
