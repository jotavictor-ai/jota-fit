#!/usr/bin/env bash
# Publica o app no Firebase Hosting (jota-fit.web.app).
# Config web vem de /root/.hermes/secrets/jota-fit-vite.env (fora do repo).
set -e
cd "$(dirname "$0")/.."
set -a; . /root/.hermes/secrets/jota-fit-vite.env; set +a
export VITE_FIREBASE_AUTH_DOMAIN=jota-fitnessapp.firebaseapp.com
npm run build
firebase deploy --only hosting --project jota-fitnessapp
