import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, test } from 'vitest'
import { CURATED } from './aliases.js'
import { buildCatalog, equipmentFor, groupFor, musclesFor, placeFor, stepsFor } from './build.js'
import { EQUIPMENT, GROUP_NAMES, MUSCLES } from './muscles.js'

// Linha no formato do export da Praxis.
function row(overrides = {}) {
  return {
    name: 'barbell bench press',
    name_pt: 'Supino reto com barra',
    category: 'strength',
    muscle_group: 'chest',
    equipment: 'barbell',
    tracking_type: 'weight_reps',
    instructions: '',
    is_custom: 0,
    status: 'active',
    source: 'catalog',
    body_part: 'chest',
    target_muscle: 'pectorals',
    secondary_muscles_json: '["triceps","shoulders"]',
    instructions_json: '{"en":["Lie on the bench.","Press the bar up."],"pt":[]}',
    catalog_external_id: '0025',
    ...overrides,
  }
}

function custom(overrides = {}) {
  return row({
    name_pt: null,
    category: 'calisthenics',
    muscle_group: '',
    equipment: '',
    tracking_type: 'reps',
    is_custom: 1,
    source: 'custom',
    body_part: null,
    target_muscle: null,
    secondary_muscles_json: null,
    instructions_json: null,
    catalog_external_id: null,
    ...overrides,
  })
}

const primaryOf = (overrides) => musclesFor(row(overrides)).primary

describe('mapeamento músculo -> react-body-highlighter', () => {
  test.each([
    ['pectorals', ['chest']],
    ['lats', ['upper-back']],
    ['upper back', ['upper-back']],
    ['traps', ['trapezius']],
    ['delts', ['front-deltoids']],
    ['deltoids', ['front-deltoids']],
    ['biceps', ['biceps']],
    ['triceps', ['triceps']],
    ['forearms', ['forearm']],
    ['abs', ['abs']],
    ['obliques', ['obliques']],
    ['quads', ['quadriceps']],
    ['hamstrings', ['hamstring']],
    ['glutes', ['gluteal']],
    ['calves', ['calves']],
    ['adductors', ['adductor']],
    ['abductors', ['abductors']],
    ['spine', ['lower-back']],
    ['serratus anterior', ['obliques']],
    ['levator scapulae', ['neck']],
    ['cardiovascular system', []],
  ])('%s -> %j', (target, expected) => {
    expect(primaryOf({ name: 'x', name_pt: 'x', target_muscle: target, secondary_muscles_json: '[]' })).toEqual(expected)
  })

  test('deltoide em exercício posterior vira back-deltoids', () => {
    expect(primaryOf({ name: 'dumbbell rear lateral raise', target_muscle: 'delts' })).toEqual(['back-deltoids'])
    expect(primaryOf({ name: 'lever seated reverse fly', target_muscle: 'delts' })).toEqual(['back-deltoids'])
    expect(primaryOf({ name: 'dumbbell lateral raise', target_muscle: 'delts' })).toEqual(['front-deltoids'])
  })

  test('ombro secundário em exercício de costas é o posterior', () => {
    const { secondary } = musclesFor(row({ name: 'barbell shrug', target_muscle: 'traps', body_part: 'back', secondary_muscles_json: '["shoulders"]' }))
    expect(secondary).toEqual(['back-deltoids'])
  })

  test('secundários mapeados, sem repetir o primário nem termo sem desenho', () => {
    const { primary, secondary } = musclesFor(
      row({ target_muscle: 'pectorals', secondary_muscles_json: '["triceps","shoulders","chest","hip flexors","core"]' }),
    )
    expect(primary).toEqual(['chest'])
    expect(secondary).toEqual(['triceps', 'front-deltoids', 'abs'])
  })

  test('sem target_muscle usa muscle_group em português: o primeiro é o alvo', () => {
    const muscles = musclesFor(custom({ name: 'Front Lever Hold assistido', muscle_group: 'Latíssimo, core, escápulas' }))
    expect(muscles).toEqual({ primary: ['upper-back'], secondary: ['abs'] })
    expect(musclesFor(custom({ muscle_group: 'Ombro posterior, manguito' })).primary).toEqual(['back-deltoids'])
    expect(musclesFor(custom({ muscle_group: 'Core posterior' })).primary).toEqual(['lower-back'])
    expect(musclesFor(custom({ muscle_group: 'abdômen infra e flexores do quadril' }))).toEqual({ primary: ['abs'], secondary: [] })
    expect(musclesFor(custom({ muscle_group: 'Posterior, glúteo' }))).toEqual({ primary: ['hamstring'], secondary: ['gluteal'] })
  })

  test('sem nada, herda do item do catálogo ligado; por último, body_part', () => {
    const linked = row({ name: 'pull-up', target_muscle: 'lats', secondary_muscles_json: '["biceps"]' })
    expect(musclesFor(custom({ name: 'Barra Fixa' }), linked)).toEqual({ primary: ['upper-back'], secondary: ['biceps'] })
    expect(musclesFor(row({ target_muscle: null, muscle_group: '', body_part: 'lower legs' })).primary).toEqual(['calves'])
  })

  test('todo músculo gerado é chave válida do desenho', () => {
    const terms = ['pectorals', 'lats', 'delts', 'spine', 'levator scapulae', 'serratus anterior', 'abductors', 'adductors']
    for (const target of terms) {
      const { primary, secondary } = musclesFor(row({ target_muscle: target, secondary_muscles_json: '["rotator cuff","wrists","groin","sternocleidomastoid"]' }))
      for (const key of [...primary, ...secondary]) expect(MUSCLES).toContain(key)
    }
  })
})

describe('grupo, equipamento e local', () => {
  test('grupo pelo músculo principal', () => {
    expect(groupFor(row(), ['chest'])).toBe('Peito')
    expect(groupFor(row(), ['upper-back'])).toBe('Costas')
    expect(groupFor(row(), ['back-deltoids'])).toBe('Ombros')
    expect(groupFor(row(), ['hamstring'])).toBe('Posterior de coxa')
    expect(groupFor(row(), ['adductor'])).toBe('Glúteos')
    expect(groupFor(row(), ['calves'])).toBe('Panturrilha')
  })

  test('cardio e skills ganham do músculo', () => {
    expect(groupFor(row({ category: 'cardio', target_muscle: 'cardiovascular system' }), [])).toBe('Cardio')
    expect(groupFor(row({ category: 'skill' }), ['abs'])).toBe('Calistenia e skills')
    expect(groupFor(row({ name: 'front lever', name_pt: 'Frontal lever', category: 'calisthenics' }), ['abs'])).toBe('Calistenia e skills')
    expect(groupFor(custom({ name: 'Tuck Planche Hold assistida' }), ['front-deltoids'])).toBe('Calistenia e skills')
    expect(groupFor(row({ name: 'push-up', name_pt: 'Flexão', category: 'calisthenics' }), ['chest'])).toBe('Peito')
  })

  test.each([
    ['body weight', 'Peso corporal'],
    ['dumbbell', 'Halter'],
    ['barbell', 'Barra'],
    ['ez barbell', 'Barra EZ'],
    ['leverage machine', 'Máquina'],
    ['sled machine', 'Máquina'],
    ['cable', 'Polia'],
    ['resistance band', 'Elástico'],
    ['kettlebell', 'Kettlebell'],
    ['smith machine', 'Smith'],
    ['stability ball', 'Outro'],
  ])('equipamento %s -> %s', (raw, expected) => {
    expect(equipmentFor(row({ equipment: raw }))).toBe(expected)
  })

  test('equipamento em português dos exercícios próprios: vale o primeiro citado', () => {
    expect(equipmentFor(custom({ equipment: 'Barra/halter', category: 'strength' }))).toBe('Barra')
    expect(equipmentFor(custom({ equipment: 'Halter/barra', category: 'strength' }))).toBe('Halter')
    expect(equipmentFor(custom({ equipment: 'Barra + elástico' }))).toBe('Peso corporal')
    expect(equipmentFor(custom({ equipment: 'barra EZ ou halteres', category: 'strength' }))).toBe('Barra EZ')
    expect(equipmentFor(custom({ equipment: 'Paralelas + elástico' }))).toBe('Paralelas')
    expect(equipmentFor(custom({ equipment: 'Polia alta + triângulo' }))).toBe('Polia')
    expect(equipmentFor(custom({ equipment: 'Banco Scott / apoio' }))).toBe('Banco')
    expect(equipmentFor(custom({ equipment: 'Argolas' }))).toBe('Argolas')
    expect(equipmentFor(custom({ equipment: 'colchonete' }))).toBe('Peso corporal')
    expect(equipmentFor(custom({ equipment: '' }), row({ equipment: 'cable' }))).toBe('Polia')
  })

  test('local: o que dá para fazer em casa vale para os dois', () => {
    expect(placeFor('Peso corporal')).toBe('ambos')
    expect(placeFor('Halter')).toBe('ambos')
    expect(placeFor('Elástico')).toBe('ambos')
    expect(placeFor('Máquina')).toBe('academia')
    expect(placeFor('Polia')).toBe('academia')
    expect(placeFor('Outro', 'tire')).toBe('academia')
  })
})

describe('passos', () => {
  test('português quando existe, inglês quando falta', () => {
    expect(stepsFor(row({ instructions_json: '{"en":["Push."],"pt":["Empurre."]}' }))).toEqual({ steps: ['Empurre.'], stepsLang: 'pt' })
    expect(stepsFor(row())).toEqual({ steps: ['Lie on the bench.', 'Press the bar up.'], stepsLang: 'en' })
  })

  test('texto livre dos próprios vira passos por frase, com o idioma detectado', () => {
    expect(stepsFor(custom({ instructions: 'Negativa ~2-3s. Ombro deprimido + lean. ≤5 reps limpas.' }))).toEqual({
      steps: ['Negativa ~2-3s.', 'Ombro deprimido + lean.', '≤5 reps limpas.'],
      stepsLang: 'pt',
    })
    expect(stepsFor(custom({ instructions: 'Press the body up with straight arms. Band = assistance.' })).stepsLang).toBe('en')
    expect(stepsFor(custom({ instructions: '' }))).toEqual({ steps: [], stepsLang: 'pt' })
  })
})

describe('buildCatalog', () => {
  const rows = [
    row(),
    row({ name: 'barbell bench press', name_pt: 'Supino', catalog_external_id: '9999' }),
    row({ name: 'sled 45в° leg press (side pov)', name_pt: 'Sled 45в° leg press (lateral pov)', catalog_external_id: '1463' }),
    row({ name: 'forward lunge (male)', name_pt: 'Forward afundo ()', target_muscle: 'glutes', catalog_external_id: '3470' }),
    row({ name: 'run', name_pt: 'Run', category: 'cardio', target_muscle: 'cardiovascular system', equipment: 'body weight', tracking_type: 'duration', catalog_external_id: '0685' }),
    custom({ name: 'Barra fixa smoke', status: 'archived' }),
    custom({ name: 'Barra fixa smoke2' }),
    custom({ name: 'Treino costas — academia nova (sem detalhe)', muscle_group: 'Costas' }),
    custom({ name: 'Supino reto com barra', muscle_group: 'peitoral', equipment: 'Barra', category: 'strength' }),
    custom({ name: 'Front Lever Hold assistido', muscle_group: 'Latíssimo, core', equipment: 'Paralelas + elástico', tracking_type: 'duration', instructions: 'Sustentar a linha.' }),
  ]
  const curated = [{ ext: '0025', name: 'Supino reto com barra', aliases: ['supino', 'supino reto'] }, { ext: '0685', name: 'Corrida', aliases: ['corrida'], tracking: 'duration' }]
  const { items, report } = buildCatalog(rows, curated)
  const byName = (name) => items.find((item) => item.name === name)

  test('fora: arquivado, teste (smoke), registro solto e variante de câmera', () => {
    const names = items.map((item) => item.name)
    expect(names.some((name) => /smoke/i.test(name))).toBe(false)
    expect(names).not.toContain('Treino costas — academia nova (sem detalhe)')
    expect(names.some((name) => /pov/i.test(name))).toBe(false)
    expect(report.excluded).toHaveLength(4)
  })

  test('curadoria troca o nome e dá os apelidos; o próprio da Praxis com o mesmo nome sai', () => {
    const bench = byName('Supino reto com barra')
    expect(bench.aliases).toEqual(['supino', 'supino reto'])
    expect(bench.nameEn).toBe('barbell bench press')
    expect(items.filter((item) => item.name === 'Supino reto com barra')).toHaveLength(1)
    expect(report.duplicates).toEqual(['Supino reto com barra'])
  })

  test('ids estáveis e únicos: slug do inglês, com o id externo quando o nome repete', () => {
    const ids = items.map((item) => item.id)
    expect(new Set(ids).size).toBe(ids.length)
    expect(ids).toContain('barbell-bench-press-0025')
    expect(ids).toContain('barbell-bench-press-9999')
    expect(byName('Corrida').id).toBe('run')
    expect(byName('Front Lever Hold assistido').id).toBe('front-lever-hold-assistido')
    expect(buildCatalog(rows, curated).items.map((item) => item.id)).toEqual(ids)
  })

  test('idByRow: cada linha da Praxis aponta para o id do item (a duplicata, para o item que ficou)', () => {
    const withIds = rows.map((item, index) => ({ ...item, id: `r${index}` }))
    const built = buildCatalog(withIds, curated)
    const idOf = (name) => built.items.find((item) => item.name === name).id
    expect(built.idByRow.r0).toBe('barbell-bench-press-0025')
    expect(built.idByRow.r1).toBe('barbell-bench-press-9999')
    expect(built.idByRow.r4).toBe(idOf('Corrida'))
    // "Supino reto com barra" próprio da Praxis saiu como duplicata: vale o do catálogo.
    expect(built.idByRow.r8).toBe('barbell-bench-press-0025')
    expect(built.idByRow.r9).toBe('front-lever-hold-assistido')
    // Fora do catálogo (pov, smoke, arquivado, registro solto): sem id.
    for (const id of ['r2', 'r5', 'r6', 'r7']) expect(built.idByRow[id]).toBeUndefined()
    expect(built.items).toEqual(items)
  })

  test('nomes limpos: sem "(male)", sem "()" vazio e com o ° certo', () => {
    expect(byName('Forward afundo').nameEn).toBe('forward lunge')
  })

  test('cardio: sem músculo principal, grupo Cardio', () => {
    expect(byName('Corrida')).toMatchObject({ group: 'Cardio', primary: [], tracking: 'duration', place: 'ambos' })
  })

  test('próprio da Praxis vira item completo, com passos em português', () => {
    expect(byName('Front Lever Hold assistido')).toMatchObject({
      nameEn: null,
      group: 'Calistenia e skills',
      primary: ['upper-back'],
      secondary: ['abs'],
      view: 'posterior',
      focus: 'upper',
      equipment: 'Paralelas',
      place: 'ambos',
      tracking: 'duration',
      steps: ['Sustentar a linha.'],
      stepsLang: 'pt',
    })
  })

  test('cada item tem exatamente os campos do contrato', () => {
    for (const item of items) {
      expect(Object.keys(item).sort()).toEqual(
        ['aliases', 'equipment', 'focus', 'group', 'id', 'name', 'nameEn', 'place', 'primary', 'secondary', 'steps', 'stepsLang', 'tracking', 'view'].sort(),
      )
    }
  })
})

describe('public/catalog/exercises.v1.json (gerado e commitado)', () => {
  const file = readFileSync(resolve(import.meta.dirname, '../../../public/catalog/exercises.v1.json'), 'utf8')
  const { items, count, version } = JSON.parse(file)

  test('versão, contagem e ids únicos', () => {
    expect(version).toBe(1)
    expect(count).toBe(items.length)
    expect(items.length).toBeGreaterThan(1300)
    expect(new Set(items.map((item) => item.id)).size).toBe(items.length)
    for (const item of items) expect(item.id).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/)
  })

  test('sem nenhuma URL de mídia', () => {
    expect(file).not.toMatch(/https?:\/\//)
    expect(file).not.toMatch(/\.(gif|mp4|png|jpe?g|webp)\b/i)
    for (const item of items) expect(Object.keys(item).some((key) => /gif|url|image|video|media/i.test(key))).toBe(false)
  })

  test('sem arquivados, sem lixo de teste e sem mojibake', () => {
    expect(file).not.toMatch(/smoke/i)
    expect(file).not.toMatch(/в°|\(\)|\(male\)|\(female\)/)
  })

  test('valores dentro do vocabulário do app', () => {
    for (const item of items) {
      expect(GROUP_NAMES).toContain(item.group)
      expect(EQUIPMENT).toContain(item.equipment)
      expect(['casa', 'academia', 'ambos']).toContain(item.place)
      expect(['reps', 'weight_reps', 'duration', 'distance']).toContain(item.tracking)
      expect(['anterior', 'posterior']).toContain(item.view)
      expect(['upper', 'mid', 'lower']).toContain(item.focus)
      for (const key of [...item.primary, ...item.secondary]) expect(MUSCLES).toContain(key)
      if (item.group !== 'Cardio') expect(item.primary.length).toBeGreaterThan(0)
      expect(item.name.trim()).toBe(item.name)
      expect(item.name.length).toBeGreaterThan(0)
    }
  })

  test('todos os grupos têm exercício', () => {
    for (const group of GROUP_NAMES) expect(items.some((item) => item.group === group)).toBe(true)
  })

  test('toda a curadoria chegou ao arquivo com nome e apelidos', () => {
    for (const entry of CURATED) {
      const item = items.find((candidate) => candidate.name === entry.name)
      expect(item, entry.name).toBeTruthy()
      expect(item.aliases).toEqual(entry.aliases)
    }
  })
})
