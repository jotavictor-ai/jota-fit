// Código de barras e Open Food Facts (sem Firebase), testado em off.test.js. Porte de
// nutritionOpenFoodFacts.js da Praxis, com duas mudanças: produto sem tabela nutricional não vira
// "0 kcal" (vira rascunho para a pessoa digitar o rótulo) e porção em ml fica em ml.
// A consulta sai direto do navegador (o OFF libera CORS); o resultado vira users/{uid}/foods/bc-<código>.

export const OFF_FIELDS = 'product_name,product_name_pt,brands,nutriments,serving_size,serving_quantity,serving_quantity_unit,nutrition_data_per'
// Política do OFF: identificar o app. O navegador não deixa trocar o User-Agent; vai como parâmetro
// (sem cabeçalho extra, a consulta continua "simples": sem preflight de CORS).
export const OFF_APP = 'app_name=JotaFit&app_version=1.0'
export const OFF_TIMEOUT_MS = 8000

// EAN-8, UPC-A, EAN-13 e GTIN-14: só os dígitos.
export function normalizeBarcode(raw) {
  const digits = String(raw ?? '').replace(/\D/g, '')
  if (digits.length < 8 || digits.length > 14) return null
  return digits
}

// Id do alimento no Firestore: 1 leitura acha o cache do código (sem consulta).
export function barcodeFoodId(code) {
  return `bc-${code}`
}

export function offProductUrl(code) {
  return `https://world.openfoodfacts.org/api/v2/product/${encodeURIComponent(code)}.json?fields=${OFF_FIELDS}&${OFF_APP}`
}

function num(value) {
  if (value === undefined || value === null || value === '') return null
  const number = Number(value)
  return Number.isFinite(number) && number >= 0 ? number : null
}

const round1 = (value) => Math.round(value * 10) / 10

// "200ml" -> { amount: 200, unit: 'ml' }; "30 g" -> 30 g; "1 copo (200 ml)" -> 200 ml.
export function parseServing(text) {
  const match = String(text ?? '').match(/([\d]+(?:[.,]\d+)?)\s*(g|gr|ml)\b/i)
  if (!match) return null
  const amount = Number(match[1].replace(',', '.'))
  if (!(amount > 0)) return null
  return { amount, unit: match[2].toLowerCase() === 'ml' ? 'ml' : 'g' }
}

function energyKcal(nutriments, suffix) {
  const kcal = num(nutriments[`energy-kcal_${suffix}`])
  if (kcal != null) return kcal
  const kj = num(nutriments[`energy-kj_${suffix}`]) ?? num(nutriments[`energy_${suffix}`])
  return kj != null ? kj / 4.184 : null
}

const KEYS = { proteinG: 'proteins', carbsG: 'carbohydrates', fatG: 'fat', fiberG: 'fiber' }

function cleanName(product, code) {
  const name = product.product_name_pt || product.product_name || product.generic_name_pt || product.generic_name || ''
  return String(name).replace(/\s+/g, ' ').trim().slice(0, 80) || `Produto ${code}`
}

// Produto do OFF -> alimento do Jota Fit.
// { ok: true, food } ou { ok: false, reason: 'sem-nutrientes', draft } (rascunho para digitar o rótulo).
export function mapOffProduct(product, code) {
  const p = product ?? {}
  const n = p.nutriments ?? {}
  const brand = String(p.brands ?? '').split(',')[0].trim().slice(0, 60) || null
  const base = { name: cleanName(p, code), brand, barcode: code, source: 'off' }

  const quantity = num(p.serving_quantity)
  const parsed = parseServing(p.serving_size)
  const servingAmount = quantity > 0 ? quantity : (parsed?.amount ?? null)
  const per100Unit = String(p.nutrition_data_per ?? '').includes('ml') ? 'ml' : 'g'
  const unitHint = String(p.serving_quantity_unit ?? '').toLowerCase()
  const servingUnit = unitHint === 'ml' || unitHint === 'g' ? unitHint : (parsed?.unit ?? per100Unit)

  const per100 = { kcal: energyKcal(n, '100g') }
  const perServing = { kcal: energyKcal(n, 'serving') }
  for (const [key, off] of Object.entries(KEYS)) {
    per100[key] = num(n[`${off}_100g`])
    perServing[key] = num(n[`${off}_serving`])
  }

  let values
  let servingLabel
  let servingGrams
  if (servingAmount) {
    // Porção em g/ml conhecida: o rótulo por porção ou os 100 g/ml proporcionais.
    values = {}
    for (const key of ['kcal', ...Object.keys(KEYS)]) {
      values[key] = perServing[key] ?? (per100[key] != null ? (per100[key] * servingAmount) / 100 : null)
    }
    const amount = round1(servingAmount)
    servingLabel = `${new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 }).format(amount)} ${servingUnit}`
    servingGrams = amount
  } else if (perServing.kcal != null && p.serving_size) {
    // Porção sem peso ("1 unidade"): só em porções.
    values = perServing
    servingLabel = String(p.serving_size).replace(/\s+/g, ' ').trim().slice(0, 40)
    servingGrams = null
  } else {
    values = per100
    servingLabel = `100 ${per100Unit}`
    servingGrams = 100
  }

  const missingMacros = values.proteinG == null && values.carbsG == null && values.fatG == null
  if (values.kcal == null || missingMacros) {
    return {
      ok: false,
      reason: 'sem-nutrientes',
      draft: { ...base, servingLabel: servingAmount ? servingLabel : `100 ${per100Unit}`, servingGrams: servingAmount ? servingGrams : 100 },
    }
  }

  return {
    ok: true,
    food: {
      ...base,
      servingLabel,
      servingGrams,
      kcal: Math.round(values.kcal),
      proteinG: round1(values.proteinG ?? 0),
      carbsG: round1(values.carbsG ?? 0),
      fatG: round1(values.fatG ?? 0),
      // Fibra fora do rótulo é comum (refrigerante, doce): conta como 0.
      fiberG: round1(values.fiberG ?? 0),
    },
  }
}

// Consulta ao OFF. { status: 'found', product } | { status: 'not-found' }.
// Sem rede, demora ou erro do servidor: erro com code 'unavailable' (a tela oferece digitar os valores).
export async function fetchOffProduct(code, { fetchImpl = globalThis.fetch?.bind(globalThis), timeoutMs = OFF_TIMEOUT_MS } = {}) {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  try {
    const response = await fetchImpl(offProductUrl(code), { signal: controller.signal, headers: { Accept: 'application/json' } })
    if (response.status === 404) return { status: 'not-found' }
    if (!response.ok) throw Object.assign(new Error(`Open Food Facts HTTP ${response.status}`), { code: 'unavailable' })
    const data = await response.json()
    if (!data || data.status === 0 || !data.product) return { status: 'not-found' }
    return { status: 'found', product: data.product }
  } catch (error) {
    if (error?.code === 'unavailable') throw error
    throw Object.assign(new Error('Sem conexão com o Open Food Facts'), { code: 'unavailable', cause: error })
  } finally {
    clearTimeout(timer)
  }
}
