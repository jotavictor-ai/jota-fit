# Jota Fit

App de treino e alimentação dos alunos do personal João Victor, com progressão de skills de calistenia (gamificação). O João usa como personal e como aluno.

- Plano completo: [`docs/PRD-JOTA-FIT-APP.md`](docs/PRD-JOTA-FIT-APP.md)
- Stack: Vite + React 19 + Tailwind 3 + shadcn (PWA), Firebase (Auth + Firestore em `southamerica-east1`, projeto `jota-fitnessapp`), deploy na Vercel.
- Segredos só nas variáveis da Vercel (`FIREBASE_SERVICE_ACCOUNT_B64`, `VITE_FIREBASE_*`). Nunca no repositório.

Status: fase 0 (fundação) pronta: login, perfil com papel, regras do Firestore testadas, PWA e shell.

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
- `firestore.rules` + `tests/rules`: permissões (nega tudo por padrão)

## Login do Google no celular (redirect)

O `vercel.json` faz proxy de `/__/auth/*` para `jota-fitnessapp.firebaseapp.com`. Para o redirect funcionar em navegadores que isolam cookies de terceiros (Safari, Chrome novo), `VITE_FIREBASE_AUTH_DOMAIN` na Vercel deve ser o domínio do app (`jota-fit.vercel.app`) e `https://jota-fit.vercel.app/__/auth/handler` precisa estar nas URIs de redirecionamento do cliente OAuth no Google Cloud.
