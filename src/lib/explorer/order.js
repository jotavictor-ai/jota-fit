// Ordem única dos degraus no Explorer (escada do hub, trilha, teste de 1 minuto): pré-requisito sempre antes da
// skill que depende dele; entre degraus liberados ao mesmo tempo, o de nível menor e depois a ordem do catálogo.
// Ordenar só por nível erra no empate: Flexão escapular (nível 2) exige Flexão (nível 2) e vinha antes dela.

// skills: lista do catálogo (com id, tier, prereqs). Devolve Map id -> posição.
export function levelRank(skills) {
  const order = new Map(skills.map((skill, index) => [skill.id, index]))
  const byId = new Map(skills.map((skill) => [skill.id, skill]))
  const pending = new Map(skills.map((skill) => [skill.id, (skill.prereqs ?? []).filter((id) => byId.has(id)).length]))
  const dependents = new Map(skills.map((skill) => [skill.id, []]))
  for (const skill of skills) for (const id of skill.prereqs ?? []) dependents.get(id)?.push(skill.id)
  const before = (a, b) => byId.get(a).tier - byId.get(b).tier || order.get(a) - order.get(b)
  const ready = skills.filter((skill) => pending.get(skill.id) === 0).map((skill) => skill.id)
  const rank = new Map()
  while (ready.length) {
    ready.sort(before)
    const id = ready.shift()
    rank.set(id, rank.size)
    for (const next of dependents.get(id)) {
      pending.set(next, pending.get(next) - 1)
      if (pending.get(next) === 0) ready.push(next)
    }
  }
  // Ciclo não passa no build do catálogo; se aparecer, o que sobrou vai para o fim na ordem do catálogo.
  for (const skill of skills) if (!rank.has(skill.id)) rank.set(skill.id, rank.size)
  return rank
}

export function byLevelComparator(skills) {
  const rank = levelRank(skills)
  return (a, b) => (rank.get(a) ?? Infinity) - (rank.get(b) ?? Infinity)
}
