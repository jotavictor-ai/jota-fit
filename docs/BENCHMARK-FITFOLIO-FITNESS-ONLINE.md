# Benchmark: Fitfolio e Fitness Online

> **Histórico do benchmark de outubro.** A tabela de entregas e as decisões pendentes do passe Fitfolio estão no PRD conferido em 06/12/2026, base `42c6d0e`. [Entregas](PRD-JOTA-FIT-APP.md#7-fases-só-construção-e-validação) · [Ideias em espera](PRD-JOTA-FIT-APP.md#ideias-em-espera-decisão-do-joão)

Data: 2026-10-15. Pedido do João: tratar os dois como referência de onboarding, visual dos exercícios, séries e organização em cards e abas. Este documento é a auditoria; o que entra no produto está no PRD (seção 2.2 e fases).

Fontes: páginas das duas lojas (App Store BR e Google Play), 30 prints do Fitness Online e 21 do Fitfolio lidos tela a tela, sites oficiais, teste do TechTudo (jun/2026) e **358 avaliações recentes da App Store BR** (108 do Fitfolio, 250 do Fitness Online). Prints de referência guardados fora do git em `.agent-context/refs/` (são de terceiros).

## Números

| | Fitness Online | Fitfolio |
|---|---|---|
| Quem faz | Fitness Online LLC (internacional, 17 idiomas) | Matheus Gobbi (BR, lançado em 2025) |
| Base | 5 mi+ no Android, 4,7 com 81 mil avaliações | 75 mil+ downloads, 4,9 |
| Preço | R$ 14,90/mês ou R$ 139,90/ano | US$ 9,99/mês ou US$ 99,99/ano |
| Nota nas 250/108 avaliações lidas | 74% com 4–5 estrelas | 85% com 5 estrelas |
| Visual | Claro, teal, ilustração anatômica 3D | Escuro, preto + laranja, tipografia display |
| Foco real | **Execução do treino** (biblioteca, sessão, relatórios, Apple Watch) | **Diário + comunidade** (registro, evolução, feed, ranking) |

Leitura: o Fitness Online é a referência de **treino**; o Fitfolio é a referência de **visual escuro e de sensação de progresso**. Um usuário do Fitfolio escreveu que amou o design, mas não largou o Fitness Online por causa das estatísticas e do Apple Watch. O Jota Fit quer as duas coisas.

## Fitness Online: o que faz bem

1. **Biblioteca por grupo muscular em cards grandes.** Cada grupo (Peito, Costas, Pernas, Glúteos, Ombros) é um card largo, escuro, com o corpo anatômico e o músculo em vermelho. Busca no topo e filtro.
2. **Lista do dia.** Card de topo com anel de % do dia, "dia de treino 3 · exercícios funcionais" e duração estimada (~2h25). Cada linha tem thumb anatômico com o músculo destacado, nome, esquema compacto `3 × 15 × 6 kg` (ou `20 min` no cardio), % feito e chevron. **Bi-set marcado por uma linha vertical ligando os dois exercícios.** CTA enorme e fixo "Começar treino".
3. **Sessão.** Topo "2/10 Peito" e cronômetro. Imagem grande do exercício. "Peso recomendado: 12 kg". Três anéis lado a lado: **repetições necessárias (15), descanso (0:51) e séries feitas (2/3)**. Botões de trocar exercício e de informação.
4. **Detalhe do exercício em abas:** Informações, Músculos, Histórico. Instruções em cards numerados. Salvar e ver vídeo.
5. **Painel em abas no topo** (Painel, Treinos, Dieta, Nutrição). Card do programa com nível, local, dias por semana e treinos concluídos. "Próximo treino" com anel. **Cronograma do mês com o % feito e o nome do treino em cada dia.**
6. **Relatórios em abas** (Estatísticas, Músculos, Medidas) com período (Último, Semana, Mês, Geral). **Mapa muscular com % do volume por músculo**, rosca por grupo, gráfico de carga e repetições com "Melhor resultado 100 kg, +12,5 kg".
7. **Fim de programa vira celebração:** troféu, "último dia do plano Iniciante concluído", botões Reiniciar e "Iniciar nível avançado".
8. **Filtros por chips:** local (casa, academia, ao ar livre), músculos, equipamento.
9. **Trocar exercício** quando o aparelho está ocupado ou há limitação: o recurso mais elogiado nas avaliações.
10. Funciona sem internet na academia (elogio recorrente).

## Fitfolio: o que faz bem

1. **Onboarding em conversa:** uma pergunta por tela, ritmo de chat (objetivo, nível, rotina, preferências). O TechTudo destaca como o ponto que mais chama atenção.
2. **Tela do exercício com histórico em primeiro plano:** carga anterior em número gigante ("16.0 kg PREVIOUS"), selo de evolução (+57,1%), gráfico de área com cada sessão, alternância Carga/Reps e período (1M). Abaixo, as séries em **pílulas** (kg, reps, descanso em segundos) com **ícone do tipo de série** (aquecimento, trabalho) e menu por série. "Adicionar série" no fim.
3. **Resumo pós-treino antes de compartilhar:** números da sessão, comparação com a última vez que fez esse treino, recordes batidos, músculos trabalhados (corpo frente e costas pintado) e o destaque da sessão. Funciona offline.
4. **Calendário de constância** no perfil, com os dias de treino marcados.
5. **Evolução do peso** com peso inicial, atual e desejado, trajetória real contra o ritmo planejado e **tendência semanal** (média, para não assustar com a oscilação do dia).
6. **Dieta:** faixa com os dias da semana, anéis de calorias e macros, refeições em cards com check.
7. **Linguagem visual:** fundo preto, cards de cinza muito escuro com raio grande, um acento de cor só, números grandes, ícones finos. É a família mais próxima do Jota Fit.

## O que os usuários reclamam (e o Jota Fit resolve de saída)

| Dor (avaliações) | App | Decisão no Jota Fit |
|---|---|---|
| Descanso misturado com o contador de séries; "nunca sei se descansei" | FO | Descanso é um estado próprio da sessão, com tela e som/vibração; contador de séries separado |
| Só libera ver o próximo treino 12 h depois | FO | Semana inteira sempre visível; ordem dos dias pode trocar |
| Não dá para marcar treino feito em dia passado | FO | Registrar sessão retroativa |
| Preenche com o peso recomendado, não com o último feito | FO | Série nova vem com a carga e reps da última vez; personal define a meta |
| Sem faixa de reps (8–10) | FO | Meta como faixa: `3 × 8–10` |
| Sem bi-set e drop-set | FO | Grupos (bi-set, tri-set) e tipos de série (aquecimento, trabalho, drop, falha) |
| Busca não acha pelo nome popular | FO | Busca com apelidos ("puxada alta", "pulley") |
| Exercício por reps ou por tempo fixo | FO | Cada exercício escolhe reps, carga+reps, tempo ou distância |
| Adicionar exercício ao treino é confuso | FF | Montar treino em 2 toques: buscar, tocar, pronto |
| Sem aviso sonoro no descanso | FF | Vibração e som ao fim do descanso |
| Montar a semana toda antes de treinar | FF | O programa é a semana; o personal monta tudo de uma vez |
| Atualizar peso e medidas é difícil de achar | FF | Peso no Hoje, um toque |
| Faltam estatísticas e gráficos | FF | Relatórios como o FO, visual do FF |
| Lista não carrega offline | FO | Firestore offline já está na base (fase 0) |
| Paywall depois de 7 a 14 dias | os dois | Não se aplica: aluno do personal não paga no app |

## O que NÃO copiar

Rede social, feed, ranking, clubes, indicação, chat, IA que lê o prato pela câmera, "farmacologia", treino genérico automático (as avaliações reclamam que repete), pedido de avaliação toda hora, paywall. Teal do FO e laranja do FF (o Jota Fit é preto + ouro).

## Mídia dos exercícios (decisão de custo)

O visual anatômico do FO é o que mais impressiona, mas é mídia paga:
- **Os GIFs que a Praxis usa hoje** (repositório `hasaneyldrm/exercises-dataset`, CDN jsDelivr) são © Gym visual. O repositório tem permissão só para si; a licença diz que clonar não dá direito de uso. **Não reaproveitar no Jota Fit sem comprar.** (Vale revisar na Praxis também.)
- Gym visual vende GIF a US$ 0,90 a partir de 10 unidades (~US$ 135 para 150 exercícios) com licença comercial para app. MoveKit: pacote 3D com 582 exercícios por US$ 299.
- Grátis e livre: `yuhonas/free-exercise-db` (domínio público, 873 exercícios com 2 fotos cada), mas são fotos reais com fundo de academia, sem cara premium.

Plano sem gasto: **mapa muscular próprio em SVG** (frente e costas, músculos pintados em ouro) como thumb e na sessão; dados e instruções do dataset MIT (texto é livre); o personal pode colar um link de vídeo (YouTube) por exercício. Comprar mídia só com OK do João (o PRD registra como decisão em aberto).
