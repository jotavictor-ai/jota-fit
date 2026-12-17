import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, test } from 'vitest'
import catalogJson from '../../../public/catalog/skills.v1.json'
import { indexCatalog } from '@/lib/skills/catalog'
import { addAttempt, conquer } from '@/lib/skills/model'
import { CriterionBar } from './CriterionBar'

const catalog = indexCatalog(catalogJson)
const skill = (id) => catalog.byId.get(id)
const render = (props) => renderToStaticMarkup(createElement(CriterionBar, props))

describe('CriterionBar', () => {
  test('renderiza os 5 estados com barra acessível, fração e texto simples', () => {
    const pike = skill('pike-inclinada')
    const unlocked = { skills: { flexao: conquer(null, '2026-09-10') } }

    // 1. Bloqueada
    const blocked = render({ skill: skill('pike-elastico'), progress: { skills: {} }, catalog })
    expect(blocked).toContain('data-state="bloqueada"')
    expect(blocked).toContain('role="progressbar"')
    expect(blocked).toContain('aria-valuenow="0"')
    expect(blocked).toContain('Precisa de Pike com as mãos no alto')

    // 2. Disponível
    const available = render({ skill: pike, progress: unlocked })
    expect(available).toContain('data-state="disponivel"')
    expect(available).toContain('aria-valuenow="0"')
    expect(available).toContain('Nenhuma tentativa ainda')

    // 3. Em progresso
    const prog = addAttempt(pike, null, { date: '2026-10-13', value: 5, sets: 3 })
    const inProgress = render({ skill: pike, progress: { skills: { ...unlocked.skills, [pike.id]: prog } } })
    expect(inProgress).toContain('data-state="em_progresso"')
    expect(inProgress).toContain('aria-valuenow="63"')
    expect(inProgress).toContain('Faltam 3 repetições por série')
    expect(inProgress).toContain('3 × 5')

    // 4. Aguardando validação
    const wall = skill('parada-parede-barriga')
    const won = conquer(addAttempt(wall, null, { date: '2026-10-12', value: 30, sets: 1 }), '2026-10-12')
    const waiting = render({
      skill: wall,
      progress: { skills: { [wall.id]: won } },
      coachSince: '2026-10-01',
      coachName: 'João',
    })
    expect(waiting).toContain('data-state="aguardando"')
    expect(waiting).toContain('aria-valuenow="100"')
    expect(waiting).toContain('Aguardando João validar')
    expect(waiting).toContain(`Os ${wall.xp} XP entram com a validação.`)

    // 5. Conquistada
    const done = render({ skill: wall, progress: { skills: { [wall.id]: won } } })
    expect(done).toContain('data-state="conquistada"')
    expect(done).toContain('aria-valuenow="100"')
    expect(done).toContain('Conquistada em 12 de out')
  })

  test('modo compacto funciona para reutilização em cards externos (frente TREINO)', () => {
    const html = render({
      skill: skill('flexao'),
      progress: { skills: {} },
      label: 'Próximo passo',
      compact: true,
    })
    expect(html).toContain('Próximo passo')
    expect(html).toContain('role="progressbar"')
    expect(html).not.toContain('jf-surface')
  })
})
