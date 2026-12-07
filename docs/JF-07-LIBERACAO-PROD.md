# JF-07: liberação em produção (só para frente)

Decisão do João (06/12/2026): migração só para frente, sem voltar para v1. Reversão = restaurar o backup verificado. Janela com o app fechado e online no momento do backfill.

## Pré-condições

1. Backup fresco de produção com contagem e hash (`jf-backup.mjs` da skill `jota-fit-product-ops`, arquivo 600 em `/root/.hermes/backups/jota-fit/`). Em 06/12 23:15Z: 415 documentos, hash `4eddfd8575535553`, idêntico à base do JF-07.
2. QA desta branch: `npm run lint`, `npx vitest run`, `npm run build`, `npm run test:rules`, `npm run test:migration`.
3. **Escritores fora das regras parados ou já em v2.** O adaptador do Alfred (Admin SDK, fora da VPS) gravou em novembro os 2 programas, 7 dias de comida e 5 sessões no formato v1 (`hermesRequests`). Depois da migração, uma gravação v1 dele num documento migrado ou deixa o documento em v1 (o app lê, mas não edita dia de comida v1) ou, se ele ler e regravar o dia, esconde os itens v2. Antes do passo 3: o adaptador grava v2, ou o João para de registrar treino e comida pelo Alfred até isso acontecer.

## Passos

1. **Regras v1+v2** (já aceitam os dois formatos): `firebase deploy --only firestore:rules --project jota-fitnessapp`.
2. **App novo** (lê v1 e v2, grava só v2): `git push` e `bash scripts/deploy-hosting.sh`; conferir o `assets/index-*.js` servido contra `dist/`.
3. **Backfill com o app fechado e online**:
   - `GOOGLE_APPLICATION_CREDENTIALS=<admin> node scripts/jf07-backfill.mjs dry-run --input <backup fresco> --production jota-fitnessapp --i-have-a-verified-backup` (espera 57 pais, 890 filhos, 947 documentos v2, 1 ponteiro);
   - mesmo comando com `apply`, depois `verify`;
   - backup novo depois e `node scripts/jf07-reconstruct-check.mjs <antes> <depois>`: só passa se todo documento fora do JF-07 for idêntico, cada pai remontado dos filhos for idêntico ao v1 e os únicos documentos novos forem os 890 filhos previstos.
4. **Regras recusando escrita v1** (passo separado, depois do 3 verificado; commit `queima/jf07-step4`): documento v2 de programa, sessão ou dia de comida não volta para v1 (atualização exige `schemaVersion == 2` quando o documento já é v2) e dia de comida novo só nasce v2 (o app novo não edita dia v1, então um dia v1 criado por app antigo em cache ficaria travado). Programa e sessão v1 novos seguem aceitos porque o app novo os converte ao editar. Prova: `tests/rules/jf07-passo4.test.js` falha 3/3 nas regras anteriores e passa 3/3 nas novas; suíte de regras 243/243. Deploy só das regras.

## Reversão

Não há volta para v1 pelo app. Se o passo 3 falhar no verify ou na reconstrução: restaurar os documentos do backup fresco com o Admin SDK (pais em v1 sobrescritos com o conteúdo do backup, filhos v2 apagados) e repetir a checagem de reconstrução contra o próprio backup (deve dar 415 iguais).
