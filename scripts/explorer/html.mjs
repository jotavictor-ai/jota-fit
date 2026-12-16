// Utilitários de HTML do Explorer. CONGELADO (dono: A.N.A.): todas as frentes usam, ninguém edita.
export function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char])
}

// Atributos de cartão de skill que o filtro (músculo e equipamento) lê no navegador. Contrato em FROZEN.md.
export function skillCardAttrs(skill) {
  const muscles = [...(skill.muscles?.primary ?? []), ...(skill.muscles?.secondary ?? [])]
  return `data-skill-card="${escapeHtml(skill.id)}" data-muscles="${escapeHtml(muscles.join(' '))}" data-equipment="${escapeHtml((skill.equipment ?? []).join(' '))}"`
}
