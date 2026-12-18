// Fundação da onda social: separação grátis × Pro (FROZEN). A frente FOTO-PLANO implementa a leitura do plano;
// as outras frentes só chamam useAcesso e usam LIMITES. Nomes e formato não mudam sem a A.N.A.
//
// Planos: 'gratis' (padrão de toda conta, inclusive as que já existem), 'pro' (pessoa) e 'equipe' (personal ou
// academia). Ninguém perde o que já usa: tudo o que existia antes de 18/12/2026 é grátis para sempre.

export const PLANOS = Object.freeze(['gratis', 'pro', 'equipe'])

// Recurso -> planos que liberam. Recurso que não está aqui é grátis.
export const RECURSOS = Object.freeze({
  'foto-ia': Object.freeze(['pro', 'equipe']),
  'turma-varias': Object.freeze(['equipe']),
  'turma-grande': Object.freeze(['equipe']),
  'desafio-varios': Object.freeze(['equipe']),
})

// Limites do plano grátis (proposta da A.N.A.; preço e o que é pago são decisão do João).
export const LIMITES = Object.freeze({
  turmasPorPersonalGratis: 1,
  pessoasPorTurmaGratis: 30,
  desafiosAtivosPorTurmaGratis: 1,
  fotosIaPorMesPro: 60,
})

export function liberado(recurso, plano) {
  const planos = RECURSOS[recurso]
  if (!planos) return true
  return planos.includes(plano)
}

// { permitido, plano, carregando }. Stub da fundação: todo mundo grátis e carregado.
export function useAcesso(recurso) {
  const plano = 'gratis'
  return { permitido: liberado(recurso, plano), plano, carregando: false }
}
