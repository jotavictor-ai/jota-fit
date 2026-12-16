// Mapa muscular clicável + filtro de equipamento (HTML gerado no build). Dono: frente do mapa. FUNDAÇÃO: stub.
// Assinaturas CONGELADAS: renderBodyMap(ctx, { skills, selected? }) e renderEquipmentFilter(ctx, { skills }) => string.
export function renderBodyMap(ctx, { skills, selected = [] } = {}) {
  return `<section data-bodymap data-selected="${selected.join(' ')}" data-count="${skills.length}"></section>`
}

export function renderEquipmentFilter(ctx, { skills } = {}) {
  const keys = [...new Set(skills.flatMap((skill) => skill.equipment ?? []))]
  return `<section data-equipment-filter>${keys.map((key) => `<button type="button" data-equipment-option="${key}">${ctx.equipmentLabel(key)}</button>`).join('')}</section>`
}
