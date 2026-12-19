#!/usr/bin/env bash
# Também executado pelo predeploy do Firestore. Os dois emuladores são locais.
set -e
checked_revision=$(git rev-parse --verify HEAD)
(
  unset FIRESTORE_EMULATOR_HOST FIREBASE_AUTH_EMULATOR_HOST GCLOUD_PROJECT GOOGLE_CLOUD_PROJECT
  export JF07_ADAPTER="${JF07_ADAPTER:-/root/.hermes/workspaces/labs/hermes-gpt/extensions/apps_access/jotafit_adapter.mjs}"
  export PRAXIS_EXPORT="${PRAXIS_EXPORT:-$PWD/.agent-context/data/praxis-export.json}"
  for input in "$JF07_ADAPTER" "$PRAXIS_EXPORT"; do
    if [[ ! -f $input || ! -r $input ]]; then
      echo "Publicação bloqueada: falta a entrada de teste $input" >&2
      exit 1
    fi
  done
  npm run test:rules
  npm test
  npm run test:migration
)

# Só os scripts de Hosting carregam este arquivo com source. O recibo dura
# até o fim do script e impede que um deploy direto omita a conferência.
if [[ ${BASH_SOURCE[0]} != "$0" ]]; then
  JOTA_FIT_CHECK=$(mktemp "${TMPDIR:-/tmp}/jota-fit-check.XXXXXXXX")
  trap 'rm -f -- "$JOTA_FIT_CHECK"' EXIT
  printf '%s\n' "$checked_revision" > "$JOTA_FIT_CHECK"
  export JOTA_FIT_CHECK
fi
