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
| [src/lib/conversas/store.js](../src/lib/conversas/store.js) | `/chatReads/{id}`, `/chatSettings/{id}`, `/clubs/{id}`, `/clubs/{id}/messages/{id}`, `/coachChats/{id}`, `/coachChats/{id}/messages/{id}`, `/coachLinks/{id}`, `/memberships/{id}` |
| [src/lib/exercises.js](../src/lib/exercises.js) | `/users/{uid}/exercises/{id}` |
| [src/lib/explorer/panelStore.js](../src/lib/explorer/panelStore.js) | `/explorerStats/{id}` |
| [src/lib/explorer/store.js](../src/lib/explorer/store.js) | `/explorerStats/{id}`, `/users/{uid}/explorer/entrada` |
| [src/lib/exportacao/leitura.js](../src/lib/exportacao/leitura.js) | `/coachLinks/{id}`, `/invites/{id}`, `/users/{uid}` |
| [src/lib/food/store.js](../src/lib/food/store.js) | `/users/{uid}/foodDays/{id}`, `/users/{uid}/foods/{id}`, `/users/{uid}/meals/{id}`, `/users/{uid}/nutrition/profile`, `/users/{uid}/stats/body`, `/users/{uid}/stats/nutrition`, `/users/{uid}/weights/{id}` |
| [src/lib/foto/store.js](../src/lib/foto/store.js) | `/aiConsent/{id}`, `/aiUsage/{id}` |
| [src/lib/intake/store.js](../src/lib/intake/store.js) | `/users/{uid}/intake/main` |
| [src/lib/jf07-firestore.js](../src/lib/jf07-firestore.js) | `/users/{uid}` |
| [src/lib/plano/store.js](../src/lib/plano/store.js) | `/entitlements/{id}` |
| [src/lib/profile.js](../src/lib/profile.js) | `/users/{uid}` |
| [src/lib/program/programs.js](../src/lib/program/programs.js) | `/users/{uid}`, `/users/{uid}/programs/{id}` |
| [src/lib/skills/store.js](../src/lib/skills/store.js) | `/users/{uid}/skills/progress` |
| [src/lib/social/moderation.js](../src/lib/social/moderation.js) | `/profiles/{id}`, `/reports/{id}`, `/social/{id}/posts/{id}` |
| [src/lib/social/profileSummary.js](../src/lib/social/profileSummary.js) | `/follows/{id}`, `/profiles/{id}` |
| [src/lib/social/service.js](../src/lib/social/service.js) | `/blocks/{id}`, `/clubs/{id}/members/{id}`, `/follows/{id}`, `/memberships/{id}`, `/profiles/{id}`, `/social/{id}/posts/{id}` |
| [src/lib/social/shared.js](../src/lib/social/shared.js) | `/blocks/{id}`, `/reports/{id}` |
| [src/lib/supplements/store.js](../src/lib/supplements/store.js) | `/users/{uid}/stats/supplements`, `/users/{uid}/supplementDays/{id}`, `/users/{uid}/supplements/{id}` |
| [src/lib/training/store.js](../src/lib/training/store.js) | `/users/{uid}/exerciseStats/{id}`, `/users/{uid}/sessionLocks/active`, `/users/{uid}/sessions/{id}`, `/users/{uid}/stats/reports`, `/users/{uid}/stats/training` |
| [src/lib/turma/presence.js](../src/lib/turma/presence.js) | `/clubs/{id}/challenges/{id}`, `/clubs/{id}/challenges/{id}/entries/{id}`, `/clubs/{id}/members/{id}`, `/clubs/{id}/presence/{id}`, `/memberships/{id}`, `/users/{uid}/sessions/{id}` |
| [src/lib/turma/service.js](../src/lib/turma/service.js) | `/clubInvites/{id}`, `/clubs/{id}`, `/clubs/{id}/challenges/{id}`, `/clubs/{id}/challenges/{id}/entries/{id}`, `/clubs/{id}/members/{id}`, `/clubs/{id}/presence/{id}`, `/memberships/{id}` |

O exportador pagina as subcoleções `programs`, `exercises`, `sessions`, `exerciseStats`, `foodDays`, `foods`, `meals`, `weights`, `stats`, `intake`, `nutrition`, `supplements`, `supplementDays`, `goals`, `foodLogs` sob o perfil (15 no total). [Leitor da exportação](../src/lib/exportacao/leitura.js)

<!-- docs-gen:fim stores -->

## Permissões por documento

Cada linha reproduz uma cláusula `allow` com o caminho completo e o ponto exato em `firestore.rules`. `Obter um` autoriza a leitura por identificador. `Listar` cobre consultas. Uma condição `false` não concede a operação. [Testes das regras](../tests/rules/)

<!-- docs-gen:inicio regras -->

| Documento | Operação | Condição que libera o acesso | Regra |
| --- | --- | --- | --- |
| `/users/{uid}` | Ler | `isOwner(uid) \|\| isActiveCoachOf(uid)` | [L136](../firestore.rules#L136) |
| `/users/{uid}` | Criar | `isOwner(uid) && isValidNewUser()` | [L137](../firestore.rules#L137) |
| `/users/{uid}` | Alterar | `(isOwner(uid) && isValidUserUpdate()) \|\| ((isOwner(uid) \|\| isActiveCoachOf(uid)) && isValidActiveProgramUpdate())` | [L138](../firestore.rules#L138) |
| `/users/{uid}` | Excluir | `false` | [L140](../firestore.rules#L140) |
| `/users/{uid}/foodLogs/{rest=**}` | Ler | `isOwner(uid) \|\| isActiveCoachOf(uid)` | [L144](../firestore.rules#L144) |
| `/users/{uid}/foodLogs/{rest=**}` | Gravar | `isOwner(uid)` | [L145](../firestore.rules#L145) |
| `/users/{uid}/goals/{rest=**}` | Ler, Gravar | `isOwner(uid) \|\| isActiveCoachOf(uid)` | [L149](../firestore.rules#L149) |
| `/users/{uid}/programs/{programId}` | Ler | `isOwner(uid) \|\| isActiveCoachOf(uid)` | [L206](../firestore.rules#L206) |
| `/users/{uid}/programs/{programId}` | Criar | `(isOwner(uid) \|\| isActiveCoachOf(uid)) && !isMigrationId(programId) && validProgramWrite(request.resource.data) && request.resource.data.createdBy == request.auth.uid && request.resource.data.createdAt == request.time` | [L208](../firestore.rules#L208) |
| `/users/{uid}/programs/{programId}` | Alterar | `(isArchivingOrphan() \|\| ((isActiveCoachOf(uid) \|\| (isOwner(uid) && isCreator())) && validProgramWrite(request.resource.data) && request.resource.data.createdBy == resource.data.createdBy && request.resource.data.createdByName == resource.data.createdByName && request.resource.data.createdAt == resource.data.createdAt)) && (resource.data.get('schemaVersion', null) != 2 \|\| request.resource.data.get('schemaVersion', null) == 2)` | [L215](../firestore.rules#L215) |
| `/users/{uid}/programs/{programId}` | Excluir | `(isActiveCoachOf(uid) \|\| (isOwner(uid) && isCreator())) && getAfter(/databases/$(database)/documents/users/$(uid)).data.get('activeProgramId', null) != programId` | [L223](../firestore.rules#L223) |
| `/users/{uid}/programs/{programId}/days/{dayId}` | Ler | `isOwner(uid) \|\| isActiveCoachOf(uid)` | [L269](../firestore.rules#L269) |
| `/users/{uid}/programs/{programId}/days/{dayId}` | Criar, Alterar | `(isActiveCoachOf(uid) \|\| (isOwner(uid) && getAfter(/databases/$(database)/documents/users/$(uid)/programs/$(programId)).data.createdBy == uid)) && programIsV2() && validDay(request.resource.data)` | [L270](../firestore.rules#L270) |
| `/users/{uid}/programs/{programId}/days/{dayId}` | Excluir | `isActiveCoachOf(uid) \|\| (isOwner(uid) && getAfter(/databases/$(database)/documents/users/$(uid)/programs/$(programId)).data.createdBy == uid)` | [L273](../firestore.rules#L273) |
| `/users/{uid}/programs/{programId}/days/{dayId}/items/{itemId}` | Ler | `isOwner(uid) \|\| isActiveCoachOf(uid)` | [L302](../firestore.rules#L302) |
| `/users/{uid}/programs/{programId}/days/{dayId}/items/{itemId}` | Criar, Alterar | `(isActiveCoachOf(uid) \|\| (isOwner(uid) && getAfter(/databases/$(database)/documents/users/$(uid)/programs/$(programId)).data.createdBy == uid)) && dayIsV2() && validItem(request.resource.data)` | [L303](../firestore.rules#L303) |
| `/users/{uid}/programs/{programId}/days/{dayId}/items/{itemId}` | Excluir | `isActiveCoachOf(uid) \|\| (isOwner(uid) && getAfter(/databases/$(database)/documents/users/$(uid)/programs/$(programId)).data.createdBy == uid)` | [L306](../firestore.rules#L306) |
| `/users/{uid}/exercises/{exerciseId}` | Ler | `isOwner(uid)` | [L335](../firestore.rules#L335) |
| `/users/{uid}/exercises/{exerciseId}` | Criar | `isOwner(uid) && !isMigrationId(exerciseId) && isValidExercise(request.resource.data) && request.resource.data.createdAt == request.time` | [L336](../firestore.rules#L336) |
| `/users/{uid}/exercises/{exerciseId}` | Alterar | `isOwner(uid) && isValidExercise(request.resource.data) && request.resource.data.createdAt == resource.data.createdAt` | [L340](../firestore.rules#L340) |
| `/users/{uid}/exercises/{exerciseId}` | Excluir | `isOwner(uid)` | [L343](../firestore.rules#L343) |
| `/users/{uid}/sessionLocks/{lockId}` | Ler | `isOwner(uid)` | [L359](../firestore.rules#L359) |
| `/users/{uid}/sessionLocks/{lockId}` | Criar | `isOwner(uid) && lockId == 'active' && request.resource.data.keys().hasOnly(['sessionId']) && request.resource.data.sessionId is string && existsAfter(sessionPath(request.resource.data.sessionId)) && getAfter(sessionPath(request.resource.data.sessionId)).data.status == 'active' && getAfter(sessionPath(request.resource.data.sessionId)).data.activeLock == true` | [L360](../firestore.rules#L360) |
| `/users/{uid}/sessionLocks/{lockId}` | Alterar | `false` | [L366](../firestore.rules#L366) |
| `/users/{uid}/sessionLocks/{lockId}` | Excluir | `isOwner(uid) && lockId == 'active' && (!existsAfter(sessionPath(resource.data.sessionId)) \|\| getAfter(sessionPath(resource.data.sessionId)).data.status != 'active')` | [L367](../firestore.rules#L367) |
| `/users/{uid}/sessions/{sessionId}` | Ler | `isOwner(uid) \|\| isActiveCoachOf(uid)` | [L430](../firestore.rules#L430) |
| `/users/{uid}/sessions/{sessionId}` | Criar | `isOwner(uid) && !isMigrationId(sessionId) && validSessionWrite(request.resource.data) && request.resource.data.status == 'active' && request.resource.data.get('activeLock', false) == true && !exists(activeLockPath()) && getAfter(activeLockPath()).data.sessionId == sessionId && request.resource.data.createdAt == request.time` | [L431](../firestore.rules#L431) |
| `/users/{uid}/sessions/{sessionId}` | Alterar | `isOwner(uid) && validSessionWrite(request.resource.data) && (resource.data.get('schemaVersion', null) != 2 \|\| request.resource.data.get('schemaVersion', null) == 2) && keepsOrigin() && isValidTransition() && (!resource.data.get('activeLock', false) \|\| resource.data.status != 'active' \|\| (request.resource.data.status == 'active' ? getAfter(activeLockPath()).data.sessionId == sessionId : !existsAfter(activeLockPath())))` | [L439](../firestore.rules#L439) |
| `/users/{uid}/sessions/{sessionId}` | Excluir | `isOwner(uid) && (resource.data.status != 'active' \|\| !resource.data.get('activeLock', false) \|\| !existsAfter(activeLockPath()))` | [L448](../firestore.rules#L448) |
| `/users/{uid}/sessions/{sessionId}/exercises/{itemId}` | Ler | `isOwner(uid) \|\| isActiveCoachOf(uid)` | [L498](../firestore.rules#L498) |
| `/users/{uid}/sessions/{sessionId}/exercises/{itemId}` | Criar, Alterar | `isOwner(uid) && validExercise(request.resource.data)` | [L499](../firestore.rules#L499) |
| `/users/{uid}/sessions/{sessionId}/exercises/{itemId}` | Excluir | `isOwner(uid)` | [L500](../firestore.rules#L500) |
| `/users/{uid}/sessions/{sessionId}/exercises/{itemId}/sets/{setId}` | Ler | `isOwner(uid) \|\| isActiveCoachOf(uid)` | [L520](../firestore.rules#L520) |
| `/users/{uid}/sessions/{sessionId}/exercises/{itemId}/sets/{setId}` | Criar, Alterar | `isOwner(uid) && validSet(request.resource.data)` | [L521](../firestore.rules#L521) |
| `/users/{uid}/sessions/{sessionId}/exercises/{itemId}/sets/{setId}` | Excluir | `isOwner(uid)` | [L522](../firestore.rules#L522) |
| `/users/{uid}/exerciseStats/{exerciseId}` | Ler | `isOwner(uid) \|\| isActiveCoachOf(uid)` | [L542](../firestore.rules#L542) |
| `/users/{uid}/exerciseStats/{exerciseId}` | Criar, Alterar | `isOwner(uid) && isValidExerciseStats(request.resource.data)` | [L543](../firestore.rules#L543) |
| `/users/{uid}/exerciseStats/{exerciseId}` | Excluir | `isOwner(uid)` | [L544](../firestore.rules#L544) |
| `/users/{uid}/stats/{statsId}` | Ler | `isOwner(uid) \|\| isActiveCoachOf(uid)` | [L645](../firestore.rules#L645) |
| `/users/{uid}/stats/{statsId}` | Criar, Alterar | `isOwner(uid) && ((statsId == 'training' && isValidTrainingStats(request.resource.data)) \|\| (statsId == 'body' && isValidBodyStats(request.resource.data)) \|\| (statsId == 'reports' && isValidReportsStats(request.resource.data)) \|\| (statsId == 'nutrition' && isValidNutritionStats(request.resource.data)) \|\| (statsId == 'supplements' && isValidSupplementStats(request.resource.data)))` | [L646](../firestore.rules#L646) |
| `/users/{uid}/stats/{statsId}` | Excluir | `false` | [L652](../firestore.rules#L652) |
| `/users/{uid}/foodDays/{dayId}` | Ler | `isOwner(uid) \|\| isActiveCoachOf(uid)` | [L696](../firestore.rules#L696) |
| `/users/{uid}/foodDays/{dayId}` | Criar | `isOwner(uid) && validFoodDayWrite(request.resource.data) && request.resource.data.get('schemaVersion', null) == 2` | [L699](../firestore.rules#L699) |
| `/users/{uid}/foodDays/{dayId}` | Alterar | `isOwner(uid) && validFoodDayWrite(request.resource.data) && resource.data.get('schemaVersion', null) == request.resource.data.get('schemaVersion', null)` | [L702](../firestore.rules#L702) |
| `/users/{uid}/foodDays/{dayId}` | Excluir | `isOwner(uid)` | [L704](../firestore.rules#L704) |
| `/users/{uid}/foodDays/{dayId}/items/{itemId}` | Ler | `isOwner(uid) \|\| isActiveCoachOf(uid)` | [L739](../firestore.rules#L739) |
| `/users/{uid}/foodDays/{dayId}/items/{itemId}` | Criar, Alterar | `isOwner(uid) && getAfter(/databases/$(database)/documents/users/$(uid)/foodDays/$(dayId)).data.schemaVersion == 2 && validFoodItem(request.resource.data)` | [L740](../firestore.rules#L740) |
| `/users/{uid}/foodDays/{dayId}/items/{itemId}` | Excluir | `isOwner(uid)` | [L743](../firestore.rules#L743) |
| `/users/{uid}/foods/{foodId}` | Ler | `isOwner(uid) \|\| isActiveCoachOf(uid)` | [L772](../firestore.rules#L772) |
| `/users/{uid}/foods/{foodId}` | Criar | `isOwner(uid) && !isMigrationId(foodId) && isValidFood(request.resource.data) && request.resource.data.createdAt == request.time` | [L773](../firestore.rules#L773) |
| `/users/{uid}/foods/{foodId}` | Alterar | `isOwner(uid) && isValidFood(request.resource.data) && request.resource.data.createdAt == resource.data.createdAt` | [L777](../firestore.rules#L777) |
| `/users/{uid}/foods/{foodId}` | Excluir | `isOwner(uid)` | [L780](../firestore.rules#L780) |
| `/users/{uid}/meals/{mealId}` | Ler | `isOwner(uid) \|\| isActiveCoachOf(uid)` | [L796](../firestore.rules#L796) |
| `/users/{uid}/meals/{mealId}` | Criar | `isOwner(uid) && !isMigrationId(mealId) && isValidMeal(request.resource.data) && request.resource.data.createdAt == request.time` | [L797](../firestore.rules#L797) |
| `/users/{uid}/meals/{mealId}` | Alterar | `isOwner(uid) && isValidMeal(request.resource.data) && request.resource.data.createdAt == resource.data.createdAt` | [L801](../firestore.rules#L801) |
| `/users/{uid}/meals/{mealId}` | Excluir | `isOwner(uid)` | [L804](../firestore.rules#L804) |
| `/users/{uid}/weights/{dayId}` | Ler | `isOwner(uid) \|\| isActiveCoachOf(uid)` | [L821](../firestore.rules#L821) |
| `/users/{uid}/weights/{dayId}` | Criar, Alterar | `isOwner(uid) && isValidWeight(request.resource.data)` | [L822](../firestore.rules#L822) |
| `/users/{uid}/weights/{dayId}` | Excluir | `isOwner(uid)` | [L823](../firestore.rules#L823) |
| `/users/{uid}/nutrition/{docId}` | Ler | `isOwner(uid) \|\| isActiveCoachOf(uid)` | [L852](../firestore.rules#L852) |
| `/users/{uid}/nutrition/{docId}` | Criar, Alterar | `docId == 'profile' && (isOwner(uid) \|\| isActiveCoachOf(uid)) && isValidNutritionProfile(request.resource.data)` | [L853](../firestore.rules#L853) |
| `/users/{uid}/nutrition/{docId}` | Excluir | `false` | [L856](../firestore.rules#L856) |
| `/users/{uid}/intake/{docId}` | Ler | `isOwner(uid) \|\| isActiveCoachOf(uid)` | [L896](../firestore.rules#L896) |
| `/users/{uid}/intake/{docId}` | Criar, Alterar | `docId == 'main' && isOwner(uid) && isValidIntake(request.resource.data)` | [L897](../firestore.rules#L897) |
| `/users/{uid}/intake/{docId}` | Excluir | `false` | [L898](../firestore.rules#L898) |
| `/users/{uid}/supplements/{supplementId}` | Ler | `isOwner(uid) \|\| isActiveCoachOf(uid)` | [L934](../firestore.rules#L934) |
| `/users/{uid}/supplements/{supplementId}` | Criar | `isOwner(uid) && !isMigrationId(supplementId) && isValidSupplement(request.resource.data) && request.resource.data.createdAt == request.time` | [L935](../firestore.rules#L935) |
| `/users/{uid}/supplements/{supplementId}` | Alterar | `isOwner(uid) && isValidSupplement(request.resource.data) && request.resource.data.createdAt == resource.data.createdAt` | [L939](../firestore.rules#L939) |
| `/users/{uid}/supplements/{supplementId}` | Excluir | `isOwner(uid)` | [L942](../firestore.rules#L942) |
| `/users/{uid}/supplementDays/{dayId}` | Ler | `isOwner(uid) \|\| isActiveCoachOf(uid)` | [L961](../firestore.rules#L961) |
| `/users/{uid}/supplementDays/{dayId}` | Criar, Alterar | `isOwner(uid) && isValidSupplementDay(request.resource.data)` | [L962](../firestore.rules#L962) |
| `/users/{uid}/supplementDays/{dayId}` | Excluir | `isOwner(uid)` | [L963](../firestore.rules#L963) |
| `/users/{uid}/skills/{docId}` | Ler | `docId == 'progress' && (isOwner(uid) \|\| isActiveCoachOf(uid))` | [L1126](../firestore.rules#L1126) |
| `/users/{uid}/skills/{docId}` | Criar | `docId == 'progress' && isValidSkillProgress(request.resource.data) && isOwnerSkillWrite()` | [L1127](../firestore.rules#L1127) |
| `/users/{uid}/skills/{docId}` | Alterar | `docId == 'progress' && isValidSkillProgress(request.resource.data) && (isOwnerSkillWrite() \|\| isCoachValidation())` | [L1130](../firestore.rules#L1130) |
| `/users/{uid}/skills/{docId}` | Excluir | `false` | [L1133](../firestore.rules#L1133) |
| `/users/{uid}/explorer/{docId}` | Ler | `docId == 'entrada' && isOwner(uid)` | [L1206](../firestore.rules#L1206) |
| `/users/{uid}/explorer/{docId}` | Criar | `docId == 'entrada' && isOwner(uid) && isValidExplorerEntry(request.resource.data)` | [L1207](../firestore.rules#L1207) |
| `/users/{uid}/explorer/{docId}` | Alterar | `docId == 'entrada' && isOwner(uid) && isAddingQuizOnce()` | [L1210](../firestore.rules#L1210) |
| `/users/{uid}/explorer/{docId}` | Excluir | `false` | [L1213](../firestore.rules#L1213) |
| `/invites/{token}` | Obter um | `isSignedIn()` | [L1267](../firestore.rules#L1267) |
| `/invites/{token}` | Listar | `isOwnInvite()` | [L1268](../firestore.rules#L1268) |
| `/invites/{token}` | Criar | `isValidNewInvite()` | [L1269](../firestore.rules#L1269) |
| `/invites/{token}` | Alterar | `isRevoke() \|\| isConsume()` | [L1270](../firestore.rules#L1270) |
| `/invites/{token}` | Excluir | `isOwnInvite()` | [L1271](../firestore.rules#L1271) |
| `/coachLinks/{linkId}` | Ler | `resource == null ? isNamedInId() : isParty(resource.data)` | [L1318](../firestore.rules#L1318) |
| `/coachLinks/{linkId}` | Criar | `isValidAccept()` | [L1320](../firestore.rules#L1320) |
| `/coachLinks/{linkId}` | Alterar | `isPersonal() && request.auth.uid == resource.data.personalUid && changedOnly(['status', 'updatedAt']) && request.resource.data.updatedAt == request.time && resource.data.status in ['active', 'paused'] && request.resource.data.status in ['active', 'paused']` | [L1323](../firestore.rules#L1323) |
| `/coachLinks/{linkId}` | Excluir | `(isPersonal() && request.auth.uid == resource.data.personalUid) \|\| isOwner(resource.data.alunoId)` | [L1331](../firestore.rules#L1331) |
| `/explorerStats/{docId}` | Ler | `isSignedIn() && request.auth.token.get('email', '') == 'joaovs.goncalves1@gmail.com' && request.auth.token.get('email_verified', false) == true` | [L1371](../firestore.rules#L1371) |
| `/explorerStats/{docId}` | Criar | `isValidExplorerStat(request.resource.data) && request.resource.data.count == 1` | [L1374](../firestore.rules#L1374) |
| `/explorerStats/{docId}` | Alterar | `isValidExplorerStat(request.resource.data) && request.resource.data.diff(resource.data).affectedKeys().hasOnly(['count']) && resource.data.count is int && request.resource.data.count == resource.data.count + 1` | [L1376](../firestore.rules#L1376) |
| `/explorerStats/{docId}` | Excluir | `false` | [L1380](../firestore.rules#L1380) |
| `/clubs/{clubId}` | Ler | `isClubMember(clubId)` | [L1407](../firestore.rules#L1407) |
| `/clubs/{clubId}/members/{memberUid}` | Ler | `isClubMember(clubId)` | [L1410](../firestore.rules#L1410) |
| `/memberships/{membershipId}` | Ler | `isSignedIn() && resource.data.uid == request.auth.uid` | [L1416](../firestore.rules#L1416) |
| `/blocks/{blockId}` | Ler | `isSignedIn() && resource.data.blocker == request.auth.uid` | [L1429](../firestore.rules#L1429) |
| `/blocks/{blockId}` | Criar | `isSignedIn() && isValidBlock(request.resource.data)` | [L1430](../firestore.rules#L1430) |
| `/blocks/{blockId}` | Alterar | `false` | [L1431](../firestore.rules#L1431) |
| `/blocks/{blockId}` | Excluir | `isSignedIn() && resource.data.blocker == request.auth.uid` | [L1432](../firestore.rules#L1432) |
| `/reports/{reportId}` | Ler | `isAppOwner()` | [L1449](../firestore.rules#L1449) |
| `/reports/{reportId}` | Criar | `isSignedIn() && isValidReport(request.resource.data)` | [L1450](../firestore.rules#L1450) |
| `/reports/{reportId}` | Alterar | `isAppOwner() && request.resource.data.diff(resource.data).affectedKeys().hasOnly(['status']) && request.resource.data.status in ['aberta', 'resolvida', 'descartada']` | [L1451](../firestore.rules#L1451) |
| `/reports/{reportId}` | Excluir | `false` | [L1454](../firestore.rules#L1454) |
| `/clubs/{clubId}` | Criar | `isValidNewClub(request.resource.data)` | [L1528](../firestore.rules#L1528) |
| `/clubs/{clubId}` | Alterar | `isClubOwner(clubId) && changedOnly(['name', 'updatedAt']) && isValidClubName(request.resource.data.name) && request.resource.data.updatedAt == request.time` | [L1529](../firestore.rules#L1529) |
| `/clubs/{clubId}` | Excluir | `false` | [L1533](../firestore.rules#L1533) |
| `/clubs/{clubId}/members/{memberUid}` | Criar | `isValidMemberBase(request.resource.data) && (isOwnerBootstrap(request.resource.data) \|\| isInviteJoin(request.resource.data))` | [L1578](../firestore.rules#L1578) |
| `/clubs/{clubId}/members/{memberUid}` | Alterar | `isOwner(memberUid) && ((changedOnly(['showInRanking', 'updatedAt']) && request.resource.data.showInRanking is bool && request.resource.data.updatedAt == request.time) \|\| (changedOnly(['name', 'photoURL', 'updatedAt']) && request.resource.data.name == get(/databases/$(database)/documents/users/$(request.auth.uid)).data.name && isValidName(request.resource.data.name, 1) && request.resource.data.photoURL == get(/databases/$(database)/documents/users/$(request.auth.uid)).data.get('photoURL', null) && isValidPhoto(request.resource.data.photoURL) && request.resource.data.updatedAt == request.time))` | [L1581](../firestore.rules#L1581) |
| `/clubs/{clubId}/members/{memberUid}` | Excluir | `resource.data.role == 'membro' && (isOwner(memberUid) \|\| isClubOwner(clubId)) && !existsAfter(membershipPath(memberUid, clubId))` | [L1592](../firestore.rules#L1592) |
| `/clubs/{clubId}/presence/{presenceId}` | Obter um | `isClubMember(clubId) && (resource == null ? isOwnPresenceId() : (resource.data.uid == request.auth.uid \|\| resource.data.visible == true))` | [L1635](../firestore.rules#L1635) |
| `/clubs/{clubId}/presence/{presenceId}` | Listar | `isClubMember(clubId) && (resource.data.uid == request.auth.uid \|\| resource.data.visible == true)` | [L1640](../firestore.rules#L1640) |
| `/clubs/{clubId}/presence/{presenceId}` | Criar | `isValidNewPresence(request.resource.data)` | [L1643](../firestore.rules#L1643) |
| `/clubs/{clubId}/presence/{presenceId}` | Alterar | `isClubMember(clubId) && isOwner(resource.data.uid) && changedOnly(['visible', 'visibleChallengeId', 'updatedAt']) && isValidVisibility(request.resource.data) && request.resource.data.updatedAt == request.time` | [L1645](../firestore.rules#L1645) |
| `/clubs/{clubId}/presence/{presenceId}` | Excluir | `false` | [L1651](../firestore.rules#L1651) |
| `/clubs/{clubId}/challenges/{challengeId}` | Ler | `isClubMember(clubId)` | [L1681](../firestore.rules#L1681) |
| `/clubs/{clubId}/challenges/{challengeId}` | Criar | `isValidNewChallenge(request.resource.data)` | [L1682](../firestore.rules#L1682) |
| `/clubs/{clubId}/challenges/{challengeId}` | Alterar | `isClubOwner(clubId) && changedOnly(['status', 'closedAt', 'updatedAt']) && resource.data.status == 'ativo' && request.resource.data.status == 'encerrado' && request.resource.data.closedAt == request.time && request.resource.data.updatedAt == request.time` | [L1683](../firestore.rules#L1683) |
| `/clubs/{clubId}/challenges/{challengeId}` | Excluir | `false` | [L1689](../firestore.rules#L1689) |
| `/clubs/{clubId}/challenges/{challengeId}/entries/{entryUid}` | Ler | `isClubMember(clubId)` | [L1721](../firestore.rules#L1721) |
| `/clubs/{clubId}/challenges/{challengeId}/entries/{entryUid}` | Criar | `isValidNewEntry(request.resource.data)` | [L1722](../firestore.rules#L1722) |
| `/clubs/{clubId}/challenges/{challengeId}/entries/{entryUid}` | Alterar | `false` | [L1723](../firestore.rules#L1723) |
| `/clubs/{clubId}/challenges/{challengeId}/entries/{entryUid}` | Excluir | `isClubMember(clubId) && isOwner(entryUid) && exists(challengePath(clubId, challengeId)) && isBeforeChallengeEnd()` | [L1724](../firestore.rules#L1724) |
| `/memberships/{membershipId}` | Criar | `isValidNewMembership(request.resource.data)` | [L1759](../firestore.rules#L1759) |
| `/memberships/{membershipId}` | Alterar | `isOwner(resource.data.uid) && isClubMember(resource.data.clubId) && changedOnly(['clubName']) && request.resource.data.clubName == getAfter(clubPath(resource.data.clubId)).data.name` | [L1760](../firestore.rules#L1760) |
| `/memberships/{membershipId}` | Excluir | `resource.data.role == 'membro' && (isOwner(resource.data.uid) \|\| isClubOwner(resource.data.clubId)) && !existsAfter(clubMemberPath(resource.data.clubId, resource.data.uid))` | [L1764](../firestore.rules#L1764) |
| `/clubInvites/{token}` | Obter um | `isSignedIn()` | [L1788](../firestore.rules#L1788) |
| `/clubInvites/{token}` | Listar | `isSignedIn() && resource.data.ownerUid == request.auth.uid` | [L1789](../firestore.rules#L1789) |
| `/clubInvites/{token}` | Criar | `isValidNewClubInvite(request.resource.data)` | [L1790](../firestore.rules#L1790) |
| `/clubInvites/{token}` | Alterar | `isSignedIn() && resource.data.ownerUid == request.auth.uid && isClubOwner(resource.data.clubId) && ((changedOnly(['status']) && resource.data.status == 'open' && request.resource.data.status == 'revoked') \|\| (changedOnly(['clubName']) && resource.data.status == 'open' && request.resource.data.clubName == getAfter(clubPath(resource.data.clubId)).data.name))` | [L1791](../firestore.rules#L1791) |
| `/clubInvites/{token}` | Excluir | `isSignedIn() && resource.data.ownerUid == request.auth.uid && isClubOwner(resource.data.clubId)` | [L1800](../firestore.rules#L1800) |
| `/profiles/{uid}` | Obter um | `isSignedIn() && (isOwner(uid) \|\| isAppOwner() \|\| !socialBlockedBy(uid, request.auth.uid))` | [L1860](../firestore.rules#L1860) |
| `/profiles/{uid}` | Listar | `isSignedIn() && (isAppOwner() \|\| resource.data.private == false)` | [L1862](../firestore.rules#L1862) |
| `/profiles/{uid}` | Criar | `isOwner(uid) && isValidSocialProfile(request.resource.data) && request.resource.data.createdAt == request.time` | [L1864](../firestore.rules#L1864) |
| `/profiles/{uid}` | Alterar | `isOwner(uid) && isValidSocialProfile(request.resource.data) && request.resource.data.createdAt == resource.data.createdAt` | [L1867](../firestore.rules#L1867) |
| `/profiles/{uid}` | Excluir | `isOwner(uid)` | [L1870](../firestore.rules#L1870) |
| `/follows/{followId}` | Ler | `resource == null ? isNamedInFollowId() : isFollowParty(resource.data)` | [L1913](../firestore.rules#L1913) |
| `/follows/{followId}` | Criar | `isValidNewFollow(request.resource.data)` | [L1914](../firestore.rules#L1914) |
| `/follows/{followId}` | Alterar | `isSignedIn() && resource.data.target == request.auth.uid && resource.data.status == 'pending' && changedOnly(['status', 'updatedAt']) && request.resource.data.status == 'accepted' && request.resource.data.updatedAt == request.time && !socialBlockedBy(resource.data.target, resource.data.follower) && !socialBlockedBy(resource.data.follower, resource.data.target)` | [L1915](../firestore.rules#L1915) |
| `/follows/{followId}` | Excluir | `resource != null && isFollowParty(resource.data)` | [L1923](../firestore.rules#L1923) |
| `/social/{authorUid}/posts/{postId}` | Obter um | `isAppOwner() \|\| (isSignedIn() && (resource == null ? isOwner(authorUid) : (resource.data.hidden == false && canReadVisiblePost())))` | [L1967](../firestore.rules#L1967) |
| `/social/{authorUid}/posts/{postId}` | Listar | `isAppOwner() \|\| (isSignedIn() && resource.data.hidden == false && canReadVisiblePost())` | [L1972](../firestore.rules#L1972) |
| `/social/{authorUid}/posts/{postId}` | Criar | `isOwner(authorUid) && isValidNewSocialPost(request.resource.data)` | [L1976](../firestore.rules#L1976) |
| `/social/{authorUid}/posts/{postId}` | Alterar | `isAppOwner() && changedOnly(['hidden', 'hiddenAt']) && request.resource.data.hidden is bool && (!('hiddenAt' in request.resource.data) \|\| request.resource.data.hiddenAt == null \|\| request.resource.data.hiddenAt == request.time)` | [L1978](../firestore.rules#L1978) |
| `/social/{authorUid}/posts/{postId}` | Excluir | `isOwner(authorUid)` | [L1984](../firestore.rules#L1984) |
| `/clubs/{clubId}/messages/{messageId}` | Ler | `isClubMember(clubId)` | [L2040](../firestore.rules#L2040) |
| `/clubs/{clubId}/messages/{messageId}` | Criar | `isClubMember(clubId) && isValidChatMessage(request.resource.data)` | [L2041](../firestore.rules#L2041) |
| `/clubs/{clubId}/messages/{messageId}` | Alterar | `false` | [L2043](../firestore.rules#L2043) |
| `/clubs/{clubId}/messages/{messageId}` | Excluir | `isClubOwner(clubId) \|\| (isClubMember(clubId) && resource.data.authorUid == request.auth.uid)` | [L2044](../firestore.rules#L2044) |
| `/coachChats/{pairId}` | Obter um | `resource == null ? canReadCoachChatPair(pairId) : (isSignedIn() && (resource.data.personalUid == request.auth.uid \|\| resource.data.alunoUid == request.auth.uid))` | [L2069](../firestore.rules#L2069) |
| `/coachChats/{pairId}` | Listar | `isSignedIn() && (resource.data.personalUid == request.auth.uid \|\| resource.data.alunoUid == request.auth.uid)` | [L2072](../firestore.rules#L2072) |
| `/coachChats/{pairId}` | Criar | `canWriteCoachChatPair(pairId) && isValidCoachChatMeta(request.resource.data)` | [L2074](../firestore.rules#L2074) |
| `/coachChats/{pairId}` | Alterar | `canWriteCoachChatPair(pairId) && isValidCoachChatMeta(request.resource.data) && request.resource.data.personalUid == resource.data.personalUid && request.resource.data.alunoUid == resource.data.alunoUid` | [L2076](../firestore.rules#L2076) |
| `/coachChats/{pairId}` | Excluir | `false` | [L2080](../firestore.rules#L2080) |
| `/coachChats/{pairId}/messages/{messageId}` | Ler | `canReadCoachChatPair(pairId)` | [L2083](../firestore.rules#L2083) |
| `/coachChats/{pairId}/messages/{messageId}` | Criar | `canWriteCoachChatPair(pairId) && isValidChatMessage(request.resource.data)` | [L2084](../firestore.rules#L2084) |
| `/coachChats/{pairId}/messages/{messageId}` | Alterar | `false` | [L2086](../firestore.rules#L2086) |
| `/coachChats/{pairId}/messages/{messageId}` | Excluir | `canWriteCoachChatPair(pairId) && resource.data.authorUid == request.auth.uid` | [L2087](../firestore.rules#L2087) |
| `/chatSettings/{personalUid}` | Obter um | `isSignedIn()` | [L2101](../firestore.rules#L2101) |
| `/chatSettings/{personalUid}` | Listar | `false` | [L2102](../firestore.rules#L2102) |
| `/chatSettings/{personalUid}` | Criar, Alterar | `isPersonal() && isOwner(personalUid) && isValidChatSettings(request.resource.data)` | [L2103](../firestore.rules#L2103) |
| `/chatSettings/{personalUid}` | Excluir | `isPersonal() && isOwner(personalUid)` | [L2106](../firestore.rules#L2106) |
| `/chatReads/{uid}` | Obter um | `isOwner(uid)` | [L2118](../firestore.rules#L2118) |
| `/chatReads/{uid}` | Listar | `false` | [L2119](../firestore.rules#L2119) |
| `/chatReads/{uid}` | Criar, Alterar | `isOwner(uid) && isValidChatReads(request.resource.data)` | [L2120](../firestore.rules#L2120) |
| `/chatReads/{uid}` | Excluir | `isOwner(uid)` | [L2121](../firestore.rules#L2121) |
| `/entitlements/{uid}` | Obter um | `isOwner(uid)` | [L2130](../firestore.rules#L2130) |
| `/entitlements/{uid}` | Listar | `false` | [L2131](../firestore.rules#L2131) |
| `/entitlements/{uid}` | Gravar | `false` | [L2132](../firestore.rules#L2132) |
| `/aiConsent/{uid}` | Obter um | `isOwner(uid)` | [L2143](../firestore.rules#L2143) |
| `/aiConsent/{uid}` | Listar | `false` | [L2144](../firestore.rules#L2144) |
| `/aiConsent/{uid}` | Criar, Alterar | `isOwner(uid) && isValidAiConsent(request.resource.data)` | [L2145](../firestore.rules#L2145) |
| `/aiConsent/{uid}` | Excluir | `isOwner(uid)` | [L2146](../firestore.rules#L2146) |
| `/aiUsage/{usageId}` | Obter um | `isSignedIn() && (resource != null ? resource.data.uid == request.auth.uid : isOwnUsageId())` | [L2173](../firestore.rules#L2173) |
| `/aiUsage/{usageId}` | Listar | `false` | [L2174](../firestore.rules#L2174) |
| `/aiUsage/{usageId}` | Criar | `isSignedIn() && isValidAiUsage(request.resource.data) && request.resource.data.count == 1` | [L2175](../firestore.rules#L2175) |
| `/aiUsage/{usageId}` | Alterar | `isSignedIn() && resource.data.uid == request.auth.uid && isValidAiUsage(request.resource.data) && request.resource.data.uid == resource.data.uid && request.resource.data.month == resource.data.month && request.resource.data.count == resource.data.count + 1` | [L2178](../firestore.rules#L2178) |
| `/aiUsage/{usageId}` | Excluir | `false` | [L2184](../firestore.rules#L2184) |
| `/{document=**}` | Ler, Gravar | `false` | [L2192](../firestore.rules#L2192) |

<!-- docs-gen:fim regras -->

## Campos dos documentos

Os validadores abaixo declaram uma lista fechada de campos no primeiro nível. A criação ou alteração também precisa atender às condições de identidade, tipo, tamanho e data da regra correspondente. [Regras completas](../firestore.rules)

<!-- docs-gen:inicio campos -->

| Validador | Campos exigidos em `hasAll` | Demais campos aceitos em `hasOnly` |
| --- | --- | --- |
| [isValidNewUser](../firestore.rules#L107) | `name`, `email`, `photoURL`, `role`, `createdAt`, `updatedAt` | Nenhum |
| [isValidProgram](../firestore.rules#L164) | `name`, `active`, `createdBy`, `createdByName`, `days`, `videoUrls`, `createdAt`, `updatedAt` | `goal`, `schemaVersion`, `dayCount`, `plan` |
| [validDay](../firestore.rules#L251) | `id`, `name`, `focus`, `items`, `schemaVersion` | `split`, `ladderTrack`, `itemCount` |
| [validItem](../firestore.rules#L277) | `id`, `exerciseId`, `ex`, `sets`, `restSec` | `repMin`, `repMax`, `loadKg`, `durationSec`, `distanceM`, `groupId`, `note`, `videoUrl`, `block` |
| [isValidExercise](../firestore.rules#L315) | `name`, `aliases`, `group`, `primary`, `secondary`, `view`, `focus`, `equipment`, `place`, `tracking`, `steps`, `custom`, `createdAt`, `updatedAt` | `nameEn` |
| [isValidSession](../firestore.rules#L373) | `programId`, `programName`, `dayId`, `dayName`, `status`, `startedAt`, `date`, `retro`, `exercises`, `totals`, `prs`, `muscles`, `createdAt`, `updatedAt` | `finishedAt`, `durationSec`, `note`, `previous`, `activeLock`, `schemaVersion`, `exerciseCount` |
| [validExercise](../firestore.rules#L469) | `itemId`, `exerciseId`, `ex`, `target`, `sets`, `schemaVersion` | `groupId`, `skipped`, `swappedFrom`, `setCount`, `block` |
| [validSet](../firestore.rules#L503) | `type`, `done` | `weightKg`, `reps`, `durationSec`, `distanceM`, `assist`, `height`, `doneAt`, `pr` |
| [isValidExerciseStats](../firestore.rules#L531) | `name`, `last`, `best`, `history`, `count`, `updatedAt` | Nenhum |
| [isValidTrainingStats](../firestore.rules#L551) | `lastSession`, `streakWeeks`, `weekKey`, `weekSessions`, `weekVolumeKg`, `weekSets`, `calendar`, `totalSessions`, `recent`, `lastByDay`, `updatedAt` | `programs` |
| [isValidBodyStats](../firestore.rules#L581) | `last`, `first`, `recent`, `trendKg`, `weeklyRateKg`, `updatedAt` | Nenhum |
| [isValidReportsStats](../firestore.rules#L612) | `weeks`, `months`, `total`, `days`, `records`, `updatedAt` | Nenhum |
| [isValidNutritionStats](../firestore.rules#L626) | `days`, `updatedAt` | Nenhum |
| [isValidSupplementStats](../firestore.rules#L638) | `updatedAt` | `items` |
| [isValidFoodDay](../firestore.rules#L673) | `date`, `items`, `waterMl`, `totals`, `updatedAt` | `goalSnapshot`, `schemaVersion`, `itemCount`, `itemOrder` |
| [validFoodItem](../firestore.rules#L723) | `id`, `slot`, `foodId`, `name`, `brand`, `qty`, `per`, `kcal`, `proteinG`, `carbsG`, `fatG`, `fiberG`, `source`, `createdAt` | Nenhum |
| [isValidFood](../firestore.rules#L751) | `name`, `servingLabel`, `kcal`, `proteinG`, `carbsG`, `fatG`, `fiberG`, `favorite`, `source`, `createdAt`, `updatedAt` | `brand`, `servingGrams`, `barcode` |
| [isValidMeal](../firestore.rules#L786) | `name`, `slot`, `items`, `totals`, `createdAt`, `updatedAt` | Nenhum |
| [isValidWeight](../firestore.rules#L810) | `date`, `weightKg`, `updatedAt` | `note` |
| [isValidNutritionProfile](../firestore.rules#L830) | `sex`, `birthYear`, `heightCm`, `activity`, `goal`, `targetKcal`, `targetProteinG`, `targetCarbsG`, `targetFatG`, `targetFiberG`, `targetWaterMl`, `setBy`, `setByName`, `updatedAt` | `targetWeightKg` |
| [isValidIntake](../firestore.rules#L876) | `goal`, `experience`, `daysPerWeek`, `sessionMin`, `setup`, `limitations`, `limitationsNote`, `sex`, `birthYear`, `heightCm`, `weightKg`, `targetWeightKg`, `food`, `foodNote`, `updatedAt` | Nenhum |
| [isValidSupplement](../firestore.rules#L919) | `kind`, `name`, `dose`, `moment`, `schedule`, `active`, `order`, `createdAt`, `updatedAt` | `note` |
| [isValidSupplementDay](../firestore.rules#L952) | `date`, `updatedAt` | `taken` |
| [isValidSkillProgress](../firestore.rules#L1050) | `skills`, `xp`, `level`, `lastSkill`, `updatedAt` | Nenhum |
| [isValidExplorerEntry](../firestore.rules#L1185) | `channel`, `page`, `campaign`, `originAt`, `quiz`, `createdAt` | Nenhum |
| [isValidNewInvite](../firestore.rules#L1222) | `personalUid`, `personalName`, `status`, `createdAt`, `expiresAt`, `usedBy` | `note` |
| [isValidAccept](../firestore.rules#L1289) | `personalUid`, `alunoId`, `status`, `inviteToken`, `personalName`, `alunoName`, `alunoPhotoURL`, `createdAt`, `updatedAt` | Nenhum |
| [isValidExplorerStat](../firestore.rules#L1356) | `date`, `event`, `page`, `channel`, `count` | `campaign` |
| [isValidNewClub](../firestore.rules#L1512) | `name`, `ownerUid`, `ownerName`, `createdAt`, `updatedAt` | Nenhum |
| [isValidMemberBase](../firestore.rules#L1536) | `uid`, `name`, `photoURL`, `role`, `showInRanking`, `inviteToken`, `joinedAt`, `updatedAt` | Nenhum |
| [isValidNewPresence](../firestore.rules#L1622) | `uid`, `date`, `sessionId`, `visible`, `visibleChallengeId`, `recordedAt`, `updatedAt` | Nenhum |
| [isValidNewChallenge](../firestore.rules#L1666) | `title`, `startDate`, `endDate`, `joinDeadlineDate`, `status`, `createdBy`, `createdByName`, `createdAt`, `updatedAt`, `closedAt` | Nenhum |
| [isValidNewEntry](../firestore.rules#L1706) | `uid`, `name`, `photoURL`, `joinedAt` | Nenhum |
| [isValidNewMembership](../firestore.rules#L1742) | `uid`, `clubId`, `clubName`, `role`, `joinedAt` | Nenhum |
| [isValidNewClubInvite](../firestore.rules#L1770) | `clubId`, `clubName`, `ownerUid`, `ownerName`, `status`, `createdAt`, `expiresAt` | Nenhum |
| [isValidSocialProfile](../firestore.rules#L1850) | `name`, `nameLower`, `photoURL`, `private`, `createdAt`, `updatedAt` | Nenhum |
| [isValidNewFollow](../firestore.rules#L1888) | `follower`, `target`, `status`, `followerName`, `followerPhotoURL`, `targetName`, `targetPhotoURL`, `createdAt`, `updatedAt` | Nenhum |
| [isValidNewSocialPost](../firestore.rules#L1938) | `kind`, `authorUid`, `authorName`, `authorPhotoURL`, `sessionId`, `workoutName`, `date`, `durationSec`, `sets`, `reps`, `volumeKg`, `prCount`, `prHighlight`, `muscles`, `caption`, `hidden`, `createdAt` | Nenhum |
| [isValidChatMessage](../firestore.rules#L1993) | `authorUid`, `authorName`, `text`, `at` | Nenhum |
| [isValidCoachChatMeta](../firestore.rules#L2049) | `personalUid`, `alunoUid`, `personalName`, `alunoName`, `updatedAt` | `lastMessageText`, `lastMessageAuthorUid`, `lastMessageAuthorName`, `lastMessageAt` |
| [isValidChatSettings](../firestore.rules#L2093) | `replyHours`, `updatedAt` | Nenhum |
| [isValidChatReads](../firestore.rules#L2110) | `chats`, `updatedAt` | Nenhum |
| [isValidAiConsent](../firestore.rules#L2136) | `version`, `acceptedAt` | Nenhum |
| [isValidAiUsage](../firestore.rules#L2163) | `uid`, `month`, `count`, `updatedAt` | Nenhum |

<!-- docs-gen:fim campos -->
