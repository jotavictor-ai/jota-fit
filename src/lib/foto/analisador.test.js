import { describe, expect, test, vi } from 'vitest'
import {
  FotoAnaliseError,
  analisarRefeicao,
  criarAnalisadorFirebase,
  criarSchemaRefeicao,
  respostaExemploTeste,
  validarRespostaRefeicao,
} from './analisador.js'
import { FOTO_IA_MODELO, MAX_ITENS_FOTO, MAX_NOME_ITEM, isFotoIaLigada } from './config.js'

const IMAGEM_OK = { base64: 'AAAA', mimeType: 'image/jpeg' }

function itemValido(overrides = {}) {
  return {
    nome: 'Arroz branco cozido',
    gramas: 150,
    kcal: 192,
    proteina: 3.8,
    carboidrato: 42.2,
    gordura: 0.4,
    confianca: 'alta',
    ...overrides,
  }
}

describe('validarRespostaRefeicao', () => {
  test('aceita resposta JSON válida, normaliza confiança, arredonda números e encurta nome', () => {
    const bruto = JSON.stringify({
      itens: [
        itemValido({
          nome: '  Peito   de frango grelhado com tempero caseiro e ervas finas muito longo mesmo ',
          gramas: 140.4,
          kcal: 222.6,
          proteina: 44.84,
          carboidrato: 0.12,
          gordura: 3.49,
          confianca: 'Média',
        }),
      ],
    })
    const [item] = validarRespostaRefeicao(bruto)
    expect(item.nome.length).toBeLessThanOrEqual(MAX_NOME_ITEM)
    expect(item.nome).not.toMatch(/ {2}/)
    expect(item.gramas).toBe(140)
    expect(item.kcal).toBe(223)
    expect(item.proteina).toBe(44.8)
    expect(item.carboidrato).toBe(0.1)
    expect(item.gordura).toBe(3.5)
    expect(item.confianca).toBe('media')
  })

  test('limita no máximo 12 itens mesmo se a IA devolver mais', () => {
    const muitos = Array.from({ length: 18 }, (_, i) => itemValido({ nome: `Alimento ${i + 1}` }))
    const resultado = validarRespostaRefeicao({ itens: muitos })
    expect(resultado).toHaveLength(MAX_ITENS_FOTO)
    expect(resultado[0].nome).toBe('Alimento 1')
    expect(resultado[11].nome).toBe('Alimento 12')
  })

  test('rejeita resposta inválida (JSON quebrado, tipo errado, nome vazio, confiança inválida)', () => {
    for (const entrada of [
      '',
      'não é json {',
      null,
      {},
      { itens: 'texto' },
      { itens: [itemValido({ nome: '   ' })] },
      { itens: [itemValido({ kcal: '200' })] },
      { itens: [itemValido({ proteina: Number.NaN })] },
      { itens: [itemValido({ confianca: 'certa' })] },
    ]) {
      expect(() => validarRespostaRefeicao(entrada)).toThrow(FotoAnaliseError)
      try {
        validarRespostaRefeicao(entrada)
      } catch (err) {
        expect(err.code).toBe('foto/resposta-invalida')
      }
    }
  })

  test('rejeita resposta fora de faixa com erro honesto', () => {
    for (const fora of [
      itemValido({ gramas: 0 }),
      itemValido({ gramas: 5001 }),
      itemValido({ kcal: -1 }),
      itemValido({ kcal: 5001 }),
      itemValido({ proteina: -0.5 }),
      itemValido({ proteina: 501 }),
      itemValido({ carboidrato: 1001 }),
      itemValido({ gordura: 501 }),
    ]) {
      try {
        validarRespostaRefeicao({ itens: [fora] })
        expect.fail('deveria rejeitar item fora de faixa')
      } catch (err) {
        expect(err).toBeInstanceOf(FotoAnaliseError)
        expect(err.code).toBe('foto/fora-de-faixa')
      }
    }
  })

  test('rejeita lista vazia com código foto/sem-alimentos', () => {
    try {
      validarRespostaRefeicao({ itens: [] })
      expect.fail('deveria rejeitar lista vazia')
    } catch (err) {
      expect(err).toBeInstanceOf(FotoAnaliseError)
      expect(err.code).toBe('foto/sem-alimentos')
    }
  })
})

describe('analisarRefeicao e integração Firebase AI Logic', () => {
  test('feature flag nasce desligada e bloqueia chamada sem executor injetado', async () => {
    expect(isFotoIaLigada({})).toBe(false)
    expect(isFotoIaLigada({ VITE_FOTO_IA: 'desligado' })).toBe(false)
    expect(isFotoIaLigada({ VITE_FOTO_IA: 'ligado' })).toBe(true)

    await expect(analisarRefeicao(IMAGEM_OK, { env: {} })).rejects.toMatchObject({
      code: 'foto/desligada',
    })
  })

  test('em DEV com VITE_FOTO_IA_MODO=teste devolve exemplo marcado sem tocar na rede', async () => {
    const res = await analisarRefeicao(IMAGEM_OK, {
      env: { DEV: true, VITE_FOTO_IA: 'ligado', VITE_FOTO_IA_MODO: 'teste' },
    })
    expect(res.exemplo).toBe(true)
    expect(res.itens.length).toBe(respostaExemploTeste().itens.length)
  })

  test('executor injetado devolve itens validados e respeita abort signal', async () => {
    const executor = vi.fn().mockResolvedValue({
      itens: [itemValido({ nome: 'Ovo cozido', gramas: 100, kcal: 148, proteina: 12.6, carboidrato: 1.2, gordura: 10 })],
      exemplo: true,
    })
    const res = await analisarRefeicao(IMAGEM_OK, { executor })
    expect(executor).toHaveBeenCalledTimes(1)
    expect(res.exemplo).toBe(true)
    expect(res.itens[0].nome).toBe('Ovo cozido')

    const controller = new AbortController()
    controller.abort()
    await expect(analisarRefeicao(IMAGEM_OK, { executor, signal: controller.signal })).rejects.toMatchObject({
      code: 'foto/cancelada',
    })
  })

  test('criarAnalisadorFirebase monta GoogleAIBackend, modelo único e schema JSON (SDK simulado)', async () => {
    const generateContent = vi.fn().mockResolvedValue({
      response: { text: () => JSON.stringify({ itens: [itemValido()] }) },
    })
    const getGenerativeModel = vi.fn().mockReturnValue({ generateContent })
    const getAI = vi.fn().mockReturnValue({ fakeAi: true })
    class FakeGoogleAIBackend {}
    const fakeSchema = {
      object: vi.fn((p) => ({ kind: 'object', ...p })),
      array: vi.fn((p) => ({ kind: 'array', ...p })),
      string: vi.fn((p) => ({ kind: 'string', ...p })),
      number: vi.fn((p) => ({ kind: 'number', ...p })),
      enumString: vi.fn((p) => ({ kind: 'enum', ...p })),
    }

    const schema = criarSchemaRefeicao(fakeSchema)
    expect(schema.kind).toBe('object')

    const executar = criarAnalisadorFirebase({
      loadSdk: async () => ({
        getAI,
        getGenerativeModel,
        GoogleAIBackend: FakeGoogleAIBackend,
        Schema: fakeSchema,
      }),
      getFirebaseApp: async () => ({ name: 'fake-app' }),
    })

    const res = await analisarRefeicao(IMAGEM_OK, { executor: executar })
    expect(getAI).toHaveBeenCalledWith({ name: 'fake-app' }, { backend: expect.any(FakeGoogleAIBackend) })
    expect(getGenerativeModel).toHaveBeenCalledWith(
      { fakeAi: true },
      expect.objectContaining({
        model: FOTO_IA_MODELO,
        generationConfig: expect.objectContaining({
          responseMimeType: 'application/json',
        }),
      }),
    )
    expect(generateContent).toHaveBeenCalledWith([
      expect.any(String),
      { inlineData: { data: 'AAAA', mimeType: 'image/jpeg' } },
    ])
    expect(res.exemplo).toBe(false)
    expect(res.itens).toHaveLength(1)
  })
})
