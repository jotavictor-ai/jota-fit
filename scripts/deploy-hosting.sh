#!/usr/bin/env bash
# Publica o app no Firebase Hosting (jota-fit.web.app).
# Config web vem de /root/.hermes/secrets/jota-fit-vite.env (fora do repo).
# Antes do primeiro deploy da fase 9: https://jota-fit.web.app/__/auth/handler nas URIs de redirecionamento
# do cliente OAuth (README, "Login do Google"). Sem ela, o login do Google para de funcionar no site.
set -e
cd "$(dirname "$0")/.."
source scripts/check-deploy.sh
set -a; . /root/.hermes/secrets/jota-fit-vite.env; set +a
# Fora dos sites do Hosting (localhost, preview) o login usa este domínio; em jota-fit.web.app o app troca pelo
# próprio host em tempo de execução (src/lib/auth-flow.js).
export VITE_FIREBASE_AUTH_DOMAIN=jota-fitnessapp.firebaseapp.com
npm run build
node scripts/check-build.mjs
firebase deploy --only hosting --project jota-fitnessapp
