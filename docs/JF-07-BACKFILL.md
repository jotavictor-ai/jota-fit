# JF-07: backfill local de documentos v2

O script `scripts/jf07-backfill.mjs` aceita somente `FIRESTORE_EMULATOR_HOST` em `127.0.0.1` ou `localhost` e usa sempre o projeto `demo-jotafit`. Nenhuma etapa consulta produção. O argumento `--input` aponta para um backup JSON local no formato caminho do documento para dados. As datas `_ts` são restauradas como timestamps do Firestore.

## Etapas no mesmo emulador

1. `node scripts/jf07-backfill.mjs seed --input /root/.hermes/backups/jota-fit/jf07-base.json` exige emulador vazio e importa os 415 documentos do backup.
2. `node scripts/jf07-backfill.mjs dry-run --input /root/.hermes/backups/jota-fit/jf07-base.json` confere a presença dos pais e mede 57 pais e 890 filhos, 947 documentos v2.
3. `node scripts/jf07-backfill.mjs apply --input /root/.hermes/backups/jota-fit/jf07-base.json` escreve somente filhos ausentes em lotes de até 400, marca cada pai como v2 após os filhos e define o ponteiro único do programa. Recusa divergência em documento existente.
4. `node scripts/jf07-backfill.mjs verify --input /root/.hermes/backups/jota-fit/jf07-base.json` compara todos os 57 pais e 890 filhos com o backup, confere o ponteiro e remove filhos órfãos fora do plano. Um filho esperado ausente ou alterado faz a verificação falhar.

O teste `tests/migration/jf07-backfill.test.js` executa as quatro etapas, repete `apply` e `verify`, injeta um filho órfão e depois uma alteração inválida. Use uma configuração temporária de portas próprias para `firebase emulators:exec`; o emulador é encerrado ao fim do teste.

O backfill usa IDs determinísticos. Dias, itens de programa, exercícios e séries usam a posição com largura fixa; itens alimentares usam o ID estável do próprio item e `itemOrder` preserva a ordem original. Os dados v1 não são apagados do backup. A flag legada `active` permanece no documento, mas a leitura do app usa somente `users/{uid}.activeProgramId`.
