import { isSlot, slotLabel } from '../food/day.js'
import { unitOf } from '../food/quantity.js'
import { isAchieved } from '../skills/model.js'
import { assistLabel, heightLabel } from '../training/assist.js'

function celula(valor) {
  if (valor == null) return ''
  let texto = String(valor)
  // Planilhas podem interpretar nomes e observações como fórmulas, mesmo dentro de aspas.
  if (typeof valor === 'string' && /^(?:[\t\r\n]|\s*[=+@-])/.test(texto)) texto = "'" + texto
  return /[",\r\n]/.test(texto) ? '"' + texto.replaceAll('"', '""') + '"' : texto
}

function csv(cabecalho, linhas) {
  const texto = [cabecalho.join(',')]
  for (const linha of linhas) texto.push(linha.map(celula).join(','))
  return '\uFEFF' + texto.join('\r\n') + '\r\n'
}

const SITUACAO = { active: 'Em andamento', done: 'Concluído', discarded: 'Descartado' }
const SIM_NAO = { true: 'Sim', false: 'Não' }
const lista = (valor) => Array.isArray(valor) ? valor : []

function* series(sessoes) {
  for (const { dados } of sessoes) {
    for (const exercicio of lista(dados.exercises)) {
      for (const [indice, serie] of lista(exercicio?.sets).entries()) {
        if (!serie || typeof serie !== 'object') continue
        yield [
          dados.date, dados.programName, dados.dayName, SITUACAO[dados.status] ?? dados.status,
          exercicio.ex?.name ?? exercicio.exerciseId, indice + 1, SIM_NAO[serie.done],
          serie.weightKg, serie.reps, assistLabel(serie.assist), heightLabel(serie.height), serie.durationSec, serie.distanceM,
        ]
      }
    }
  }
}

function* alimentos(dias) {
  for (const { id, dados } of dias) {
    for (const item of lista(dados.items)) {
      if (!item || typeof item !== 'object') continue
      const medida = item.qty?.grams
      const unidade = medida != null ? unitOf(item.per) : item.qty?.servings != null ? 'porções' : ''
      yield [
        dados.date ?? id, isSlot(item.slot) ? slotLabel(item.slot) : item.slot, item.name, medida ?? item.qty?.servings, unidade,
        item.kcal, item.proteinG, item.carbsG, item.fatG, item.fiberG,
      ]
    }
  }
}

function* skills(documentos) {
  for (const { dados } of documentos) {
    for (const [id, entrada] of Object.entries(dados.skills ?? {})) {
      if (!entrada) continue
      const conquistada = isAchieved(entrada)
      yield [id, conquistada ? 'Sim' : 'Não', conquistada ? entrada.achievedAt : '', entrada.validatedBy?.name || entrada.validatedBy?.uid]
    }
  }
}

export function montarPlanilhas({ colecoes }) {
  return {
    treino: csv(
      ['Data', 'Programa', 'Treino', 'Situação do treino', 'Exercício', 'Série', 'Feita', 'Carga (kg)', 'Repetições', 'Elástico', 'Altura', 'Duração (s)', 'Distância (m)'],
      series(colecoes.sessions),
    ),
    alimentacao: csv(
      ['Data', 'Refeição', 'Alimento', 'Quantidade', 'Unidade', 'Energia (kcal)', 'Proteínas (g)', 'Carboidratos (g)', 'Gorduras (g)', 'Fibras (g)'],
      alimentos(colecoes.foodDays),
    ),
    peso: csv(['Data', 'Peso (kg)', 'Observação'], colecoes.weights.map(({ id, dados }) => [dados.date ?? id, dados.weightKg, dados.note])),
    skills: csv(['Skill (ID)', 'Conquistada', 'Data da conquista', 'Validada por'], skills(colecoes.skills)),
  }
}
