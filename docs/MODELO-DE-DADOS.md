# Modelo de dados do Jota Fit

Conferido em 06/12/2026 na base `42c6d0e`. Os caminhos abaixo partem de `documents` no banco `(default)`. O catálogo de exercícios, alimentos e skills é estático. O Firestore guarda os dados das contas. [Catálogos](../public/catalog/) · [Configuração](../firebase.json)

## Identidade, convite e vínculo

- **`users/{uid}`** guarda nome, e-mail, foto, papel, datas e `activeProgramId`. A pessoa cria o próprio perfil como `aluno`, com o e-mail da sessão, e pode atualizar nome e foto. O dono e o personal ativo podem trocar somente o ponteiro do programa, que as regras exigem apontar para um programa existente dessa conta. A flag `active` dos programas legados não participa da leitura. O script administrativo atribui a claim `role` e espelha o papel no perfil. As regras usam a claim do token para conceder acesso de personal. O utilitário recebe o e-mail de uma conta já criada e o novo papel. Sair e entrar renova o token. [Perfil](../src/lib/profile.js) · [Atribuição de papel](../scripts/set-role.mjs) · [Regras do perfil](../firestore.rules#L92)
- **`invites/{token}`** guarda autor, validade, estado e quem usou o convite. Uma pessoa autenticada com o link pode obter o documento. O personal cria um convite com validade de até sete dias. O autor pode listar os seus, revogar um ainda aberto ou excluir. O aluno consome o convite e cria o vínculo no mesmo lote. [Store de acompanhamento](../src/lib/coach.js) · [Regras de convite](../firestore.rules#L844)
- **`coachLinks/{personalUid}_{alunoId}`** identifica os dois participantes. No aceite, o aluno cria o vínculo como `active`. Os participantes leem o vínculo existente. Se ainda não existir, só quem aparece no ID pode consultá-lo. O personal pode pausar, retomar ou remover, e o aluno pode sair. Para acessar dados do aluno, `hasActiveLink` confere o estado, `personalUid` e `alunoId` no documento do par. Pausar ou excluir o vínculo retira esse acesso no servidor. [Verificação dos participantes](../firestore.rules#L27) · [Teste de pausa e encerramento](../tests/rules/colecoes.test.js)

## Documentos de cada conta

Nesta tabela, os caminhos ficam sob `users/{uid}/`. **Dono** é a pessoa com esse UID. **Personal ativo** tem a claim e o vínculo ativo com ela. Uma subcoleção nova precisa de permissão explícita. `foodLogs` e `goals` conservam regras recursivas próprias para o legado. O curinga final nega leitura e gravação nos demais caminhos. [Regras](../firestore.rules) · [Cobertura por coleção](../tests/rules/colecoes.test.js)

| Caminho | Conteúdo | Leitura e gravação pelo app |
| --- | --- | --- |
| `programs/{id}` | Programa com metadados, autoria e links de vídeo; v2 guarda dias em `days/{00..13}` e itens em `items/{00..29}` | Dono e personal ativo leem e criam. O personal ativo edita e exclui. O dono edita ou exclui o que criou. O programa apontado por `activeProgramId` não pode ser excluído antes da troca do ponteiro. |
| `exercises/{id}` | Exercício criado pela pessoa, músculos, equipamento, instruções e forma de registrar | Só o dono lê e grava. |
| `sessions/{id}` | Sessão com origem, estado, totais e recordes; v2 guarda exercícios em `exercises/{00..39}` e séries em `sets/{00..19}` | Dono e personal ativo leem. O dono cria como `active`, continua, conclui (`done`), descarta (`discarded`), edita ou exclui, respeitando a origem e as transições de estado. A conclusão muda o pai em uma escrita final após os filhos. |
| `sessionLocks/active` | ID da sessão ativa; criado e removido junto com a sessão em lote | Só o dono lê e grava. A regra impede substituir a trava enquanto a sessão vinculada estiver ativa. |
| `exerciseStats/{id}` | Última marca, melhor resultado, histórico e contagem por exercício | Dono e personal ativo leem. O dono grava e pode excluir. |
| `stats/{id}` | Cinco resumos descritos abaixo | Dono e personal ativo leem. Só o dono cria ou atualiza os resumos previstos. |
| `foodDays/{data}` | Água, totais e meta; v2 guarda `itemOrder` e itens em `items/{id}` | Dono e personal ativo leem. O dono grava e exclui. O ID estável evita colisão entre adições de aparelhos diferentes. A regra impede conversão de v1 para v2 pelo cliente, para preservar itens legados. |
| `foods/{id}`, `meals/{id}` | Alimentos próprios ou salvos por código de barras, refeições salvas com itens e totais | Dono e personal ativo leem. O dono grava e exclui. |
| `weights/{data}` | Peso e observação do dia | Dono e personal ativo leem. O dono grava e exclui. |
| `nutrition/profile` | Meta de energia, macros, água, peso e quem a definiu | Dono e personal ativo leem e podem definir a meta, com identificação de quem gravou. |
| `intake/main` | Ficha de objetivo, experiência, equipamento, limitações, medidas e alimentação | Dono e personal ativo leem. O dono preenche e atualiza. |
| `supplements/{id}`, `supplementDays/{data}` | Suplemento ou remédio com dose, frequência, ordem e estado. O dia reúne as marcações `taken` por ID | Dono e personal ativo leem. O dono grava e exclui. A marcação ou o desfazer atualiza o dia e o resumo mensal no mesmo lote. |
| `skills/progress` | Progresso do mapa inteiro, indexado pelo ID publicado de cada skill | Dono e personal ativo leem esse documento exato. O dono registra e corrige. O personal ativo valida nos limites descritos abaixo. |
| `foodLogs/{rest=**}`, `goals/{rest=**}` | Registros legados incluídos na exportação | Dono e personal ativo leem ambos. O dono grava ambos. O personal ativo também grava `goals`. |

Nos caminhos por data, o ID tem a forma `YYYY-MM-DD`. O diário alimenta os totais por deltas e o peso atualiza `stats/body` em lote. Os documentos de exercícios próprios são privados mesmo quando há acompanhamento. [Store de alimentação](../src/lib/food/store.js) · [Marcações](../src/lib/supplements/store.js) · [Regras de exercícios próprios](../firestore.rules#L190)

## Resumos em `stats`

| Documento | O que reúne e quem usa |
| --- | --- |
| `training` | Última sessão, semana ISO, volume, séries, sequência de semanas, calendário de até 12 meses e contagem por dia dos cinco programas mais recentes. Hoje e painel leem o resumo. A sequência de dias do passe Fitfolio é calculada a partir do calendário. [Cálculo](../src/lib/training/stats.js) |
| `reports` | Totais por semana, mês e período completo, sessões por dia, volume e séries por músculo e até 30 recordes recentes. É atualizado junto com o resumo de treino. [Relatórios de treino](../src/lib/reports/training.js) |
| `nutrition` | `days` guarda kcal, proteína, meta calórica e se o dia ficou na faixa de 10% da meta. O app mantém uma janela de 120 dias para o painel e os relatórios. [Resumo de alimentação](../src/lib/reports/nutrition.js) |
| `body` | Primeira e última pesagens, medidas recentes, tendência e ritmo semanal. Alimenta o histórico de peso e os relatórios de medidas. [Leitura das medidas](../src/lib/reports/body.js) · [Gravação](../src/lib/food/store.js) |
| `supplements` | `items` reúne os dias marcados de cada item, por mês, numa janela de 12 meses. O histórico e a adesão semanal do personal usam essa contagem. [Calendário de marcações](../src/lib/supplements/history.js) |

Na lista de alunos, os vínculos chegam em páginas de 20. As leituras de `stats/training` e `stats/nutrition` acontecem em paralelo por vínculo ativo da página carregada. A página também consulta convites, ficha e progresso de skills para exibir as pendências. No Perfil, o total de alunos ativos usa contagem agregada no servidor, filtrada por personal e status, com índice composto em `firestore.indexes.json`; sem conexão, o total fica indisponível. Para dados antigos, `scripts/rebuild-stats.mjs` recalcula treino, relatórios e nutrição com as funções do app. O modo padrão compara com o destino. A aplicação das diferenças usa a versão lida para detectar edição concorrente. [Painel](../src/features/students/panel.js) · [Tela de alunos](../src/features/students/StudentsPage.jsx) · [Contagem](../src/lib/coach.js) · [Recálculo](../scripts/rebuild-stats.mjs)

## Progresso e validação de skills

`skills/progress` guarda `skills`, `xp`, `level`, `lastSkill` e `updatedAt`. Cada entrada reúne estado, melhor marca, até 20 tentativas e, quando se aplica, data da conquista e assinatura `validatedBy`. O dono pode alterar uma entrada por gravação, indicada por `lastSkill`. Para apagá-la, o store remove a chave. Uma chave presente com valor nulo é recusada. [Store](../src/lib/skills/store.js) · [Formato e progressão](../src/lib/skills/model.js) · [Regras da gravação](../firestore.rules#L784)

A tela calcula o XP confirmado e o XP em validação a partir do catálogo, das conquistas e do vínculo. Uma conquista a partir do início do acompanhamento ativo libera o caminho e aguarda assinatura para somar XP. As conquistas anteriores continuam valendo. No muscle up limpo, a marca que ainda aguarda técnica precisa da confirmação dos itens do critério. O elástico é registrado à parte. O personal ativo pode assinar uma conquista ou a marca técnica elegível e retirar a própria assinatura. A operação dele altera a validação daquela entrada, `lastSkill` e a data de atualização. [Cálculo](../src/lib/skills/model.js) · [Assinatura](../firestore.rules#L811) · [Testes do critério](../tests/rules/skills-criterio.test.js)

Na gravação do dono, as regras conferem a faixa de XP do nível, o teto de 400 pontos por entrada do mapa e os valores permitidos quando o mapa tem uma única entrada e XP positivo. No documento existente, uma gravação do dono que preserva a entrada também deve preservar o resumo. O app mantém a assinatura em campo próprio para uma edição do aluno não sobrescrever a validação feita em outro aparelho. [Consistência do resumo](../firestore.rules#L771) · [Testes de progresso e assinatura](../tests/rules/skills.test.js)

## IDs da migração da Praxis

O importador usa IDs determinísticos `praxis_*` nos programas, sessões, exercícios próprios, alimentos, refeições e itens do regime que importa. As regras reservam esse prefixo na criação pelo cliente dessas coleções. Os documentos por data e os resumos usam os IDs normais do app. Dias de alimentação e de suplementos podem conter tanto registros locais quanto itens ou marcações com prefixo. [Mapeamento](../src/lib/migration/praxis.js) · [Testes do prefixo](../tests/rules/migration.test.js)

O modo padrão de `scripts/migrate-praxis.mjs` é a simulação. O importador usa as sessões concluídas e preserva a meta que já existe, salvo pedido explícito de substituição (`--replace-profile`). `--apply` pode regravar um documento importado que a pessoa já editou. `--only regime` restringe a operação a suplementos, remédios, marcações e seu resumo. `--undo` remove os registros da migração que identifica pelo prefixo, limpa itens dos dias e recompõe os resumos afetados. Pesagens e meta usam IDs compartilhados com o app e são preservadas ao desfazer. A suíte prova o ciclo no emulador com um export fictício. [Importador](../scripts/migrate-praxis.mjs) · [Comportamento do desfazer](../src/lib/migration/praxis.js#L1005) · [Prova da migração](../tests/migration/migrate.test.js)

## Caminhos encontrados no cliente

O gerador lê as referências diretas de documento e coleção em `src/lib` e a lista de subcoleções do leitor de exportação. `{id}` representa um identificador variável. Abaixo vêm as permissões efetivas declaradas nas regras. [Gerador](../scripts/docs-gen.mjs)

<!-- docs-gen:inicio stores -->

| Módulo | Caminhos construídos a partir de `db` |
| --- | --- |
| [src/lib/coach.js](../src/lib/coach.js) | `/coachLinks/{id}`, `/invites/{id}`, `/users/{uid}` |
| [src/lib/exercises.js](../src/lib/exercises.js) | `/users/{uid}/exercises/{id}` |
| [src/lib/exportacao/leitura.js](../src/lib/exportacao/leitura.js) | `/coachLinks/{id}`, `/invites/{id}`, `/users/{uid}` |
| [src/lib/food/store.js](../src/lib/food/store.js) | `/users/{uid}/foodDays/{id}`, `/users/{uid}/foods/{id}`, `/users/{uid}/meals/{id}`, `/users/{uid}/nutrition/profile`, `/users/{uid}/stats/body`, `/users/{uid}/stats/nutrition`, `/users/{uid}/weights/{id}` |
| [src/lib/intake/store.js](../src/lib/intake/store.js) | `/users/{uid}/intake/main` |
| [src/lib/jf07-firestore.js](../src/lib/jf07-firestore.js) | `/users/{uid}` |
| [src/lib/profile.js](../src/lib/profile.js) | `/users/{uid}` |
| [src/lib/program/programs.js](../src/lib/program/programs.js) | `/users/{uid}`, `/users/{uid}/programs/{id}` |
| [src/lib/skills/store.js](../src/lib/skills/store.js) | `/users/{uid}/skills/progress` |
| [src/lib/supplements/store.js](../src/lib/supplements/store.js) | `/users/{uid}/stats/supplements`, `/users/{uid}/supplementDays/{id}`, `/users/{uid}/supplements/{id}` |
| [src/lib/training/store.js](../src/lib/training/store.js) | `/users/{uid}/exerciseStats/{id}`, `/users/{uid}/sessionLocks/active`, `/users/{uid}/sessions/{id}`, `/users/{uid}/stats/reports`, `/users/{uid}/stats/training` |

O exportador pagina as subcoleções `programs`, `exercises`, `sessions`, `exerciseStats`, `foodDays`, `foods`, `meals`, `weights`, `stats`, `intake`, `nutrition`, `supplements`, `supplementDays`, `goals`, `foodLogs` sob o perfil (15 no total). [Leitor da exportação](../src/lib/exportacao/leitura.js)

<!-- docs-gen:fim stores -->

## Permissões por documento

Cada linha reproduz uma cláusula `allow` com o caminho completo e o ponto exato em `firestore.rules`. `Obter um` autoriza a leitura por identificador. `Listar` cobre consultas. Uma condição `false` não concede a operação. [Testes das regras](../tests/rules/)

<!-- docs-gen:inicio regras -->

| Documento | Operação | Condição que libera o acesso | Regra |
| --- | --- | --- | --- |
| `/users/{uid}` | Ler | `isOwner(uid) \|\| isActiveCoachOf(uid)` | [L127](../firestore.rules#L127) |
| `/users/{uid}` | Criar | `isOwner(uid) && isValidNewUser()` | [L128](../firestore.rules#L128) |
| `/users/{uid}` | Alterar | `(isOwner(uid) && isValidUserUpdate()) \|\| ((isOwner(uid) \|\| isActiveCoachOf(uid)) && isValidActiveProgramUpdate())` | [L129](../firestore.rules#L129) |
| `/users/{uid}` | Excluir | `false` | [L131](../firestore.rules#L131) |
| `/users/{uid}/foodLogs/{rest=**}` | Ler | `isOwner(uid) \|\| isActiveCoachOf(uid)` | [L135](../firestore.rules#L135) |
| `/users/{uid}/foodLogs/{rest=**}` | Gravar | `isOwner(uid)` | [L136](../firestore.rules#L136) |
| `/users/{uid}/goals/{rest=**}` | Ler, Gravar | `isOwner(uid) \|\| isActiveCoachOf(uid)` | [L140](../firestore.rules#L140) |
| `/users/{uid}/programs/{programId}` | Ler | `isOwner(uid) \|\| isActiveCoachOf(uid)` | [L196](../firestore.rules#L196) |
| `/users/{uid}/programs/{programId}` | Criar | `(isOwner(uid) \|\| isActiveCoachOf(uid)) && !isMigrationId(programId) && validProgramWrite(request.resource.data) && request.resource.data.createdBy == request.auth.uid && request.resource.data.createdAt == request.time` | [L198](../firestore.rules#L198) |
| `/users/{uid}/programs/{programId}` | Alterar | `(isArchivingOrphan() \|\| ((isActiveCoachOf(uid) \|\| (isOwner(uid) && isCreator())) && validProgramWrite(request.resource.data) && request.resource.data.createdBy == resource.data.createdBy && request.resource.data.createdByName == resource.data.createdByName && request.resource.data.createdAt == resource.data.createdAt)) && (resource.data.get('schemaVersion', null) != 2 \|\| request.resource.data.get('schemaVersion', null) == 2)` | [L205](../firestore.rules#L205) |
| `/users/{uid}/programs/{programId}` | Excluir | `(isActiveCoachOf(uid) \|\| (isOwner(uid) && isCreator())) && getAfter(/databases/$(database)/documents/users/$(uid)).data.get('activeProgramId', null) != programId` | [L213](../firestore.rules#L213) |
| `/users/{uid}/programs/{programId}/days/{dayId}` | Ler | `isOwner(uid) \|\| isActiveCoachOf(uid)` | [L259](../firestore.rules#L259) |
| `/users/{uid}/programs/{programId}/days/{dayId}` | Criar, Alterar | `(isActiveCoachOf(uid) \|\| (isOwner(uid) && getAfter(/databases/$(database)/documents/users/$(uid)/programs/$(programId)).data.createdBy == uid)) && programIsV2() && validDay(request.resource.data)` | [L260](../firestore.rules#L260) |
| `/users/{uid}/programs/{programId}/days/{dayId}` | Excluir | `isActiveCoachOf(uid) \|\| (isOwner(uid) && getAfter(/databases/$(database)/documents/users/$(uid)/programs/$(programId)).data.createdBy == uid)` | [L263](../firestore.rules#L263) |
| `/users/{uid}/programs/{programId}/days/{dayId}/items/{itemId}` | Ler | `isOwner(uid) \|\| isActiveCoachOf(uid)` | [L291](../firestore.rules#L291) |
| `/users/{uid}/programs/{programId}/days/{dayId}/items/{itemId}` | Criar, Alterar | `(isActiveCoachOf(uid) \|\| (isOwner(uid) && getAfter(/databases/$(database)/documents/users/$(uid)/programs/$(programId)).data.createdBy == uid)) && dayIsV2() && validItem(request.resource.data)` | [L292](../firestore.rules#L292) |
| `/users/{uid}/programs/{programId}/days/{dayId}/items/{itemId}` | Excluir | `isActiveCoachOf(uid) \|\| (isOwner(uid) && getAfter(/databases/$(database)/documents/users/$(uid)/programs/$(programId)).data.createdBy == uid)` | [L295](../firestore.rules#L295) |
| `/users/{uid}/exercises/{exerciseId}` | Ler | `isOwner(uid)` | [L324](../firestore.rules#L324) |
| `/users/{uid}/exercises/{exerciseId}` | Criar | `isOwner(uid) && !isMigrationId(exerciseId) && isValidExercise(request.resource.data) && request.resource.data.createdAt == request.time` | [L325](../firestore.rules#L325) |
| `/users/{uid}/exercises/{exerciseId}` | Alterar | `isOwner(uid) && isValidExercise(request.resource.data) && request.resource.data.createdAt == resource.data.createdAt` | [L329](../firestore.rules#L329) |
| `/users/{uid}/exercises/{exerciseId}` | Excluir | `isOwner(uid)` | [L332](../firestore.rules#L332) |
| `/users/{uid}/sessionLocks/{lockId}` | Ler | `isOwner(uid)` | [L348](../firestore.rules#L348) |
| `/users/{uid}/sessionLocks/{lockId}` | Criar | `isOwner(uid) && lockId == 'active' && request.resource.data.keys().hasOnly(['sessionId']) && request.resource.data.sessionId is string && existsAfter(sessionPath(request.resource.data.sessionId)) && getAfter(sessionPath(request.resource.data.sessionId)).data.status == 'active' && getAfter(sessionPath(request.resource.data.sessionId)).data.activeLock == true` | [L349](../firestore.rules#L349) |
| `/users/{uid}/sessionLocks/{lockId}` | Alterar | `false` | [L355](../firestore.rules#L355) |
| `/users/{uid}/sessionLocks/{lockId}` | Excluir | `isOwner(uid) && lockId == 'active' && (!existsAfter(sessionPath(resource.data.sessionId)) \|\| getAfter(sessionPath(resource.data.sessionId)).data.status != 'active')` | [L356](../firestore.rules#L356) |
| `/users/{uid}/sessions/{sessionId}` | Ler | `isOwner(uid) \|\| isActiveCoachOf(uid)` | [L419](../firestore.rules#L419) |
| `/users/{uid}/sessions/{sessionId}` | Criar | `isOwner(uid) && !isMigrationId(sessionId) && validSessionWrite(request.resource.data) && request.resource.data.status == 'active' && request.resource.data.get('activeLock', false) == true && !exists(activeLockPath()) && getAfter(activeLockPath()).data.sessionId == sessionId && request.resource.data.createdAt == request.time` | [L420](../firestore.rules#L420) |
| `/users/{uid}/sessions/{sessionId}` | Alterar | `isOwner(uid) && validSessionWrite(request.resource.data) && (resource.data.get('schemaVersion', null) != 2 \|\| request.resource.data.get('schemaVersion', null) == 2) && keepsOrigin() && isValidTransition() && (!resource.data.get('activeLock', false) \|\| resource.data.status != 'active' \|\| (request.resource.data.status == 'active' ? getAfter(activeLockPath()).data.sessionId == sessionId : !existsAfter(activeLockPath())))` | [L428](../firestore.rules#L428) |
| `/users/{uid}/sessions/{sessionId}` | Excluir | `isOwner(uid) && (resource.data.status != 'active' \|\| !resource.data.get('activeLock', false) \|\| !existsAfter(activeLockPath()))` | [L437](../firestore.rules#L437) |
| `/users/{uid}/sessions/{sessionId}/exercises/{itemId}` | Ler | `isOwner(uid) \|\| isActiveCoachOf(uid)` | [L486](../firestore.rules#L486) |
| `/users/{uid}/sessions/{sessionId}/exercises/{itemId}` | Criar, Alterar | `isOwner(uid) && validExercise(request.resource.data)` | [L487](../firestore.rules#L487) |
| `/users/{uid}/sessions/{sessionId}/exercises/{itemId}` | Excluir | `isOwner(uid)` | [L488](../firestore.rules#L488) |
| `/users/{uid}/sessions/{sessionId}/exercises/{itemId}/sets/{setId}` | Ler | `isOwner(uid) \|\| isActiveCoachOf(uid)` | [L508](../firestore.rules#L508) |
| `/users/{uid}/sessions/{sessionId}/exercises/{itemId}/sets/{setId}` | Criar, Alterar | `isOwner(uid) && validSet(request.resource.data)` | [L509](../firestore.rules#L509) |
| `/users/{uid}/sessions/{sessionId}/exercises/{itemId}/sets/{setId}` | Excluir | `isOwner(uid)` | [L510](../firestore.rules#L510) |
| `/users/{uid}/exerciseStats/{exerciseId}` | Ler | `isOwner(uid) \|\| isActiveCoachOf(uid)` | [L530](../firestore.rules#L530) |
| `/users/{uid}/exerciseStats/{exerciseId}` | Criar, Alterar | `isOwner(uid) && isValidExerciseStats(request.resource.data)` | [L531](../firestore.rules#L531) |
| `/users/{uid}/exerciseStats/{exerciseId}` | Excluir | `isOwner(uid)` | [L532](../firestore.rules#L532) |
| `/users/{uid}/stats/{statsId}` | Ler | `isOwner(uid) \|\| isActiveCoachOf(uid)` | [L633](../firestore.rules#L633) |
| `/users/{uid}/stats/{statsId}` | Criar, Alterar | `isOwner(uid) && ((statsId == 'training' && isValidTrainingStats(request.resource.data)) \|\| (statsId == 'body' && isValidBodyStats(request.resource.data)) \|\| (statsId == 'reports' && isValidReportsStats(request.resource.data)) \|\| (statsId == 'nutrition' && isValidNutritionStats(request.resource.data)) \|\| (statsId == 'supplements' && isValidSupplementStats(request.resource.data)))` | [L634](../firestore.rules#L634) |
| `/users/{uid}/stats/{statsId}` | Excluir | `false` | [L640](../firestore.rules#L640) |
| `/users/{uid}/foodDays/{dayId}` | Ler | `isOwner(uid) \|\| isActiveCoachOf(uid)` | [L684](../firestore.rules#L684) |
| `/users/{uid}/foodDays/{dayId}` | Criar | `isOwner(uid) && validFoodDayWrite(request.resource.data) && request.resource.data.get('schemaVersion', null) == 2` | [L687](../firestore.rules#L687) |
| `/users/{uid}/foodDays/{dayId}` | Alterar | `isOwner(uid) && validFoodDayWrite(request.resource.data) && resource.data.get('schemaVersion', null) == request.resource.data.get('schemaVersion', null)` | [L690](../firestore.rules#L690) |
| `/users/{uid}/foodDays/{dayId}` | Excluir | `isOwner(uid)` | [L692](../firestore.rules#L692) |
| `/users/{uid}/foodDays/{dayId}/items/{itemId}` | Ler | `isOwner(uid) \|\| isActiveCoachOf(uid)` | [L727](../firestore.rules#L727) |
| `/users/{uid}/foodDays/{dayId}/items/{itemId}` | Criar, Alterar | `isOwner(uid) && getAfter(/databases/$(database)/documents/users/$(uid)/foodDays/$(dayId)).data.schemaVersion == 2 && validFoodItem(request.resource.data)` | [L728](../firestore.rules#L728) |
| `/users/{uid}/foodDays/{dayId}/items/{itemId}` | Excluir | `isOwner(uid)` | [L731](../firestore.rules#L731) |
| `/users/{uid}/foods/{foodId}` | Ler | `isOwner(uid) \|\| isActiveCoachOf(uid)` | [L760](../firestore.rules#L760) |
| `/users/{uid}/foods/{foodId}` | Criar | `isOwner(uid) && !isMigrationId(foodId) && isValidFood(request.resource.data) && request.resource.data.createdAt == request.time` | [L761](../firestore.rules#L761) |
| `/users/{uid}/foods/{foodId}` | Alterar | `isOwner(uid) && isValidFood(request.resource.data) && request.resource.data.createdAt == resource.data.createdAt` | [L765](../firestore.rules#L765) |
| `/users/{uid}/foods/{foodId}` | Excluir | `isOwner(uid)` | [L768](../firestore.rules#L768) |
| `/users/{uid}/meals/{mealId}` | Ler | `isOwner(uid) \|\| isActiveCoachOf(uid)` | [L784](../firestore.rules#L784) |
| `/users/{uid}/meals/{mealId}` | Criar | `isOwner(uid) && !isMigrationId(mealId) && isValidMeal(request.resource.data) && request.resource.data.createdAt == request.time` | [L785](../firestore.rules#L785) |
| `/users/{uid}/meals/{mealId}` | Alterar | `isOwner(uid) && isValidMeal(request.resource.data) && request.resource.data.createdAt == resource.data.createdAt` | [L789](../firestore.rules#L789) |
| `/users/{uid}/meals/{mealId}` | Excluir | `isOwner(uid)` | [L792](../firestore.rules#L792) |
| `/users/{uid}/weights/{dayId}` | Ler | `isOwner(uid) \|\| isActiveCoachOf(uid)` | [L809](../firestore.rules#L809) |
| `/users/{uid}/weights/{dayId}` | Criar, Alterar | `isOwner(uid) && isValidWeight(request.resource.data)` | [L810](../firestore.rules#L810) |
| `/users/{uid}/weights/{dayId}` | Excluir | `isOwner(uid)` | [L811](../firestore.rules#L811) |
| `/users/{uid}/nutrition/{docId}` | Ler | `isOwner(uid) \|\| isActiveCoachOf(uid)` | [L840](../firestore.rules#L840) |
| `/users/{uid}/nutrition/{docId}` | Criar, Alterar | `docId == 'profile' && (isOwner(uid) \|\| isActiveCoachOf(uid)) && isValidNutritionProfile(request.resource.data)` | [L841](../firestore.rules#L841) |
| `/users/{uid}/nutrition/{docId}` | Excluir | `false` | [L844](../firestore.rules#L844) |
| `/users/{uid}/intake/{docId}` | Ler | `isOwner(uid) \|\| isActiveCoachOf(uid)` | [L884](../firestore.rules#L884) |
| `/users/{uid}/intake/{docId}` | Criar, Alterar | `docId == 'main' && isOwner(uid) && isValidIntake(request.resource.data)` | [L885](../firestore.rules#L885) |
| `/users/{uid}/intake/{docId}` | Excluir | `false` | [L886](../firestore.rules#L886) |
| `/users/{uid}/supplements/{supplementId}` | Ler | `isOwner(uid) \|\| isActiveCoachOf(uid)` | [L922](../firestore.rules#L922) |
| `/users/{uid}/supplements/{supplementId}` | Criar | `isOwner(uid) && !isMigrationId(supplementId) && isValidSupplement(request.resource.data) && request.resource.data.createdAt == request.time` | [L923](../firestore.rules#L923) |
| `/users/{uid}/supplements/{supplementId}` | Alterar | `isOwner(uid) && isValidSupplement(request.resource.data) && request.resource.data.createdAt == resource.data.createdAt` | [L927](../firestore.rules#L927) |
| `/users/{uid}/supplements/{supplementId}` | Excluir | `isOwner(uid)` | [L930](../firestore.rules#L930) |
| `/users/{uid}/supplementDays/{dayId}` | Ler | `isOwner(uid) \|\| isActiveCoachOf(uid)` | [L949](../firestore.rules#L949) |
| `/users/{uid}/supplementDays/{dayId}` | Criar, Alterar | `isOwner(uid) && isValidSupplementDay(request.resource.data)` | [L950](../firestore.rules#L950) |
| `/users/{uid}/supplementDays/{dayId}` | Excluir | `isOwner(uid)` | [L951](../firestore.rules#L951) |
| `/users/{uid}/skills/{docId}` | Ler | `docId == 'progress' && (isOwner(uid) \|\| isActiveCoachOf(uid))` | [L1114](../firestore.rules#L1114) |
| `/users/{uid}/skills/{docId}` | Criar | `docId == 'progress' && isValidSkillProgress(request.resource.data) && isOwnerSkillWrite()` | [L1115](../firestore.rules#L1115) |
| `/users/{uid}/skills/{docId}` | Alterar | `docId == 'progress' && isValidSkillProgress(request.resource.data) && (isOwnerSkillWrite() \|\| isCoachValidation())` | [L1118](../firestore.rules#L1118) |
| `/users/{uid}/skills/{docId}` | Excluir | `false` | [L1121](../firestore.rules#L1121) |
| `/invites/{token}` | Obter um | `isSignedIn()` | [L1175](../firestore.rules#L1175) |
| `/invites/{token}` | Listar | `isOwnInvite()` | [L1176](../firestore.rules#L1176) |
| `/invites/{token}` | Criar | `isValidNewInvite()` | [L1177](../firestore.rules#L1177) |
| `/invites/{token}` | Alterar | `isRevoke() \|\| isConsume()` | [L1178](../firestore.rules#L1178) |
| `/invites/{token}` | Excluir | `isOwnInvite()` | [L1179](../firestore.rules#L1179) |
| `/coachLinks/{linkId}` | Ler | `resource == null ? isNamedInId() : isParty(resource.data)` | [L1226](../firestore.rules#L1226) |
| `/coachLinks/{linkId}` | Criar | `isValidAccept()` | [L1228](../firestore.rules#L1228) |
| `/coachLinks/{linkId}` | Alterar | `isPersonal() && request.auth.uid == resource.data.personalUid && changedOnly(['status', 'updatedAt']) && request.resource.data.updatedAt == request.time && resource.data.status in ['active', 'paused'] && request.resource.data.status in ['active', 'paused']` | [L1231](../firestore.rules#L1231) |
| `/coachLinks/{linkId}` | Excluir | `(isPersonal() && request.auth.uid == resource.data.personalUid) \|\| isOwner(resource.data.alunoId)` | [L1239](../firestore.rules#L1239) |
| `/{document=**}` | Ler, Gravar | `false` | [L1246](../firestore.rules#L1246) |

<!-- docs-gen:fim regras -->

## Campos dos documentos

Os validadores abaixo declaram uma lista fechada de campos no primeiro nível. A criação ou alteração também precisa atender às condições de identidade, tipo, tamanho e data da regra correspondente. [Regras completas](../firestore.rules)

<!-- docs-gen:inicio campos -->

| Validador | Campos exigidos em `hasAll` | Demais campos aceitos em `hasOnly` |
| --- | --- | --- |
| [isValidNewUser](../firestore.rules#L98) | `name`, `email`, `photoURL`, `role`, `createdAt`, `updatedAt` | Nenhum |
| [isValidProgram](../firestore.rules#L155) | `name`, `active`, `createdBy`, `createdByName`, `days`, `videoUrls`, `createdAt`, `updatedAt` | `goal`, `schemaVersion`, `dayCount` |
| [validDay](../firestore.rules#L241) | `id`, `name`, `focus`, `items`, `schemaVersion` | `split`, `ladderTrack`, `itemCount` |
| [validItem](../firestore.rules#L267) | `id`, `exerciseId`, `ex`, `sets`, `restSec` | `repMin`, `repMax`, `loadKg`, `durationSec`, `distanceM`, `groupId`, `note`, `videoUrl` |
| [isValidExercise](../firestore.rules#L304) | `name`, `aliases`, `group`, `primary`, `secondary`, `view`, `focus`, `equipment`, `place`, `tracking`, `steps`, `custom`, `createdAt`, `updatedAt` | `nameEn` |
| [isValidSession](../firestore.rules#L362) | `programId`, `programName`, `dayId`, `dayName`, `status`, `startedAt`, `date`, `retro`, `exercises`, `totals`, `prs`, `muscles`, `createdAt`, `updatedAt` | `finishedAt`, `durationSec`, `note`, `previous`, `activeLock`, `schemaVersion`, `exerciseCount` |
| [validExercise](../firestore.rules#L458) | `itemId`, `exerciseId`, `ex`, `target`, `sets`, `schemaVersion` | `groupId`, `skipped`, `swappedFrom`, `setCount` |
| [validSet](../firestore.rules#L491) | `type`, `done` | `weightKg`, `reps`, `durationSec`, `distanceM`, `assist`, `height`, `doneAt`, `pr` |
| [isValidExerciseStats](../firestore.rules#L519) | `name`, `last`, `best`, `history`, `count`, `updatedAt` | Nenhum |
| [isValidTrainingStats](../firestore.rules#L539) | `lastSession`, `streakWeeks`, `weekKey`, `weekSessions`, `weekVolumeKg`, `weekSets`, `calendar`, `totalSessions`, `recent`, `lastByDay`, `updatedAt` | `programs` |
| [isValidBodyStats](../firestore.rules#L569) | `last`, `first`, `recent`, `trendKg`, `weeklyRateKg`, `updatedAt` | Nenhum |
| [isValidReportsStats](../firestore.rules#L600) | `weeks`, `months`, `total`, `days`, `records`, `updatedAt` | Nenhum |
| [isValidNutritionStats](../firestore.rules#L614) | `days`, `updatedAt` | Nenhum |
| [isValidSupplementStats](../firestore.rules#L626) | `updatedAt` | `items` |
| [isValidFoodDay](../firestore.rules#L661) | `date`, `items`, `waterMl`, `totals`, `updatedAt` | `goalSnapshot`, `schemaVersion`, `itemCount`, `itemOrder` |
| [validFoodItem](../firestore.rules#L711) | `id`, `slot`, `foodId`, `name`, `brand`, `qty`, `per`, `kcal`, `proteinG`, `carbsG`, `fatG`, `fiberG`, `source`, `createdAt` | Nenhum |
| [isValidFood](../firestore.rules#L739) | `name`, `servingLabel`, `kcal`, `proteinG`, `carbsG`, `fatG`, `fiberG`, `favorite`, `source`, `createdAt`, `updatedAt` | `brand`, `servingGrams`, `barcode` |
| [isValidMeal](../firestore.rules#L774) | `name`, `slot`, `items`, `totals`, `createdAt`, `updatedAt` | Nenhum |
| [isValidWeight](../firestore.rules#L798) | `date`, `weightKg`, `updatedAt` | `note` |
| [isValidNutritionProfile](../firestore.rules#L818) | `sex`, `birthYear`, `heightCm`, `activity`, `goal`, `targetKcal`, `targetProteinG`, `targetCarbsG`, `targetFatG`, `targetFiberG`, `targetWaterMl`, `setBy`, `setByName`, `updatedAt` | `targetWeightKg` |
| [isValidIntake](../firestore.rules#L864) | `goal`, `experience`, `daysPerWeek`, `sessionMin`, `setup`, `limitations`, `limitationsNote`, `sex`, `birthYear`, `heightCm`, `weightKg`, `targetWeightKg`, `food`, `foodNote`, `updatedAt` | Nenhum |
| [isValidSupplement](../firestore.rules#L907) | `kind`, `name`, `dose`, `moment`, `schedule`, `active`, `order`, `createdAt`, `updatedAt` | `note` |
| [isValidSupplementDay](../firestore.rules#L940) | `date`, `updatedAt` | `taken` |
| [isValidSkillProgress](../firestore.rules#L1038) | `skills`, `xp`, `level`, `lastSkill`, `updatedAt` | Nenhum |
| [isValidNewInvite](../firestore.rules#L1130) | `personalUid`, `personalName`, `status`, `createdAt`, `expiresAt`, `usedBy` | `note` |
| [isValidAccept](../firestore.rules#L1197) | `personalUid`, `alunoId`, `status`, `inviteToken`, `personalName`, `alunoName`, `alunoPhotoURL`, `createdAt`, `updatedAt` | Nenhum |

<!-- docs-gen:fim campos -->
