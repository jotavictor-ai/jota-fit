import { expect, test } from 'vitest'
import { montarPlanilhas } from './planilhas'

const documento = (id, dados) => ({ id, dados })
const vazias = { sessions: [], foodDays: [], weights: [], skills: [] }
const gerar = (colecoes) => montarPlanilhas({ colecoes: { ...vazias, ...colecoes } })

test('todas as planilhas vazias têm cabeçalho, acentos e BOM UTF-8', () => {
  const planilhas = gerar({})
  expect(Object.keys(planilhas)).toEqual(['treino', 'alimentacao', 'peso', 'skills'])
  for (const csv of Object.values(planilhas)) {
    expect([...new TextEncoder().encode(csv).slice(0, 3)]).toEqual([239, 187, 191])
    expect(csv.slice(1).trimEnd().split('\r\n')).toHaveLength(1)
  }
  expect(planilhas.treino).toContain('Repetições')
  expect(planilhas.alimentacao).toContain('Refeição')
})

test('cada série tem sua própria linha, com carga zero, elásticos, altura e conclusão', () => {
  const sets = [
    { reps: 8, weightKg: 0, assist: ['thin', 'medium'], height: 'navel', done: true },
    { reps: 4, done: false },
  ]
  const sessions = [documento('s1', {
    date: '2026-12-03', programName: 'Puxada', dayName: 'Treino "A", cedo', status: 'active',
    exercises: [{ ex: { name: 'Barra explosiva' }, sets }],
  })]
  const linhas = gerar({ sessions }).treino.trimEnd().split('\r\n')
  expect(linhas).toHaveLength(3)
  expect(linhas[1]).toBe('2026-12-03,Puxada,"Treino ""A"", cedo",Em andamento,Barra explosiva,1,Sim,0,8,médio + fino,umbigo,,')
  expect(linhas[2]).toBe('2026-12-03,Puxada,"Treino ""A"", cedo",Em andamento,Barra explosiva,2,Não,,4,,,,')
})

test('cada alimento usa a quantidade e os macros do item, inclusive bebida e porção sem peso', () => {
  const foodDays = [documento('2026-12-04', {
    items: [
      { slot: 'cafe', name: 'Café, "da casa"\ncom leite', qty: { servings: 2, grams: 200 }, per: { label: '100 ml' },
        kcal: 130, proteinG: 6.5, carbsG: 12, fatG: 6, fiberG: 0 },
      { slot: 'almoco', name: 'Feijão', qty: { servings: 1.5 }, per: { label: '1 concha' }, kcal: 150, proteinG: 7 },
    ],
    totals: { kcal: 280 },
  })]
  const csv = gerar({ foodDays }).alimentacao
  expect(csv).toContain('2026-12-04,Café da manhã,"Café, ""da casa""\ncom leite",200,ml,130,6.5,12,6,0\r\n')
  expect(csv).toContain('2026-12-04,Almoço,Feijão,1.5,porções,150,7,,,\r\n')
})

test('peso mantém os decimais e os textos da pessoa ficam como texto na planilha', () => {
  const weights = [documento('2026-12-04', { weightKg: 62.75, note: '=1+1' })]
  expect(gerar({ weights }).peso).toBe("\uFEFFData,Peso (kg),Observação\r\n2026-12-04,62.75,'=1+1\r\n")
})

test('skills distinguem uma tentativa de uma conquista e usam a validação do próprio documento', () => {
  const skills = [documento('progress', { skills: {
    'l-sit': { status: 'conquistada', achievedAt: '2026-11-01' },
    barra: { status: 'em_progresso' },
    'muscle-up-limpo': { status: 'aguardando_tecnica', achievedAt: '2026-12-01', validatedBy: { uid: 'joao', name: 'João' } },
    pendente: { status: 'aguardando_tecnica', achievedAt: '2026-12-01' },
  } })]
  const csv = gerar({ skills }).skills
  expect(csv).toContain('l-sit,Sim,2026-11-01,\r\n')
  expect(csv).toContain('barra,Não,,\r\n')
  expect(csv).toContain('muscle-up-limpo,Sim,2026-12-01,João\r\n')
  expect(csv).toContain('pendente,Não,,\r\n')
})
