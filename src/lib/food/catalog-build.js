// Catálogo base de alimentos (sem Firebase): roda no build (scripts/build-food-catalog.mjs) e nos testes.
// Fonte: seed BR da Praxis (valores típicos por porção, aproximações de TACO/USDA/rótulos) + apelidos
// curtos do Jota Fit. Ids mantidos (`seed_*`): a migração dos registros da Praxis (fase 6) casa por eles.
import { FOOD_ALIASES } from './aliases.js'

const num = (value) => {
  const number = Number(value)
  return Number.isFinite(number) && number >= 0 ? Math.round(number * 10) / 10 : 0
}

export function buildFoodCatalog(rows, { aliases = FOOD_ALIASES } = {}) {
  const items = []
  const seen = new Set()
  const skipped = []
  for (const row of rows) {
    const id = String(row.id ?? '').trim()
    const name = String(row.name ?? '').replace(/\s+/g, ' ').trim()
    if (!id || !name || seen.has(id)) {
      skipped.push(id || name || '?')
      continue
    }
    seen.add(id)
    const grams = Number(row.serving_grams ?? row.servingGrams)
    const item = {
      id,
      name: name.slice(0, 80),
      servingLabel: String(row.serving_label ?? row.servingLabel ?? '100 g').trim().slice(0, 40) || '100 g',
      servingGrams: Number.isFinite(grams) && grams > 0 ? grams : null,
      kcal: Math.round(num(row.kcal)),
      proteinG: num(row.protein_g ?? row.proteinG),
      carbsG: num(row.carbs_g ?? row.carbsG),
      fatG: num(row.fat_g ?? row.fatG),
      fiberG: num(row.fiber_g ?? row.fiberG),
      aliases: [...new Set(aliases[id] ?? [])],
    }
    if (row.brand) item.brand = String(row.brand).trim().slice(0, 60)
    items.push(item)
  }
  const orphanAliases = Object.keys(aliases).filter((id) => !seen.has(id))
  return { items, report: { skipped, orphanAliases } }
}
