# PRD: Jota Fit como app próprio

> **Histórico de produto.** PRD iniciado em 14/10/2026. A tabela da seção 7 registra as entregas até 06/12/2026, base `42c6d0e`. As descrições de login, armazenamento e integração nas seções 3.1, 5 e 6 registram o desenho de outubro. Hoje o login volta ao domínio do Hosting e o aceite do convite grava o vínculo no Firestore. Para operar o app, consulte a documentação viva. [Arquitetura](ARQUITETURA.md) · [Rotas](ROTAS.md) · [Modelo de dados](MODELO-DE-DADOS.md) · [Como rodar](COMO-RODAR.md)

Substitui: a decisão de 2026-08-25 ("Jota Fit fica dentro da Praxis", em `apps/praxis/docs/PLANO-JOTA-FIT-2-CONVERGENCIA.md`) e todo o legado Base44 deste repositório.

## 1. Promessa
O Jota Fit é o app de treino, alimentação, suplementos e evolução de quem treina, com ou sem personal. Quem é personal (como o João) convida alunos, monta programas e acompanha a semana deles. Na Praxis, sobra só a aba JFit, que abre o Jota Fit.

**Diferencial (decisão de 2026-10-15):** Fitness Online e Fitfolio já cobrem musculação e dieta. O Jota Fit se diferencia pela **calistenia**: shape e força juntos. Frase da entrada: **"Por que só parecer forte, se você pode ser?"**, com a linha de apoio **"Treino, calistenia, dieta e evolução num app só."** Tom: como gente fala, sem metáfora nem slogan de academia.

**Público (decisão de 2026-10-15):** o Jota Fit é para **qualquer pessoa que treina**, com ou sem personal. O papel de personal é um recurso do app, não a identidade dele. Nenhuma tela fala em "alunos do João Victor"; a marca é Jota Fit.

## 2. Decisões travadas
- **App separado:** repositório, deploy e banco próprios. Repositório: `github.com/joaovsgoncalves/jota-fit` (este, em `apps/jota-fit`). A base Base44 é apagada no início, sem migrar nada dela.
- **Papéis:** `personal` e `aluno`. O João é personal e também treina como usuário.
- **Separação da Praxis (decisão de 2026-10-15):** a Praxis fica com rotina, metas e foco. Treino, alimentação, suplementos e medicamentos vivem **só** no Jota Fit. Na Praxis sobra apenas a aba **JFit**, que é um link para o Jota Fit (sem iframe, sem API, sem token, sem banco compartilhado). Abrir dentro da Praxis foi descartado: o login do Google e o modo offline não funcionam embutidos.
- **Visual:** mesma família da Praxis (preto, ouro, profundidade das fases 0 a 6), com identidade própria do Jota Fit. Referência de experiência: os apps de treino e dieta mais bem avaliados, só como inspiração, sem copiar.

## 2.1 Gamificação: árvore de skills da calistenia (prioridade alta, fase 11)
Objetivo do João: um mapa **muito visual**, bonito e claro para leigo, **da primeira até a última skill de calistenia**, que funcione como um jogo de passar de fase. Ele levou anos para descobrir a sequência; o app entrega isso pronto.
- Trilhas (ramos) com ordem de dificuldade, por exemplo: base (frog stand, elbow lever, L-sit, dead hang, prancha, flexão, barra, paralela); equilíbrio invertido (shoulder stand, parada na parede, handstand, press handstand, handstand push-up); planche (tuck, advanced tuck, straddle, full); front lever (tuck, advanced tuck, one leg, straddle, full); back lever; muscle-up; human flag; V-sit e manna; pistol e skills de perna. A lista completa e a ordem são curadas na fase e revisadas pelo João.
- Cada skill: pré-requisitos, critério verificável (ex.: 3 × 10 s segurados limpos, 3 × 8 reps), progressões e exercícios de treino que levam até ela, dicas, XP.
- Estados: bloqueada, disponível, em progresso, conquistada. Aluno marca tentativa/registro; o personal (quando houver) valida; sem personal, autoavaliação com critério claro.
- Visual de mapa de fases (nós ligados, ramos, ouro para conquistado), zoom/rolagem no celular, mapa muscular reaproveitado.

## 2.1.2 Árvore v2: a escadinha do João (decidida em 2026-12-05)
O João substituiu o catálogo da fase 11 pela progressão que ele viveu: grupos Push, Pull e Pernas, trilhas por padrão de movimento em linguagem simples, Core e Mobilidade transversais, chefões (front lever, planche, maltesa), back lever em Push, bandeira em Push e Pull, skill que destrava por consequência, dia de treino começando pelo degrau atual, loops de mídia da Athena. Árvore final com 130 skills, critérios e contrato de código em `docs/ARVORE-SKILLS-V2.md` (fase 12).

## 2.1.1 Proposta original do João
Progressão por **skills de calistenia**: árvore de habilidades (ex.: flexão → flexão diamante → archer → uma mão; barra → muscle-up; L-sit; parada de mão), cada skill com pré-requisitos, critério de desbloqueio verificável (ex.: 3×8 limpas) e XP. O personal define e valida as skills do aluno. Entra depois do treino básico funcionando (fase 3+), desenhada do zero; nada do Base44 é reaproveitado.

## 2.2 Referências: Fitness Online e Fitfolio (auditoria de 2026-10-15)
Auditoria completa em `docs/BENCHMARK-FITFOLIO-FITNESS-ONLINE.md`. O **Fitness Online** é a referência de execução do treino; o **Fitfolio** é a referência de visual escuro e de sensação de progresso. O Jota Fit junta os dois, com o personal no centro. Teardown de produto do Fitfolio (onboarding, gamificação, social, monetização e o que copiar/adaptar/evitar), feito pela Íris em 2026-12-05 só com fontes públicas: `docs/REF-FITFOLIO-TEARDOWN.md` (referência, fora das fases até o João decidir).

**Padrões de interface adotados (valem para todas as fases):**
- **Cards e abas.** Cada tela é um conjunto de cards escuros com raio grande, um assunto por card. Abas em pílula no topo quando a tela tem visões (ex.: Exercício = Como fazer · Músculos · Histórico; Relatórios = Treino · Músculos · Medidas). Período em segmentado (Semana · Mês · Geral).
- **Número grande.** Carga, reps, tempo e % sempre em tipografia display; o rótulo pequeno embaixo.
- **Anel de progresso** para o dia, para a sessão e para cada exercício, só com dado real.
- **Esquema compacto** nas listas: `3 × 8–10 · 40 kg`, `20 min`, `4 × 30 s`.
- **Thumb visual em toda linha de exercício:** mapa muscular próprio (SVG, frente/costas, músculo-alvo em ouro). Ver "Mídia" na seção 8.
- **Um CTA ouro fixo** por tela de ação ("Começar treino", "Continuar", "Concluir").
- **Celebração com dado:** recorde, fim de programa, sequência. Sem confete gratuito.

**Dores dos usuários dos dois apps que o Jota Fit resolve de saída** (das 358 avaliações lidas): descanso separado do contador de séries, com som/vibração; semana inteira visível (nada de liberar o próximo treino só 12 h depois); registrar treino de dia passado; série nova pré-preenchida com a última carga feita; meta em faixa (`8–10`); bi-set, drop-set e tipos de série; busca por apelido do exercício; trocar exercício quando o aparelho está ocupado; funcionar sem internet.

**Não copiar:** treino automático genérico, pedido de avaliação, teal e laranja.

**Decisão do João (17/12/2026, registrada em 18/12):** "2. sim" e "3. sim" para clube da turma, ranking, desafio de 7 dias, feed e chat, e para refeição por foto com IA e plano pago. Esses itens saíram do "Não copiar" e viraram a fase 13 (seção 7). O social existe só dentro do app; a parte pública /calistenia segue sem rede social, comentário ou login (PRD do Explorer, seção 18).

## 3. Fora do escopo (por enquanto)
Cobrança real do plano pago (preço, o que é pago e onde cobrar são decisão do João), vídeo próprio de exercício, app nativo de loja (o começo é PWA), marketplace de personais. Fases de uso real (piloto com aluno, divulgação) ficam com o João e não entram neste plano.

## 3.1 Estado da infraestrutura (feito em 2026-10-14)
- Repositório `joaovsgoncalves/jota-fit` **privado**, histórico mantido, código Base44 removido (commit 1d81472, sem backup por decisão do João).
- **App no ar em https://jota-fit.web.app (Firebase Hosting, site `jota-fit`)**. Publicar: `scripts/deploy-hosting.sh` (build com config de `/root/.hermes/secrets/jota-fit-vite.env` + `firebase deploy --only hosting`). Login Google por popup via `jota-fitnessapp.firebaseapp.com` (único retorno autorizado no cliente OAuth; sem passo manual no console). `jota-fit.vercel.app` redireciona pro web.app; a Vercel fica só para rotas `/api` de servidor (fases 1 e 7), grátis.
- Firebase `jota-fitnessapp`: Firestore `(default)` **Standard em southamerica-east1** (fixo), regras fechadas por padrão. App web `JotaAPP Web`.
- Segredos: chave Admin em `/root/.hermes/secrets/jota-fit-firebase-admin.json` (600) e na Vercel como `FIREBASE_SERVICE_ACCOUNT_B64` (secret); config web em `VITE_FIREBASE_*` (config pública por natureza) e em `/root/.hermes/secrets/jota-fit-vite.env`.
- Faturamento: o projeto está na conta de cobrança `My Billing Account` (BRL). Alerta de orçamento "Jota Fit - alerta R$10" com avisos em 1%, 50% e 100% (só avisa, não corta). Banco antigo do AI Studio (Enterprise, us-west2, vazio) apagado em 14/10. Nenhum gasto novo sem OK do João.

## 4. O que já existe para reaproveitar (dentro da Praxis)
Contado em 2026-10-14:
- **Front:** ~10,7 mil linhas. Treino: programa, editor, sessão ativa, biblioteca, histórico, progresso, mapa muscular, heatmap. Alimentação: diário, refeições, catálogo, código de barras (Open Food Facts), entrada por texto, macros, água, peso, regime.
- **API:** `api/workouts.js` (1.934 linhas) e `api/nutrition.js` (1.883 linhas), com testes.
- **Dados reais do João:** 1 programa, 5 dias, 1.375 exercícios no catálogo, 24 sessões, 189 séries, 121 alimentos, 170 registros, 13 refeições, 5 itens de regime, 1 peso.

A lógica de domínio (cálculo de macros, quantidades, regime, progressão de treino) é portada com os testes. A interface é refeita no novo sistema visual.

## 5. Arquitetura (decidida em 2026-10-14: Firebase)
- **Banco e login: Firebase** (Firestore + Auth), projeto `jota-fitnessapp`, conta joaovs.goncalves1. Motivos: o Supabase grátis do João já está no limite de 2 projetos, o Firebase Spark é grátis e não pausa, tem offline nativo (academia sem sinal) e notificação (FCM). O Google AI Pro dá US$ 10/mês de crédito Google Cloud, que cobre o Blaze se um dia for preciso.
- **Sem Cloud Functions no começo** (exigem Blaze). Permissões em Firestore Security Rules (testadas no emulador). Regras de servidor (convite de aluno, resumo para a Praxis) em rotas na Vercel com Firebase Admin SDK.
- **Front:** Vite + React + Tailwind + shadcn, PWA instalável, Firestore com cache offline. Deploy na Vercel (ou Firebase Hosting).
- **Modelo em documentos pensado para o painel do personal:** totais semanais por aluno gravados no próprio documento do aluno (atualizados ao fechar sessão/dia), para o painel ler poucos documentos.
- **Migração (fase 6):** script que lê a SQLite da Praxis e grava no Firestore, com contagem conferida. A lógica de domínio (macros, regime, progressão) é portada com os testes.

### Modelo de dados (esboço)
- `profiles` (id = auth user, nome, papel, avatar)
- `coach_students` (personal_id, aluno_id, status: convidado/ativo/pausado)
- Treino: `programs` (dono, criado por, aluno), `program_days`, `day_exercises`, `exercises` (global + próprios), `sessions`, `session_sets`
- Alimentação: `foods`, `meals`, `meal_items`, `food_logs`, `water_logs`, `weight_logs`, `nutrition_goals`
- Integração: `integration_tokens` (token por usuário, só leitura, revogável)

### Permissões (RLS)
- O aluno lê e escreve só os próprios registros.
- O personal lê os registros dos alunos ativos e cria ou edita os programas e metas deles.
- O token de integração lê só o resumo do próprio dono.

## 6. Integração com a Praxis (substituída em 2026-10-15)

**Vale agora:** aba JFit = link para https://jota-fit.web.app, e o código de treino e alimentação sai da Praxis (fases 7 e 8). O desenho abaixo (endpoint, token, card com o resumo) fica arquivado como ideia futura e **não será feito**.

- **Jota Fit:** `GET /api/summary/today` com token de leitura. Devolve treino do dia (nome, feito ou não, séries), calorias e macros contra a meta, água, peso mais recente e sequência de treino.
- **Praxis:** guarda o token do João no servidor e mostra o card "Jota Fit" no Hoje (encaixa no bento da Fase 5 do plano visual). Tocar abre `jotafit.../hoje` em nova aba ou no PWA instalado.
- **Login sem senha de novo:** link de e-mail do Firebase Auth ou sessão já aberta no aparelho. Sem compartilhar senha entre os apps.
- **Saída do módulo de dentro da Praxis:** só depois da migração validada. Até lá, o módulo atual continua funcionando.

## 7. Fases (só construção e validação)

**Ordem a partir de 15/10 (tarde):** 9 (login iPhone e entrada) → 10 (suplementos e medicamentos) → 7 (aba JFit vira link) → 8 (saída da Praxis) → 11 (árvore de skills da calistenia), em sequência, cada uma com QA e deploy antes da próxima. A fase 8 começa só com as três anteriores no ar e a migração conferida.
Cada fase termina com testes, build, deploy e QA no navegador (desktop e 390 px).

| Fase | Entrega | Pronto quando |
|---|---|---|
| **0. Fundação** ✅ | Limpar o Base44, novo projeto Vite/React/Tailwind/shadcn, tokens visuais da Praxis, Firebase (Auth + Firestore + Security Rules), login, PWA | Login funciona, Rules testadas no emulador com 2 alunos que não se veem |
| **1. Personal e alunos** ✅ (15/10, `01d372d`) | Papéis, convite de aluno por link, lista de alunos, perfil, sair limpa o cache | Personal convida, aluno aceita, personal vê só os seus |
| **1.5 Onboarding do aluno** ✅ (15/10, `9cb6058`) | Ao aceitar o convite: perguntas uma por tela, em ritmo de conversa (objetivo, nível, dias por semana, local e equipamento, lesões ou limitações, peso atual e desejado). Resultado vira a ficha que o personal vê antes de montar o programa | Aluno novo termina em menos de 2 min e o personal vê a ficha no perfil do aluno |
| **2. Treino: programa** ✅ (`9f203ca`) | **Biblioteca** por grupo muscular em cards grandes com mapa muscular, busca com apelidos, filtros em chips (local, músculo, equipamento). **Exercício** em abas: Como fazer (passos numerados) · Músculos · Histórico; link de vídeo opcional do personal. Tipo de registro por exercício (reps, carga+reps, tempo, distância). **Programa** = semana inteira em cards de dia; em cada dia, lista com thumb, esquema `3 × 8–10 · 40 kg`, bi-set ligado por linha vertical, descanso e observação do personal. Editor do personal em 2 toques (buscar, tocar, pronto), reordenar, duplicar dia. Aluno vê a semana toda | Personal monta a semana em minutos, o aluno vê no app dele com a mesma organização do Fitness Online |
| **3. Treino: sessão** ✅ (`4b84169`) | **Hoje** com card do treino do dia (anel, duração estimada) e CTA fixo. **Sessão**: "3/8 · Costas" e cronômetro no topo; mapa muscular; número gigante da última carga com selo de evolução e mini-gráfico (padrão Fitfolio); séries em pílulas (kg, reps) com tipo (aquecimento, trabalho, drop, falha), pré-preenchidas com a última vez; **descanso como tela própria** com anel, som e vibração; trocar exercício. **Resumo pós-treino**: volume, duração, comparação com a última vez, recordes e músculos trabalhados. Registrar sessão de dia passado. Funciona sem internet | Sessão completa grava offline, sincroniza, e o resumo compara com a anterior |
| **4. Alimentação** ✅ (`c23e6a5`) | Diário, refeições, catálogo, código de barras, macros, água, peso, metas pelo personal | Registro do dia bate macros com a meta |
| **5. Visão do personal e relatórios** ✅ (`93ba2b7`) | Painel por aluno: aderência de treino e dieta, última sessão, alertas de quem sumiu. **Relatórios** para aluno e personal em abas (Treino · Músculos · Medidas) e período (Semana · Mês · Geral): calendário do mês com % por dia, volume por músculo no mapa, melhor resultado por exercício, peso com tendência semanal e meta. Fim de programa com celebração e "próximo nível" | Personal vê a semana de cada aluno; aluno vê a própria evolução sem planilha |
| **6. Migração do João** ✅ (15/10, `303f05d`) | Script que leva os dados da SQLite da Praxis para o Firestore, com contagem conferida | Contagens do item 4 batem no Jota Fit |
| **9. Login no iPhone e entrada aberta** ✅ (15/10, `27d6c26`) | **Login Google quebra no Safari do iPhone:** o popup é barrado, o app cai no redirect por `jota-fitnessapp.firebaseapp.com` e o Safari (particionamento de armazenamento) perde o estado na volta ("missing initial state"). Correção: login acontece no próprio domínio (`authDomain = jota-fit.web.app`, o Firebase Hosting já serve `/__/auth/*`), com redirect no celular e popup no desktop. **Pré-requisito manual (1 min, console do Google Cloud):** adicionar `https://jota-fit.web.app/__/auth/handler` em "URIs de redirecionamento autorizados" do cliente OAuth "Web client (auto created by Google Service)" do projeto `jota-fitnessapp` (a API não edita esse cliente). **Tela de entrada:** tirar "Para os alunos do João Victor" e "conta de aluno"; trocar a frase principal por uma das opções escolhidas pelo João (seção 9). Revisar outros textos que pressupõem ser aluno do João | Login Google funciona no iPhone (Safari e app instalado) e no Android, testado em aparelho real; entrada sem menção a "alunos do João" |
| **10. Suplementos e medicamentos** ✅ (15/10, `1bf7dce`) | Módulo no Jota Fit: lista de itens (tipo suplemento ou medicamento, nome, dose, horário ou momento, frequência por dias da semana, observação, ativo/pausado); **check diário no Hoje** com 1 toque e progresso do dia; histórico por item (dias tomados no mês). Personal com vínculo ativo lê. Funciona offline. **Migração:** os 5 itens de regime e as 12 marcações da Praxis (`nutrition_regimen_items`, `nutrition_regimen_logs`) entram no Jota Fit, idempotente e com contagem conferida | Itens da Praxis aparecem no Jota Fit, check de hoje grava offline, contagens batem |
| **7. Aba JFit vira link** ✅ (15/10, Praxis `8d0cdd0`) | Na Praxis, a aba "Jota Fit" do menu (`praxisNav.js`) passa a abrir https://jota-fit.web.app (nova aba no desktop; no PWA instalado, o próprio app quando o sistema permitir). `/jota-fit` e subrotas redirecionam para lá. Sem endpoint, sem token | Tocar em JFit na Praxis abre o Jota Fit, em desktop e celular |
| **8. Saída da Praxis** ✅ (15/10, Praxis `a06f533`, API reiniciada; cron da Sêneca lê o Jota Fit) | Roda **logo depois das fases 9, 10 e 7** (decisão do João em 15/10). Antes: backup da `praxis.db` e conferência final da migração (contagens Praxis × Jota Fit de treino, comida e regime; sessões novas na Praxis desde 15/10 entram por migração incremental). Depois remove da Praxis: páginas `Treinos.jsx`, `Nutricao.jsx`, `JotaFitLayout`, `components/workouts/*`, `components/nutrition/*`, `lib/workouts.js`, `lib/workoutV4/*`, `lib/nutrition*.js`; o card de nutrição do Dashboard (`NutritionTodayCard`); o bloco de nutrição da Revisão semanal (`WeeklyReview.jsx` e `api/lib/weeklyInsights.js`); na API, `workouts.js`, `nutrition*.js`, `routes/nutrition.js`, `workoutV4Core.js`, os registros em `server.js`, o que houver em `dbInit.js` e `routes/settings.js`, e os testes correspondentes. **As tabelas `workout_*`, `food_*`, `nutrition_*` e `body_weight_logs` ficam no banco, sem tela e sem rota** (backup histórico; nada é apagado). Não mexer em categorias de tarefa "treino", metas tipo "treino ou cardio" nem em `@jotav.fit`, que são rotina/conteúdo. **Dependência externa:** o cron da Sêneca (`profiles/seneca/scripts/seneca-praxis-saude-context.py`) lê `api/nutrition/day` e `api/workouts/sessions`; antes de remover a API ele precisa ler do Jota Fit (leitura Admin do Firestore ou script próprio) ou deixar de pedir esses dados. Perfil da Sêneca: ajuste por handoff, não editado pela A.N.A. sem ordem | Praxis sem treino e alimentação, aba JFit abre o Jota Fit, Dashboard e Revisão semanal sem buraco, suíte da Praxis verde, smoke em produção ok, cron da Sêneca sem erro |
| **11. Árvore de skills da calistenia** ✅ (15/10, `0432661`; 75 skills em 9 trilhas, 14 marcadas para revisão do João) | Seção 2.1. Catálogo curado de skills (trilhas, ordem, pré-requisitos, critérios, progressões, XP), mapa visual de fases, registro de tentativa e conquista, validação pelo personal, ligação com o treino (exercícios de progressão no programa e na sessão) e com o progresso | Uma pessoa leiga abre o mapa, entende por onde começar, registra e passa de fase; o personal valida |
| **12. Árvore v2** ✅ (05/12, `eed526b`, publicação registrada em `f012808`) | 130 skills em dez trilhas, mapa por grupos, chefões, Testar agora e início do treino pelo degrau. Entraram também a primeira abertura e o polimento de Hoje, Nutrição e Perfil. | O muscle up limpo tem critério técnico. Os registros distinguem marca livre e com elástico. [Árvore v2](ARVORE-SKILLS-V2.md) |
| **Loops da Athena** ✅ (05/12, `3a2b503`) | 26 skills receberam loop e pôster. Os sete movimentos da barra reservados ao João usam o mapa muscular. | O detalhe carrega a demonstração da skill visível. [Mídia](../public/media/skills/) |
| **Varredura Q** ✅ (06/12, `c4c5fa1`) | A leitura distingue erro, vazio e cache. Os formulários preservam o que foi digitado em caso de falha. O dia vira no fuso de Fortaleza. | O app preserva o rascunho diante da recusa de uma gravação e o Hoje troca a data à meia-noite local. [Testes de leitura](../src/lib/reads.test.js) · [Roteiros no navegador](../tests/browser/) |
| **Passe Fitfolio** ✅ (06/12, `595f67e`) | XP confirmado e em validação nas telas de progresso, celebração da conquista, sequência de dias, vazios com ação, atalho para testar uma skill, série confirmada no descanso e loop antes das dicas. | A conquista ou o treino concluído gera no aparelho um PNG de 1080 × 1920 para baixar ou compartilhar. [Nível](../src/features/skills/SkillLevel.jsx) · [Geração do card](../src/features/progress/renderStory.js) |
| **Exportação da conta** ✅ (06/12, `a35bb72`) | O card Seus dados no Perfil entrega JSON v1 e quatro CSVs de séries, alimentação, peso e skills. | A exportação termina depois de ler todos os grupos no servidor. A tela avisa se a conexão falhar. [Exportação](../src/lib/exportacao/) |
| **Offline, instalação e carregamento** ✅ (06/12, `717e7f8`) | Catálogos offline, pôsteres sob demanda, oferta de instalação após uma ação com dispensa de 14 dias, módulos por rota e leituras em paralelo com o perfil. | O gate mede o JS gzip da entrada e de cinco abas e confere o precache sem MP4. [Orçamento e cache](../scripts/check-build.mjs) |
| **13. Comunidade, foto com IA e plano** (18/12/2026) | Aba Comunidade (no lugar de Perfil no menu; o Perfil segue pela foto do topo) com Turma, Feed e Conversas. **Turma:** o personal cria e convida por link; ranking opcional por dias de treino (só quem escolhe aparece; um dia só conta com treino concluído de verdade, a regra confere a sessão); desafio de 7 dias com meta diária de treinar, jornada e pódio. **Feed:** entrar é escolha, perfil fechado por padrão, seguir e pedidos, publicar o card do treino (sem peso, comida ou medida), denúncia, bloqueio e fila de moderação no /painel do João. **Conversas:** turma e aluno com personal, horário de resposta do personal, sem notificação. **Refeição por foto:** consentimento, foto reduzida no aparelho e nunca guardada, resultado editável; a chamada da IA nasce desligada (`VITE_FOTO_IA`). **Plano:** Grátis (tudo de antes e toda a comunidade), Pro (foto com IA) e Equipe (várias turmas, turma grande, vários desafios), sem cobrança; `entitlements/{uid}` só pelo Admin (`scripts/set-plan.mjs`). | Uma pessoa entra na turma pelo link, aparece no ranking se quiser, cumpre o dia do desafio ao concluir o treino e vê o pódio; o feed respeita perfil fechado e bloqueio na regra do banco; ninguém perde o que já usava. [Modelo de dados](MODELO-DE-DADOS.md) |
| **Segurança** ✅ (06/12, `6f8e47c`) | Regras explícitas por subcoleção, verificação dos participantes do vínculo, consistência de XP e nível e preservação da assinatura. O Hosting envia cabeçalhos de segurança nas páginas. | A suíte de regras verifica isolamento e validação. A de Hosting confere a política das páginas. [Modelo de dados](MODELO-DE-DADOS.md) · [Teste de cabeçalhos](../tests/hosting.test.js) |

## Ideias em espera, decisão do João

A entrega de 06/12 do passe Fitfolio deixou estas propostas para decisão de produto. O registro da A.N.A. para a Íris está em `brains/shared/coordenação/outbox/2026-12-06-ana-to-iris-ff-jotafit-publicada.md`. [Referência de produto](REF-FITFOLIO-TEARDOWN.md)

| Proposta | Decisão que falta |
| --- | --- |
| Clube da turma, ranking, desafio, feed e chat | **Decidido em 17/12/2026: fazer.** Virou a fase 13 (regras de produto no relatório `decisoes-odin/propostas/2026-12-18-jotafit-social-ia-plano-relatorio.md`). |
| Sugestão do degrau inicial a partir da ficha | Como recomendar e como a pessoa corrige a sugestão. |
| Registro de refeição por foto com IA | **Decidido em 17/12/2026: fazer.** Construído na fase 13 com a chamada desligada; falta o João decidir ligar (custo por foto no relatório). |
| Versão gratuita e plano pago (freemium) | **Decidido em 17/12/2026: fazer.** Separação e tela de planos na fase 13; preço, o que é pago e onde cobrar ficam com o João. |
| XP por treino, refeição ou presença | Pesos, estornos e tratamento de registros repetidos. |
| **Jotinha, companheiro animado de treino (registrado 08/12/2026)** | **TRAVA: não entra em desenvolvimento antes de o personagem ser validado no conteúdo do @jotav.fit (frente da Athena) e o João aprovar.** Nota de encaixe: [JOTINHA-ENCAIXE.md](JOTINHA-ENCAIXE.md). |

## 8. Riscos
- **Mídia de exercício com direito autoral:** as animações bonitas dos apps de referência são pagas. Sem OK de gasto, o Jota Fit usa mapa muscular próprio e texto de domínio livre (MIT).
- **Custo do Firestore** é por leitura: com muitos alunos, revisar; crédito mensal do AI Pro cobre o Blaze.
- **Dois logins** confundem: resolvido com link mágico e sessão persistente.
- **Migração:** rodar primeiro numa cópia e comparar contagens antes de apontar o card.
- **Duplicar esforço visual:** extrair os tokens e componentes base da Praxis num pacote ou cópia sincronizada na Fase 0.

## 9. Decisões em aberto

**Frase da entrada: decidida** (seção 2).

**Resolvidas:** nome/domínio = `jota-fit.web.app`; integração com a Praxis = só link (fase 7); aluno pode montar o próprio treino (fase 2, quando não tem personal); mídia = mapa muscular SVG.

### Antigas (Fase 0)
- Nome do domínio do app.
- Se o aluno pode montar o próprio treino ou só o personal.
- ~~**Mídia dos exercícios**~~ **Decidido em 2026-10-15 (João aprovou a amostra): mapa muscular em SVG** com `react-body-highlighter` (MIT), corpo cinza `hsl(240 5% 22%)` e músculos em ouro, thumb 60px recortado na região do músculo-alvo, corpo inteiro frente/costas no card do dia. Revisitar depois: comprar animações com licença comercial (Gym visual ~US$ 0,90/GIF a partir de 10; MoveKit US$ 299 por 582 exercícios 3D). Os GIFs que a Praxis usa hoje são © Gym visual e **não podem** ser reaproveitados sem licença.
