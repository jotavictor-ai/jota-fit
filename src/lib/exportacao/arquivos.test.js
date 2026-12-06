import { afterEach, expect, test, vi } from 'vitest'
import { gerarArquivos, guardarResumo, lerResumo } from './arquivos'

const quando = new Date('2026-12-06T06:01:00Z')
const dados = { uid: 'ana', email: 'ana@jotafit.test', perfil: { name: 'Ana' }, colecoes: {
  sessions: [], foodDays: [], weights: [{ id: '2026-12-06', dados: { weightKg: 61.5 } }], skills: [],
} }
afterEach(() => vi.unstubAllGlobals())

test('cinco arquivos prontos para baixar e tamanho calculado em bytes, incluindo o BOM', async () => {
  const { arquivos, resumo } = gerarArquivos(dados, quando)
  expect(arquivos).toHaveLength(5)
  expect(new Set(arquivos.map((a) => a.nome)).size).toBe(5)
  const [json, ...planilhas] = arquivos
  expect(json.blob.type).toBe('application/json')
  expect(json.nome).toMatch(/2026-12-06\.json$/)
  expect(JSON.parse(await json.blob.text())).toMatchObject({ uid: 'ana', contagens: { weights: 1 } })
  for (const arquivo of planilhas) {
    expect(arquivo.nome).toMatch(/2026-12-06\.csv$/)
    expect(arquivo.blob.type).toBe('text/csv')
    expect([...new Uint8Array(await arquivo.blob.slice(0, 3).arrayBuffer())]).toEqual([239, 187, 191])
  }
  const tamanhos = await Promise.all(arquivos.map(async (a) => (await a.blob.arrayBuffer()).byteLength))
  expect(resumo).toEqual({ data: quando.toISOString(), bytes: tamanhos.reduce((soma, n) => soma + n, 0) })
})

test('o aparelho guarda só data e tamanho e consulta a última exportação por conta', () => {
  const salvos = new Map()
  vi.stubGlobal('localStorage', { setItem: (k, v) => salvos.set(k, v), getItem: (k) => salvos.get(k) })
  const { resumo } = gerarArquivos(dados, quando)
  guardarResumo('ana', resumo)
  expect(lerResumo('ana')).toEqual(resumo)
  expect(lerResumo('rui')).toBeNull()
  expect([...salvos.values()].map((v) => JSON.parse(v))).toEqual([resumo])
})

test('dados antigos com entradas vazias não impedem o JSON nem as linhas de planilha que têm registro', async () => {
  const colecoes = { ...dados.colecoes,
    sessions: [{ id: 'antiga', dados: { exercises: [null, { exerciseId: 'barra', sets: [null, { reps: 3 }] }] } }],
    foodDays: [{ id: '2026-07-01', dados: { items: [null, { name: 'Feijão' }] } }],
    skills: [{ id: 'progress', dados: { skills: { barra: null, prancha: { status: 'em_progresso' } } } }],
  }
  const { arquivos } = gerarArquivos({ ...dados, colecoes }, quando)
  const [json, treino, alimentacao, , skills] = await Promise.all(arquivos.map((a) => a.blob.text()))
  expect(JSON.parse(json).colecoes).toEqual(colecoes)
  expect(treino.trim().split('\r\n')).toHaveLength(2)
  expect(treino).toContain('barra,2,,,3,')
  expect(alimentacao.trim().split('\r\n')).toHaveLength(2)
  expect(alimentacao).toContain('Feijão')
  expect(skills).toContain('prancha,Não,,')
})

test('uma preferência local corrompida ou um aparelho com armazenamento bloqueado não impedem o download', () => {
  const { resumo } = gerarArquivos(dados, quando)
  vi.stubGlobal('localStorage', { getItem: () => '{"data":"inválida","bytes":-1}', setItem: () => { throw new Error() } })
  expect(lerResumo('ana')).toBeNull()
  expect(() => guardarResumo('ana', resumo)).not.toThrow()
})
