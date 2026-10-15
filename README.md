# Jota Fit

App de treino, calistenia, dieta e evolução para quem treina, com ou sem personal. Quem é personal convida alunos, monta os programas e acompanha a semana deles. O João usa como personal e também treina nele.

- Plano completo: [`docs/PRD-JOTA-FIT-APP.md`](docs/PRD-JOTA-FIT-APP.md)
- Stack: Vite + React 19 + Tailwind 3 + shadcn (PWA), Firebase (Auth + Firestore em `southamerica-east1`, projeto `jota-fitnessapp`), publicado no Firebase Hosting em https://jota-fit.web.app (`scripts/deploy-hosting.sh`). A Vercel só redireciona para lá e fica para rotas `/api`.
- Segredos fora do repositório: `/root/.hermes/secrets/` e variáveis da Vercel (`FIREBASE_SERVICE_ACCOUNT_B64`). A config web (`VITE_FIREBASE_*`) é pública por natureza, mas também não entra no git.

Status: fases 0 a 6 prontas: login, convite de aluno, biblioteca com mapa muscular, programa e editor, treino registrado (sessão com descanso, resumo, histórico e progresso), alimentação (diário por refeição, busca, recentes, refeições salvas, texto livre, código de barras pelo Open Food Facts, macros contra a meta, água, peso e metas pelo personal), tudo funcionando sem internet; migração dos dados do João da Praxis (`scripts/migrate-praxis.mjs`); relatórios (`/progresso`: Treino · Músculos · Corpo · Dieta por Semana · Mês · Geral, marcos no Hoje, melhor resultado por exercício) e o painel do personal em `/alunos` (a semana de cada aluno, quem sumiu). Fase 9: login do Google no iPhone pelo próprio domínio e entrada aberta a qualquer pessoa (ver "Login do Google": a URI do cliente OAuth vem antes do deploy). Fase 10: suplementos e remédios com o check do dia no Hoje, lista, histórico por item, adesão da semana para o personal e a migração do regime da Praxis (ver "Suplementos e remédios"). Fase 11: a árvore de skills da calistenia, mapa de fases com tentativas, conquista e validação pelo personal (ver "Árvore de skills").

## Rodar

```bash
npm install
cp .env.example .env.local   # preencher VITE_FIREBASE_*
npm run dev
```

Sem projeto real, com emuladores: `firebase emulators:start --project demo-jotafit` e `VITE_USE_EMULATORS=1 npm run dev`.

| Script | O que faz |
|---|---|
| `npm run lint` | ESLint |
| `npm run build` | Build de produção + service worker |
| `npm test` | Testes de lógica (vitest) |
| `npm run test:rules` | Regras do Firestore no emulador (`demo-jotafit`, sem login) |
| `npm run test:migration` | Migração da Praxis no emulador: roda o script (dry-run, apply duas vezes, undo) e confere com o SDK cliente e as regras. Com `PRAXIS_EXPORT=<export.json>` roda também o export inteiro |
| `npm run icons` | Gera os PNGs do PWA a partir do monograma JF |
| `npm run skills` | Confere `content/skills/*.yaml` e regera `public/catalog/skills.v1.json` (não grava nada se houver problema) |
| `node scripts/build-catalog.mjs <praxis-exercises.json>` | Regera `public/catalog/exercises.v1.json` a partir do export do catálogo da Praxis |
| `node scripts/build-food-catalog.mjs <praxis/api/nutritionSeedBr.js> [praxis-foods.json]` | Regera `public/catalog/foods.v1.json` (seed BR da Praxis + apelidos curtos de `src/lib/food/aliases.js`) |
| `node scripts/rebuild-stats.mjs (--uid <uid> \| --email <email> \| --all) [--apply]` | Refaz `stats/training`, `stats/reports` e `stats/nutrition` a partir das sessões, dos dias de comida, dos programas e da meta (dry-run por padrão; idempotente) |

## Migração da Praxis (fase 6)

`scripts/migrate-praxis.mjs` leva os dados do João (export JSON da SQLite da Praxis) para o Firestore com as mesmas funções do app (`src/lib/migration/praxis.js`): programa ativo, sessões concluídas (recordes recalculados em ordem), `exerciseStats`, `stats/training`, `stats/reports`, alimentos, refeições salvas, dias de comida, `stats/nutrition`, meta, peso, `stats/body` e o regime (`supplements/praxis_*`, as marcações em `supplementDays` e `stats/supplements`); o `--undo` refaz os mesmos resumos com o que sobra.

```bash
# 1. Conferir (padrão: não grava nada)
GOOGLE_APPLICATION_CREDENTIALS=/caminho/da/chave.json node scripts/migrate-praxis.mjs --input praxis-export.json --email joaovs.goncalves1@gmail.com
# 2. Gravar (idempotente: ids praxis_<id>; rodar de novo não duplica)
GOOGLE_APPLICATION_CREDENTIALS=/caminho/da/chave.json node scripts/migrate-praxis.mjs --input praxis-export.json --email joaovs.goncalves1@gmail.com --apply
# Desfazer: apaga só os documentos praxis_* (e os itens praxis_* dos dias) e refaz os resumos
GOOGLE_APPLICATION_CREDENTIALS=/caminho/da/chave.json node scripts/migrate-praxis.mjs --email joaovs.goncalves1@gmail.com --undo
```

**Regime (fase 10) em quem já migrou o resto** (o João, em produção): `--only regime` grava (ou desfaz) só `supplements/praxis_*`, as marcações em `supplementDays` e `stats/supplements`. Rodar o `--apply` inteiro de novo regravaria programa, sessões e comida e desfaria o que foi editado no app desde a primeira rodada.

```bash
GOOGLE_APPLICATION_CREDENTIALS=/caminho/da/chave.json node scripts/migrate-praxis.mjs --input praxis-export.json --email joaovs.goncalves1@gmail.com --only regime
GOOGLE_APPLICATION_CREDENTIALS=/caminho/da/chave.json node scripts/migrate-praxis.mjs --input praxis-export.json --email joaovs.goncalves1@gmail.com --only regime --apply
```

`--emulator` usa os emuladores (`FIRESTORE_EMULATOR_HOST`, projeto `demo-jotafit`). Ficam de fora as sessões abandonadas, a em andamento e o teste "smoke" (`--include-smoke` inclui); a meta que já existir no app fica (`--replace-profile` troca). Documento do app (dias, resumos, peso, meta) só é gravado se não mudou desde a leitura: se o app gravar no meio, o lote falha inteiro e basta rodar de novo. As regras reservam o prefixo `praxis_`: o app nunca cria um, então o `--undo` não alcança nada que o app gravou.

## Suplementos e remédios (fase 10)

O Hoje mostra os itens previstos para o dia por momento (manhã, noite...), com o check de 1 toque, o "3 de 5" e "Desfazer"; os "quando precisar" ficam numa linha à parte. `/suplementos` (pelo card e pelo Perfil) tem as abas Hoje · Todos: cadastrar e editar em folha (tipo, nome, dose em texto, momento, todo dia / dias da semana / quando precisar, observação), pausar, ordenar e excluir com confirmação. `/suplementos/:id` mostra a sequência, o % do mês, a última vez e o calendário, que também marca um dia que passou. O personal com vínculo ativo vê, no Resumo do aluno, a adesão da semana (só leitura). Remédio tem tom neutro e o aviso "Siga a orientação do seu médico."; o app não sugere dose.

- `users/{uid}/supplements/{id}`: `{ kind, name, dose, moment, schedule: { type, days? }, note, active, order, createdAt, updatedAt }`. Dias da semana: 0 = segunda ... 6 = domingo (o mesmo `weekdayIndex` do resto do app).
- `users/{uid}/supplementDays/{YYYY-MM-DD}`: `{ date, taken: { itemId: { at } } }`, 1 leitura para o Hoje.
- `users/{uid}/stats/supplements`: `{ items: { itemId: { monthDays: { 'YYYY-MM': ['DD'] } } } }`, os últimos 12 meses. **Escolha:** o agregado, e não a consulta dos dias do mês: o histórico do item e o card do personal leem 1 documento (a consulta leria até 31 por mês, 7 por aluno no painel). O agregado não tem `last` (a última vez sai do próprio calendário) para que marcar e desmarcar sejam deltas puros: no mesmo batch, merge só na chave do item no dia e `arrayUnion`/`arrayRemove` no dia do mês. Sem internet e sem cópia do resumo, a marcação grava do mesmo jeito; com dois aparelhos, uma não apaga a outra. Os meses que saem da janela são tirados quando o aparelho conhece o resumo (ou às cegas, os 3 que acabaram de sair do próprio item).
- Regras (`firestore.rules`): só o dono escreve, o personal com vínculo ativo lê; chaves fechadas, enums, nome até 80, dose até 60, observação até 140, até 60 marcações no dia e 60 itens no resumo, `updatedAt` do servidor; `taken` e `items` podem faltar (desmarcar num dia que o servidor ainda não tem cria o documento sem o mapa). Id `praxis_*` só pela migração.
- **Publicar: regras antes do app.** As regras de hoje recusam `stats/supplements`, e o check grava os dois no mesmo batch.

## Árvore de skills (fase 11)

`/skills` é o mapa de fases da calistenia: nível e XP no topo, a próxima skill recomendada (a disponível de menor tier na trilha com mais XP), as trilhas em pílulas (Todas + 9) e o caminho de cada trilha, um nó por skill na ordem pedagógica. Conquistada = ouro cheio; aguardando validação = ouro claro com relógio; em progresso = anel com o % do critério; disponível = contorno ouro; bloqueada = cadeado e o que falta. `/skills/:id` tem o critério em número grande, Como fazer · Progressões · Histórico, "Registrar tentativa" (folha: valor, séries, hoje ou ontem, observação) e, com o critério batido, "Marcar como conquistada" (tela de passar de fase; o mapa acende o que liberou). Progressões do catálogo abrem o exercício e têm "Adicionar ao meu treino" (o editor abre com ele no dia escolhido, sem salvar sozinho). Também: card no Hoje, aba Skills em `/progresso`, selo "Treina para …" na sessão, aba Skills do aluno para o personal (validar e desfazer) e o selo "N skills para validar" no painel.

- **Catálogo:** `content/skills/*.yaml`, uma trilha por arquivo (formato em `content/skills/LEIA-ME.md`), 75 skills em 9 trilhas. `npm run skills` confere (ids, pré-requisitos existentes, sem ciclo e nunca mais difíceis que a skill, toda trilha começando até o tier 4, exercícios que existem, músculos do mapa, XP pelo tier) e gera `public/catalog/skills.v1.json` (precache). O `npm test` falha se o JSON ficar desatualizado. `review: true` + `reviewNote` marcam o que espera o olhar do João. Os ids não mudam depois de publicados: o progresso das pessoas usa eles.
- `users/{uid}/skills/progress`: `{ skills: { id: { status, best, attempts (até 20), achievedAt?, validatedBy? } }, xp, level, lastSkill }`, 1 leitura para o mapa, o Hoje e o painel. **Escolha:** um documento só, com a validação dentro da skill. Cada gravação muda uma skill (merge só na entrada dela) e diz qual em `lastSkill`: é a entrada que as regras conferem, já que a regra não percorre mapa. O dono nunca cria nem troca `validatedBy` (só tira ao desfazer a conquista); o personal com vínculo ativo só grava `validatedBy` = ele, o nome do perfil e a hora do servidor, numa skill já conquistada, ou desfaz a própria. `xp` e `level` são o resumo que o app calcula (a tela recalcula sempre).
- **Validação:** com personal ativo, conquista feita depois do vínculo fica "aguardando validação". Ela já libera o caminho (o aluno não trava esperando), mas o XP só entra com a validação. O que a pessoa conquistou antes de ter personal continua valendo.
- **Navegação:** Hoje · Treino · Skills · Comida · Perfil; personal ganha Alunos como 6º item (o painel e as validações a um toque; quem é só aluno vê os mesmos 5). Seis itens dão ~55 px de largura cada em 390 px.
- **Publicar: regras antes do app.** Com as regras de hoje, `skills` cai na regra genérica: o aluno grava, mas o personal não valida.

## Relatórios e painel do personal (fase 5)

Os relatórios e o painel leem só resumos, um documento cada, gravados no mesmo batch que já existia:

- `stats/training` (ao concluir, editar e excluir sessão) ganhou `programs`: sessões por dia dos 5 programas usados por último, com quantos dias cada um tem. Dá os ciclos completos (marco "programa completo 4 vezes" no Hoje) e o "3/4" do painel. Fica pequeno: o Hoje e o painel leem ele.
- `stats/reports` (mesmo batch do `stats/training`): semana ISO (12 meses), mês (12) e tudo, cada um com sessões, volume, séries, duração das cronometradas, recordes e séries por músculo (`muscles`: principal 1, secundário meia; `direct`: só as do principal, para o alerta de músculo esquecido); os treinos de cada dia (calendário) e os 30 recordes mais recentes. Só os relatórios leem.
- `stats/nutrition` (mesmo batch do dia de comida, por merge na chave do dia): `{ 'YYYY-MM-DD': { kcal, proteinG, goalKcal, inTarget } }` dos dias com comida nos últimos 120 dias. Na meta = kcal a ±10% da meta do dia. O app tira os dias que saíram da janela; a regra aceita até 130 para dois aparelhos não travarem o registro de comida.

Painel do personal: 1 query de `coachLinks` + `stats/training` e `stats/nutrition` de cada aluno ativo, em paralelo e do cache. "Sumiu" = 5 dias ou mais sem treinar (quem nunca treinou conta desde que entrou); sumidos primeiro, depois por nome.

Dados de antes da fase 5 (o João migrado, alunos que já usavam): rodar o recálculo depois de publicar as regras e o app. As funções são as mesmas do app (`src/lib/reports/rebuild.js`); resumo que já está igual não é gravado e, se o app gravar no meio, o lote daquele usuário falha e basta rodar de novo.

```bash
# Ordem de publicação: regras primeiro (o app novo grava chaves que as regras antigas recusam), depois o app.
# 1. Conferir (padrão: não grava nada)
GOOGLE_APPLICATION_CREDENTIALS=/caminho/da/chave.json node scripts/rebuild-stats.mjs --all
# 2. Gravar (idempotente: rodar de novo não grava nada)
GOOGLE_APPLICATION_CREDENTIALS=/caminho/da/chave.json node scripts/rebuild-stats.mjs --all --apply
```

## Papéis

Todo mundo nasce `aluno`. `personal` só por script admin (custom claim + espelho em `users/{uid}.role`):

```bash
GOOGLE_APPLICATION_CREDENTIALS=/caminho/da/chave.json node scripts/set-role.mjs email@exemplo.com personal
```

A pessoa precisa ter entrado no app uma vez; o papel vale no próximo token (sair e entrar).

## Estrutura

- `src/app`: rotas, guards e shell (header + nav em ilha)
- `src/features`: telas por área (`auth`, `profile`, `today`, `training`, `food`, `students`)
- `src/components`: marca, avatar, estados vazios, aviso de versão; `ui/` = shadcn
- `src/lib`: Firebase, perfil, erros em PT-BR, utilidades; `auth-flow.js` (login do Google: domínio por host, popup ou redirect, erros e o estado do botão) e `pwa-routes.js` (o que o service worker não responde)
- `src/lib/catalog`: catálogo de exercícios (build, músculos, apelidos curados, busca)
- `src/lib/program`: regras do programa de treino (esquema, duração, bi-set, editor) e gravação no Firestore
- `src/lib/training`: treino registrado. Funções puras e testadas (datas locais e semana ISO, e1RM e recordes, pré-preenchimento, ordem do bi-set, descanso por timestamp, resumos `exerciseStats` e `stats/training`, rotação do dia) + `store.js` (Firestore) e `service.js` (concluir, editar e excluir num batch só; resumo pendente quando conclui sem internet e sem cópia no aparelho)
- `src/features/training/session`: tela da sessão (séries, descanso em tela própria com vibração e bip por WebAudio, wake lock)
- `src/lib/food`: alimentação. Funções puras e testadas (porção × gramas com a base guardada no item, totais, sugestão de metas, texto livre, Open Food Facts, tendência e ritmo do peso, copiar ontem, refeição salva, recentes, busca com apelidos) + `store.js` (Firestore: o dia só muda por deltas, `arrayUnion`/`arrayRemove` + `increment`, que não se apagam na fila offline nem com dois aparelhos) e `service.js` (peso + `stats/body` num batch, código de barras com cache)
- `src/lib/migration`: migração da Praxis (fase 6, regime na fase 10), funções puras testadas com um recorte do export (`tests/migration/praxis-mini.json`)
- `src/lib/supplements`: suplementos e remédios (fase 10), funções puras e testadas: itens do dia por frequência e dia da semana, grupos por momento, marcar e desfazer, ordem (`model.js`), o resumo por deltas, calendário, sequência, % do mês e a semana do personal (`history.js`) + `store.js` (Firestore)
- `src/features/supplements`: o card do Hoje, `/suplementos`, `/suplementos/:id`, a folha de cadastro e o card do personal
- `content/skills` + `src/lib/skills`: árvore de skills (fase 11). Catálogo em YAML e o build que confere o grafo (`build.js`), estados, critério, XP e nível, próxima recomendada, validação e evolução (`model.js`), geometria do caminho (`trail.js`), todos puros e testados, + `store.js` (Firestore)
- `src/features/skills`: `/skills` (mapa, trilhas, visão Todas), `/skills/:id` (tentativas, conquista, progressões), a tela de passar de fase, os pictogramas das trilhas, o card do Hoje, a aba do Progresso e a aba do personal
- `src/lib/reports`: relatórios (fase 5), funções puras e testadas: períodos e séries por músculo (`training.js`), aderência da dieta (`nutrition.js`), peso no período (`body.js`), painel do personal (`panel.js`), marcos (`milestones.js`) e o recálculo usado pelo script (`rebuild.js`)
- `src/features/progress`: `/progresso` (abas, período, calendário do mês, gráficos em SVG próprio, mapa de calor muscular) e o card de marco do Hoje; os mesmos relatórios aparecem só leitura em `/alunos/:alunoId`
- `src/features/food`: Comida, Adicionar (abas, busca, código de barras com `BarcodeDetector` ou `@zxing/browser` sob demanda), Escrever o que comi, Metas (do aluno e pelo personal), Peso e os cards do Hoje
- `public/catalog`: catálogos estáticos no precache do PWA (`exercises.v1.json`, `foods.v1.json`) e `NOTICE.md` com a origem e a licença
- `firestore.rules` + `tests/rules`: permissões (nega tudo por padrão)

## Login do Google (fase 9)

O Safari do iPhone barra o popup e isola o armazenamento de outro domínio: com o login rodando em `jota-fitnessapp.firebaseapp.com`, a volta do Google perdia o estado ("Unable to process request due to missing initial state") e o botão ficava girando. Como ficou:

- **Login no próprio domínio.** Em `jota-fit.web.app` (e `jota-fitnessapp.web.app`) o app usa o host atual como `authDomain` (`src/lib/auth-flow.js`). O Firebase Hosting serve `/__/auth/handler` e `/__/auth/iframe` em todo site e atende `/__/` antes de qualquer rewrite. Em localhost, preview e emulador vale `VITE_FIREBASE_AUTH_DOMAIN` (`jota-fitnessapp.firebaseapp.com`).
- **Redirect no celular, popup no computador.** iPhone, iPad, Android e app instalado vão direto por redirect; o computador abre popup e cai para o redirect se o navegador barrar. Na volta, a tela mostra "Entrando…"; erro aparece em PT-BR com "Tentar de novo" e a sugestão do link por e-mail. O botão tem teto de espera e destrava quando a pessoa volta para a aba. O `?next=` (o convite, por exemplo) volta junto.
- **Service worker fora de `/__/`.** `navigateFallbackDenylist` vem de `src/lib/pwa-routes.js`, e `node scripts/check-build.mjs` (roda no deploy, depois do build) confere no `dist/sw.js` que o app nunca responde `/__/auth/*`.

### Configuração exigida (manual, antes do deploy)

Google Cloud, projeto `jota-fitnessapp` → APIs e serviços → Credenciais → cliente OAuth **"Web client (auto created by Google Service)"** → **URIs de redirecionamento autorizados** (a API não edita esse cliente):

| URI | Para quê |
|---|---|
| `https://jota-fit.web.app/__/auth/handler` | **Nova e obrigatória:** o app publicado, a partir da fase 9 |
| `https://jota-fitnessapp.firebaseapp.com/__/auth/handler` | Já existe: localhost e qualquer endereço fora da lista acima |
| `https://jota-fitnessapp.web.app/__/auth/handler` | Só se o app for publicado também no site padrão do projeto |

Firebase → Authentication → Configurações → Domínios autorizados: conferir que estão `localhost`, `jota-fitnessapp.firebaseapp.com`, `jota-fitnessapp.web.app` (esses três vêm de fábrica) e `jota-fit.web.app`.

**Ordem:** primeiro a URI no cliente OAuth, depois `scripts/deploy-hosting.sh`. Publicar antes quebra o login do Google em `jota-fit.web.app`, inclusive no computador (o Google responde `redirect_uri_mismatch`); o link por e-mail continua funcionando. Se acontecer, adicionar a URI resolve sem novo deploy (o Google pode levar alguns minutos para aplicar).

Depois de publicar, testar em aparelho de verdade: Safari do iPhone, app instalado no iPhone, Chrome do Android e computador.
