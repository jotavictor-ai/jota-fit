import { QUIZ_QUESTIONS } from '@/lib/explorer/placement'

const QUIZ_QUESTION_COPY = Object.fromEntries(
  QUIZ_QUESTIONS.map((item) => [
    `teste_${item.key}`,
    { title: item.label, hint: () => item.hint },
  ]),
)

// Texto de cada pergunta da ficha: a bolha (title) e a linha de apoio embaixo (hint). `coach`: primeiro nome do
// personal; `weighedToday`: já há peso de hoje (o da ficha não entra no gráfico de novo); `editing`: corrigindo
// uma resposta (o gráfico de peso não muda).
export const QUESTIONS = {
  objetivo: { title: 'Qual é o seu objetivo principal?', hint: () => 'Dá para mudar depois.' },
  experiencia: { title: 'Há quanto tempo você treina?', hint: () => null },
  ...QUIZ_QUESTION_COPY,
  teste_meta: {
    title: 'Qual skill você quer buscar primeiro?',
    hint: () => 'Deixamos uma sugerida pelos seus números. Um toque escolhe.',
  },
  teste_resultado: {
    title: 'Seu ponto de partida',
    hint: () => null,
  },
  dias: { title: 'Quantos dias por semana dá para treinar?', hint: () => 'Pense numa semana normal para você.' },
  tempo: { title: 'Quanto tempo você tem por treino?', hint: () => 'Contando o aquecimento.' },
  local: { title: 'Onde você vai treinar?', hint: () => 'Pode marcar mais de um.' },
  limitacoes: {
    title: 'Alguma lesão, dor ou limitação?',
    hint: ({ coach }) => (coach ? `${coach} adapta os exercícios.` : 'Fica na sua ficha para montar o treino com cuidado.'),
  },
  sobre: { title: 'E sobre você?', hint: ({ coach }) => `Para calcular suas metas. ${coach ? `Só você e ${coach} veem.` : 'Só você vê.'}` },
  peso: {
    title: 'Quanto você pesa hoje?',
    hint: ({ weighedToday, editing }) => {
      if (editing) return 'Muda só a ficha. O gráfico de peso fica como está.'
      return weighedToday ? 'O peso de hoje já está no gráfico. Aqui ele fica na sua ficha.' : 'Entra também no seu gráfico de peso.'
    },
  },
  alimentacao: { title: 'Alguma preferência na alimentação?', hint: () => 'Opcional. Ajuda a montar a dieta.' },
}

