#!/usr/bin/env bash
# Publica a PRÉVIA do Explorer (incluindo o bloco previa de site.yaml) num canal do Firebase Hosting
# (endereço próprio, noindex, expira em 30 dias). Nunca toca no site principal (jota-fit.web.app).
# Medição desligada: a prévia não conta visita nem bate nas regras de produção.
# Uso: bash scripts/deploy-previa-explorer.sh [canal]   (padrão: explorer-f1)
set -e
cd "$(dirname "$0")/.."
source scripts/check-deploy.sh
canal="${1:-explorer-f1}"
set -a; . /root/.hermes/secrets/jota-fit-vite.env; set +a
export VITE_FIREBASE_AUTH_DOMAIN=jota-fitnessapp.firebaseapp.com
export EXPLORER_MEDICAO=desligada
export EXPLORER_PREVIA=1
npm run build
node scripts/check-build.mjs
firebase hosting:channel:deploy "$canal" --project jota-fitnessapp --only jota-fit --expires 30d
