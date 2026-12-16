// Formato da figura de pose guardada no YAML da skill (campo `pose`). Puro: roda no build e no app.
// FUNDAÇÃO (A.N.A.): esta versão só confere que `pose` é um objeto. A frente das figuras define o formato final
// (ângulos de cada articulação, apoio/aparelho) e endurece esta validação, sem mudar a assinatura.

const isRecord = (value) => value !== null && typeof value === 'object' && !Array.isArray(value)

// Devolve a lista de problemas (frases em PT-BR com `at` no começo); vazia quando a pose está boa.
export function validatePose(pose, at) {
  if (!isRecord(pose)) return [`${at}: pose precisa ser um objeto com os ângulos das articulações`]
  return []
}
