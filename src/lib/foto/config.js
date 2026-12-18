// Configurações centrais da refeição por foto com IA (frente FOTO-PLANO).

// A chamada de IA nasce DESLIGADA: só liga com VITE_FOTO_IA=ligado no build.
export function isFotoIaLigada(env = import.meta.env) {
  return env?.VITE_FOTO_IA === 'ligado'
}

// Em desenvolvimento local (provas/QA), permite injetar resposta de exemplo marcada como teste sem rede.
export function isModoAnaliseTeste(env = import.meta.env) {
  return Boolean(env?.DEV) && env?.VITE_FOTO_IA_MODO === 'teste'
}

// ID único do modelo Gemini no Firebase AI Logic (Gemini Developer API).
// Troque aqui se o João ou a A.N.A. escolherem outro modelo (ex.: 'gemini-2.5-flash').
export const FOTO_IA_MODELO = 'gemini-2.5-flash-lite'

// Fonte gravada nos itens do dia vindos da foto via buildItem.
// Usa 'texto' porque é aceita hoje em src/lib/food/day.js e firestore.rules;
// a A.N.A. pode trocar nesta constante única quando criar fonte própria para foto.
export const FOTO_FOOD_SOURCE = 'texto'

// Versão do texto de consentimento salva em aiConsent/{uid}.
export const AI_CONSENT_VERSION = '2026-12-v1'

export const MAX_FOTO_LADO = 1024
export const MAX_FOTO_BYTES = 20 * 1024 * 1024
export const FOTO_JPEG_QUALIDADE = 0.82

export const MAX_ITENS_FOTO = 12
export const MAX_NOME_ITEM = 60

export const CONFIANCAS = Object.freeze(['alta', 'media', 'baixa'])

export const FAIXAS_ITEM = Object.freeze({
  gramas: Object.freeze([1, 5000]),
  kcal: Object.freeze([0, 5000]),
  proteina: Object.freeze([0, 500]),
  carboidrato: Object.freeze([0, 1000]),
  gordura: Object.freeze([0, 500]),
})
