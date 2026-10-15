// Texto de cada pergunta da ficha: a bolha (title) e a linha de apoio embaixo (hint). `coach`: primeiro nome do
// personal; `weighedToday`: já há peso de hoje (o da ficha não entra no gráfico de novo); `editing`: corrigindo
// uma resposta (o gráfico de peso não muda).
export const QUESTIONS = {
  objetivo: { title: 'Qual é o seu objetivo principal?', hint: () => 'Dá para mudar depois.' },
  experiencia: { title: 'Há quanto tempo você treina?', hint: () => null },
  dias: { title: 'Quantos dias por semana dá para treinar?', hint: () => 'Conte só os dias que dá mesmo. Constância vale mais que volume.' },
  tempo: { title: 'Quanto tempo você tem por treino?', hint: () => 'Contando o aquecimento.' },
  local: { title: 'Onde você vai treinar?', hint: () => 'Pode marcar mais de um.' },
  limitacoes: {
    title: 'Alguma lesão, dor ou limitação?',
    hint: ({ coach }) => (coach ? `${coach} adapta os exercícios.` : 'Fica na sua ficha para montar o treino com cuidado.'),
  },
  sobre: { title: 'Agora um pouco sobre você', hint: ({ coach }) => `Para calcular suas metas. ${coach ? `Só você e ${coach} veem.` : 'Só você vê.'}` },
  peso: {
    title: 'Quanto você pesa hoje?',
    hint: ({ weighedToday, editing }) => {
      if (editing) return 'Muda só a ficha. O gráfico de peso fica como está.'
      return weighedToday ? 'O peso de hoje já está no seu gráfico; aqui ele vai para a ficha.' : 'Entra também no seu gráfico de peso.'
    },
  },
  alimentacao: { title: 'Alguma preferência na alimentação?', hint: () => 'Opcional. Ajuda a montar a dieta.' },
}

