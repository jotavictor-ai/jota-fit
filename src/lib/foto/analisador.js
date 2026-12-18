// Analisador de refeição por foto usando Firebase AI Logic (Gemini Developer API).
// A chamada real só existe com VITE_FOTO_IA=ligado (e fora do modo teste em DEV).
import { round1 } from '@/lib/food/quantity.js'
import {
  CONFIANCAS,
  FAIXAS_ITEM,
  FOTO_IA_MODELO,
  MAX_ITENS_FOTO,
  MAX_NOME_ITEM,
  isFotoIaLigada,
  isModoAnaliseTeste,
} from './config.js'

export class FotoAnaliseError extends Error {
  constructor(code, message, options) {
    super(message, options)
    this.name = 'FotoAnaliseError'
    this.code = code
  }
}

export const PROMPT_REFEICAO = [
  'Analise a foto desta refeição e identifique os alimentos visíveis.',
  'Responda apenas em JSON no formato solicitado, com nomes curtos em português do Brasil.',
  'Estime gramas, kcal, proteína, carboidrato e gordura para a porção visível no prato.',
  'Use confiança alta quando o alimento e a porção estiverem claros, media quando houver dúvida moderada e baixa quando for difícil estimar.',
  'Se não houver comida visível na imagem, devolva uma lista vazia em itens.',
].join(' ')

const EXEMPLO_TESTE = Object.freeze([
  Object.freeze({
    nome: 'Arroz branco cozido',
    gramas: 150,
    kcal: 192,
    proteina: 3.8,
    carboidrato: 42.2,
    gordura: 0.4,
    confianca: 'alta',
  }),
  Object.freeze({
    nome: 'Peito de frango grelhado',
    gramas: 140,
    kcal: 223,
    proteina: 44.8,
    carboidrato: 0,
    gordura: 3.5,
    confianca: 'alta',
  }),
  Object.freeze({
    nome: 'Feijão carioca cozido',
    gramas: 100,
    kcal: 76,
    proteina: 4.8,
    carboidrato: 13.6,
    gordura: 0.5,
    confianca: 'media',
  }),
  Object.freeze({
    nome: 'Salada verde com tomate',
    gramas: 60,
    kcal: 14,
    proteina: 0.7,
    carboidrato: 2.8,
    gordura: 0.1,
    confianca: 'baixa',
  }),
])

export function respostaExemploTeste() {
  return {
    itens: EXEMPLO_TESTE.map((item) => ({ ...item })),
    exemplo: true,
  }
}

export function criarSchemaRefeicao(Schema) {
  return Schema.object({
    properties: {
      itens: Schema.array({
        items: Schema.object({
          properties: {
            nome: Schema.string({ description: 'Nome curto do alimento em português' }),
            gramas: Schema.number({ description: 'Peso estimado em gramas' }),
            kcal: Schema.number({ description: 'Calorias totais da porção estimada' }),
            proteina: Schema.number({ description: 'Proteína em gramas na porção' }),
            carboidrato: Schema.number({ description: 'Carboidrato em gramas na porção' }),
            gordura: Schema.number({ description: 'Gordura em gramas na porção' }),
            confianca: Schema.enumString({ enum: [...CONFIANCAS] }),
          },
        }),
      }),
    },
  })
}

function normalizarConfianca(valor) {
  if (typeof valor !== 'string') return null
  const limpo = valor
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
  return CONFIANCAS.includes(limpo) ? limpo : null
}

function validarNumero(valor, campo) {
  if (typeof valor !== 'number' || !Number.isFinite(valor)) {
    throw new FotoAnaliseError(
      'foto/resposta-invalida',
      'A análise voltou em um formato inesperado. Tente de novo.',
    )
  }
  const [min, max] = FAIXAS_ITEM[campo]
  if (valor < min || valor > max) {
    throw new FotoAnaliseError(
      'foto/fora-de-faixa',
      'A estimativa veio com valores fora do esperado. Tente outra foto ou registre manualmente.',
    )
  }
  return valor
}

function validarItem(bruto) {
  if (!bruto || typeof bruto !== 'object' || Array.isArray(bruto)) {
    throw new FotoAnaliseError(
      'foto/resposta-invalida',
      'A análise voltou em um formato inesperado. Tente de novo.',
    )
  }
  if (typeof bruto.nome !== 'string') {
    throw new FotoAnaliseError(
      'foto/resposta-invalida',
      'A análise voltou sem o nome de um dos alimentos. Tente de novo.',
    )
  }
  const nome = bruto.nome.replace(/\s+/g, ' ').trim().slice(0, MAX_NOME_ITEM)
  if (!nome) {
    throw new FotoAnaliseError(
      'foto/resposta-invalida',
      'A análise voltou sem o nome de um dos alimentos. Tente de novo.',
    )
  }
  const gramas = validarNumero(bruto.gramas, 'gramas')
  const kcal = validarNumero(bruto.kcal, 'kcal')
  const proteina = validarNumero(bruto.proteina, 'proteina')
  const carboidrato = validarNumero(bruto.carboidrato, 'carboidrato')
  const gordura = validarNumero(bruto.gordura, 'gordura')
  const confianca = normalizarConfianca(bruto.confianca)
  if (!confianca) {
    throw new FotoAnaliseError(
      'foto/resposta-invalida',
      'A análise voltou com confiança inválida. Tente de novo.',
    )
  }
  return {
    nome,
    gramas: Math.round(gramas),
    kcal: Math.round(kcal),
    proteina: round1(proteina),
    carboidrato: round1(carboidrato),
    gordura: round1(gordura),
    confianca,
  }
}

// Valida e limita a resposta da IA (até 12 itens, nomes curtos, números dentro das faixas).
export function validarRespostaRefeicao(bruto) {
  let dados = bruto
  if (typeof dados === 'string') {
    const texto = dados.trim()
    if (!texto) {
      throw new FotoAnaliseError(
        'foto/resposta-invalida',
        'A análise voltou vazia. Tente tirar outra foto.',
      )
    }
    try {
      dados = JSON.parse(texto)
    } catch {
      throw new FotoAnaliseError(
        'foto/resposta-invalida',
        'Não consegui ler a resposta da análise. Tente de novo.',
      )
    }
  }

  let lista
  if (Array.isArray(dados)) {
    lista = dados
  } else if (dados && typeof dados === 'object' && Array.isArray(dados.itens)) {
    lista = dados.itens
  } else {
    throw new FotoAnaliseError(
      'foto/resposta-invalida',
      'A análise voltou em um formato inesperado. Tente de novo.',
    )
  }

  if (lista.length === 0) {
    throw new FotoAnaliseError(
      'foto/sem-alimentos',
      'Não consegui identificar alimentos nessa foto. Tente tirar mais de perto e com boa luz.',
    )
  }

  return lista.slice(0, MAX_ITENS_FOTO).map(validarItem)
}

function validarImagemEntrada(imagem) {
  if (!imagem || typeof imagem !== 'object') {
    throw new FotoAnaliseError('foto/imagem-invalida', 'Escolha uma foto antes de analisar.')
  }
  if (typeof imagem.base64 !== 'string' || !imagem.base64.trim()) {
    throw new FotoAnaliseError('foto/imagem-invalida', 'A imagem não pôde ser preparada para análise.')
  }
  if (typeof imagem.mimeType !== 'string' || !imagem.mimeType.toLowerCase().startsWith('image/')) {
    throw new FotoAnaliseError('foto/imagem-invalida', 'Formato de imagem inválido para análise.')
  }
}

export function criarAnalisadorFirebase({
  modelId = FOTO_IA_MODELO,
  loadSdk,
  getFirebaseApp,
} = {}) {
  return async function executarFirebaseAi(imagem) {
    if (typeof loadSdk !== 'function') {
      throw new FotoAnaliseError(
        'foto/servico-indisponivel',
        'O analisador da IA não está disponível neste ambiente.',
      )
    }
    const sdk = await loadSdk()
    const app = getFirebaseApp ? await getFirebaseApp() : (await import('@/lib/firebase')).db.app
    const ai = sdk.getAI(app, { backend: new sdk.GoogleAIBackend() })
    const model = sdk.getGenerativeModel(ai, {
      model: modelId,
      generationConfig: {
        responseMimeType: 'application/json',
        responseSchema: criarSchemaRefeicao(sdk.Schema),
        maxOutputTokens: 1024,
      },
    })
    const response = await model.generateContent([
      PROMPT_REFEICAO,
      {
        inlineData: {
          data: imagem.base64,
          mimeType: imagem.mimeType,
        },
      },
    ])
    const text = response?.response?.text?.()
    return { bruto: text, exemplo: false }
  }
}

function mapearErroExecucao(error) {
  if (error instanceof FotoAnaliseError) return error
  if (error?.name === 'AbortError') {
    return new FotoAnaliseError('foto/cancelada', 'Análise cancelada.')
  }
  const msg = String(error?.message ?? '').toLowerCase()
  const code = String(error?.code ?? '').toLowerCase()
  if (
    code.includes('unavailable') ||
    code.includes('network') ||
    msg.includes('network') ||
    msg.includes('failed to fetch') ||
    msg.includes('offline')
  ) {
    return new FotoAnaliseError(
      'foto/sem-internet',
      'Sem conexão para analisar a foto. Confira a internet e tente de novo.',
      { cause: error },
    )
  }
  return new FotoAnaliseError(
    'foto/servico-indisponivel',
    'Não consegui analisar a foto agora. Tente de novo em instantes.',
    { cause: error },
  )
}

// Interface principal: devolve { itens: [{ nome, gramas, kcal, proteina, carboidrato, gordura, confianca }], exemplo }.
export async function analisarRefeicao(imagem, { executor, env = import.meta.env, signal } = {}) {
  validarImagemEntrada(imagem)
  if (signal?.aborted) {
    throw new FotoAnaliseError('foto/cancelada', 'Análise cancelada.')
  }

  let resposta
  try {
    if (typeof executor === 'function') {
      resposta = await executor(imagem, { signal })
    } else if (!isFotoIaLigada(env)) {
      throw new FotoAnaliseError('foto/desligada', 'O registro por foto ainda está em breve.')
    } else if (env?.DEV && typeof globalThis.__JOTAFIT_FOTO_ANALISADOR__ === 'function') {
      resposta = await globalThis.__JOTAFIT_FOTO_ANALISADOR__(imagem, { signal })
    } else if (isModoAnaliseTeste(env)) {
      resposta = respostaExemploTeste()
    } else if (import.meta.env.VITE_FOTO_IA === 'ligado') {
      // Import estático protegido pela flag de build para o chunk firebase/ai só entrar quando a IA for ligada.
      const { criarAnalisadorFirebasePadrao } = await import('./firebase-ai.js')
      resposta = await criarAnalisadorFirebasePadrao()(imagem, { signal })
    } else {
      throw new FotoAnaliseError('foto/desligada', 'O registro por foto ainda está em breve.')
    }
  } catch (error) {
    throw mapearErroExecucao(error)
  }

  if (signal?.aborted) {
    throw new FotoAnaliseError('foto/cancelada', 'Análise cancelada.')
  }

  const exemplo = Boolean(resposta && typeof resposta === 'object' && !Array.isArray(resposta) && resposta.exemplo)
  const bruto =
    resposta && typeof resposta === 'object' && !Array.isArray(resposta) && 'bruto' in resposta
      ? resposta.bruto
      : resposta
  const itens = validarRespostaRefeicao(bruto)
  return { itens, exemplo }
}
