# Jota Fit

App de treino e alimentação dos alunos do personal João Victor, com progressão de skills de calistenia (gamificação). O João usa como personal e como aluno.

- Plano completo: [`docs/PRD-JOTA-FIT-APP.md`](docs/PRD-JOTA-FIT-APP.md)
- Stack: Vite + React 19 + Tailwind 3 + shadcn (PWA), Firebase (Auth + Firestore em `southamerica-east1`, projeto `jota-fitnessapp`), deploy na Vercel.
- Segredos só nas variáveis da Vercel (`FIREBASE_SERVICE_ACCOUNT_B64`, `VITE_FIREBASE_*`). Nunca no repositório.

Status: fases 0 a 4 prontas: login, convite de aluno, biblioteca com mapa muscular, programa e editor, treino registrado (sessão com descanso, resumo, histórico e progresso) e alimentação (diário por refeição, busca, recentes, refeições salvas, texto livre, código de barras pelo Open Food Facts, macros contra a meta, água, peso e metas pelo personal), tudo funcionando sem internet.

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
| `npm run icons` | Gera os PNGs do PWA a partir do monograma JF |
| `node scripts/build-catalog.mjs <praxis-exercises.json>` | Regera `public/catalog/exercises.v1.json` a partir do export do catálogo da Praxis |
| `node scripts/build-food-catalog.mjs <praxis/api/nutritionSeedBr.js> [praxis-foods.json]` | Regera `public/catalog/foods.v1.json` (seed BR da Praxis + apelidos curtos de `src/lib/food/aliases.js`) |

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
- `src/lib`: Firebase, perfil, erros em PT-BR, utilidades
- `src/lib/catalog`: catálogo de exercícios (build, músculos, apelidos curados, busca)
- `src/lib/program`: regras do programa de treino (esquema, duração, bi-set, editor) e gravação no Firestore
- `src/lib/training`: treino registrado. Funções puras e testadas (datas locais e semana ISO, e1RM e recordes, pré-preenchimento, ordem do bi-set, descanso por timestamp, resumos `exerciseStats` e `stats/training`, rotação do dia) + `store.js` (Firestore) e `service.js` (concluir, editar e excluir num batch só; resumo pendente quando conclui sem internet e sem cópia no aparelho)
- `src/features/training/session`: tela da sessão (séries, descanso em tela própria com vibração e bip por WebAudio, wake lock)
- `src/lib/food`: alimentação. Funções puras e testadas (porção × gramas com a base guardada no item, totais, sugestão de metas, texto livre, Open Food Facts, tendência e ritmo do peso, copiar ontem, refeição salva, recentes, busca com apelidos) + `store.js` (Firestore: o dia só muda por deltas, `arrayUnion`/`arrayRemove` + `increment`, que não se apagam na fila offline nem com dois aparelhos) e `service.js` (peso + `stats/body` num batch, código de barras com cache)
- `src/features/food`: Comida, Adicionar (abas, busca, código de barras com `BarcodeDetector` ou `@zxing/browser` sob demanda), Escrever o que comi, Metas (do aluno e pelo personal), Peso e os cards do Hoje
- `public/catalog`: catálogos estáticos no precache do PWA (`exercises.v1.json`, `foods.v1.json`) e `NOTICE.md` com a origem e a licença
- `firestore.rules` + `tests/rules`: permissões (nega tudo por padrão)

## Login do Google no celular (redirect)

O `vercel.json` faz proxy de `/__/auth/*` para `jota-fitnessapp.firebaseapp.com`. Para o redirect funcionar em navegadores que isolam cookies de terceiros (Safari, Chrome novo), `VITE_FIREBASE_AUTH_DOMAIN` na Vercel deve ser o domínio do app (`jota-fit.vercel.app`) e `https://jota-fit.vercel.app/__/auth/handler` precisa estar nas URIs de redirecionamento do cliente OAuth no Google Cloud.
