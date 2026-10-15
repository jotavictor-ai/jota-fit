# PRD: Jota Fit como app próprio

Data: 2026-10-14. Status: **salvo para depois**. A implementação começa quando o João mandar, depois das fases visuais da Praxis.
Substitui: a decisão de 2026-08-25 ("Jota Fit fica dentro da Praxis", em `apps/praxis/docs/PLANO-JOTA-FIT-2-CONVERGENCIA.md`) e todo o legado Base44 deste repositório.

## 1. Promessa
O Jota Fit é o app de treino e alimentação dos alunos do João como personal. O João também usa, como personal e como usuário. Na Praxis, ele vira um card no Hoje que mostra o resumo e abre o Jota Fit já logado.

## 2. Decisões travadas
- **App separado:** repositório, deploy e banco próprios. Repositório: `github.com/joaovsgoncalves/jota-fit` (este, em `apps/jota-fit`). A base Base44 é apagada no início, sem migrar nada dela.
- **Papéis:** `personal` e `aluno`. O João é personal e também treina como usuário.
- **Integração com a Praxis:** por API e card, sem iframe e sem banco compartilhado.
- **Visual:** mesma família da Praxis (preto, ouro, profundidade das fases 0 a 6), com identidade própria do Jota Fit. Referência de experiência: os apps de treino e dieta mais bem avaliados, só como inspiração, sem copiar.

## 2.1 Gamificação (proposta do João)
Progressão por **skills de calistenia**: árvore de habilidades (ex.: flexão → flexão diamante → archer → uma mão; barra → muscle-up; L-sit; parada de mão), cada skill com pré-requisitos, critério de desbloqueio verificável (ex.: 3×8 limpas) e XP. O personal define e valida as skills do aluno. Entra depois do treino básico funcionando (fase 3+), desenhada do zero; nada do Base44 é reaproveitado.

## 3. Fora do escopo (por enquanto)
Pagamento e assinatura de alunos, chat, vídeo próprio de exercício, app nativo de loja (o começo é PWA), marketplace de personais. Fases de uso real (piloto com aluno, divulgação) ficam com o João e não entram neste plano.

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

## 6. Integração com a Praxis
- **Jota Fit:** `GET /api/summary/today` com token de leitura. Devolve treino do dia (nome, feito ou não, séries), calorias e macros contra a meta, água, peso mais recente e sequência de treino.
- **Praxis:** guarda o token do João no servidor e mostra o card "Jota Fit" no Hoje (encaixa no bento da Fase 5 do plano visual). Tocar abre `jotafit.../hoje` em nova aba ou no PWA instalado.
- **Login sem senha de novo:** link de e-mail do Firebase Auth ou sessão já aberta no aparelho. Sem compartilhar senha entre os apps.
- **Saída do módulo de dentro da Praxis:** só depois da migração validada. Até lá, o módulo atual continua funcionando.

## 7. Fases (só construção e validação)
Cada fase termina com testes, build, deploy e QA no navegador (desktop e 390 px).

| Fase | Entrega | Pronto quando |
|---|---|---|
| **0. Fundação** | Limpar o Base44, novo projeto Vite/React/Tailwind/shadcn, tokens visuais da Praxis, Firebase (Auth + Firestore + Security Rules), login, PWA | Login funciona, Rules testadas no emulador com 2 alunos que não se veem |
| **1. Personal e alunos** | Papéis, convite de aluno por link, lista de alunos, perfil | Personal convida, aluno aceita, personal vê só os seus |
| **2. Treino: programa** | Catálogo de exercícios, programa e dias, editor, personal monta para o aluno | Personal cria programa e o aluno vê no app dele |
| **3. Treino: sessão** | Sessão ativa com séries, descanso, histórico, progresso, mapa muscular | Sessão completa grava e aparece no progresso |
| **4. Alimentação** | Diário, refeições, catálogo, código de barras, macros, água, peso, metas pelo personal | Registro do dia bate macros com a meta |
| **5. Visão do personal** | Painel por aluno: aderência de treino e dieta, última sessão, alertas de quem sumiu | Personal vê a semana de cada aluno |
| **6. Migração do João** | Script que leva os dados da SQLite da Praxis para o Firestore, com contagem conferida | Contagens do item 4 batem no Jota Fit |
| **7. Integração Praxis** | Endpoint de resumo, token, card no Hoje da Praxis, link que abre logado | Card mostra o dia real e abre o Jota Fit |
| **8. Saída da Praxis** | Remover rotas, telas e API de treino e alimentação da Praxis; redirecionar `/jota-fit` para o app novo | Praxis sem o módulo, nada quebrado, smoke verde |

## 8. Riscos
- **Custo do Firestore** é por leitura: com muitos alunos, revisar; crédito mensal do AI Pro cobre o Blaze.
- **Dois logins** confundem: resolvido com link mágico e sessão persistente.
- **Migração:** rodar primeiro numa cópia e comparar contagens antes de apontar o card.
- **Duplicar esforço visual:** extrair os tokens e componentes base da Praxis num pacote ou cópia sincronizada na Fase 0.

## 9. Decisões em aberto (perguntar ao João na Fase 0)
- Nome do domínio do app.
- Se o aluno pode montar o próprio treino ou só o personal.
