# Modelo de dados do Jota Fit

Conferido em 06/12/2026 na base `42c6d0e`. Os caminhos abaixo partem de `documents` no banco `(default)`. O catálogo de exercícios, alimentos e skills é estático. O Firestore guarda os dados das contas. [Catálogos](../public/catalog/) · [Configuração](../firebase.json)

## Identidade, convite e vínculo

- **`users/{uid}`** guarda nome, e-mail, foto, papel e datas. A pessoa cria o próprio perfil como `aluno`, com o e-mail da sessão, e pode atualizar nome e foto. O personal ativo também lê o perfil. O script administrativo atribui a claim `role` e espelha o papel no perfil. As regras usam a claim do token para conceder acesso de personal. O utilitário recebe o e-mail de uma conta já criada e o novo papel. Sair e entrar renova o token. [Perfil](../src/lib/profile.js) · [Atribuição de papel](../scripts/set-role.mjs) · [Regras do perfil](../firestore.rules#L92)
- **`invites/{token}`** guarda autor, validade, estado e quem usou o convite. Uma pessoa autenticada com o link pode obter o documento. O personal cria um convite com validade de até sete dias. O autor pode listar os seus, revogar um ainda aberto ou excluir. O aluno consome o convite e cria o vínculo no mesmo lote. [Store de acompanhamento](../src/lib/coach.js) · [Regras de convite](../firestore.rules#L844)
- **`coachLinks/{personalUid}_{alunoId}`** identifica os dois participantes. No aceite, o aluno cria o vínculo como `active`. Os participantes leem o vínculo existente. Se ainda não existir, só quem aparece no ID pode consultá-lo. O personal pode pausar, retomar ou remover, e o aluno pode sair. Para acessar dados do aluno, `hasActiveLink` confere o estado, `personalUid` e `alunoId` no documento do par. Pausar ou excluir o vínculo retira esse acesso no servidor. [Verificação dos participantes](../firestore.rules#L27) · [Teste de pausa e encerramento](../tests/rules/colecoes.test.js)

## Documentos de cada conta

Nesta tabela, os caminhos ficam sob `users/{uid}/`. **Dono** é a pessoa com esse UID. **Personal ativo** tem a claim e o vínculo ativo com ela. Uma subcoleção nova precisa de permissão explícita. `foodLogs` e `goals` conservam regras recursivas próprias para o legado. O curinga final nega leitura e gravação nos demais caminhos. [Regras](../firestore.rules) · [Cobertura por coleção](../tests/rules/colecoes.test.js)

| Caminho | Conteúdo | Leitura e gravação pelo app |
| --- | --- | --- |
| `programs/{id}` | Programa com dias, itens, cópia dos exercícios, autoria e links de vídeo | Dono e personal ativo leem e criam. O personal ativo edita e exclui. O dono edita ou exclui o que criou. Pode desativar um programa de outro autor quando o vínculo com o criador já foi removido. |
| `exercises/{id}` | Exercício criado pela pessoa, músculos, equipamento, instruções e forma de registrar | Só o dono lê e grava. |
| `sessions/{id}` | Sessão com origem no programa e dia, exercícios, séries, totais e recordes | Dono e personal ativo leem. O dono cria como `active`, continua, conclui (`done`), descarta (`discarded`), edita ou exclui, respeitando a origem e as transições de estado. |
| `sessionLocks/active` | ID da sessão ativa; criado e removido junto com a sessão em lote | Só o dono lê e grava. A regra impede substituir a trava enquanto a sessão vinculada estiver ativa. |
| `exerciseStats/{id}` | Última marca, melhor resultado, histórico e contagem por exercício | Dono e personal ativo leem. O dono grava e pode excluir. |
| `stats/{id}` | Cinco resumos descritos abaixo | Dono e personal ativo leem. Só o dono cria ou atualiza os resumos previstos. |
| `foodDays/{data}` | Itens, água, totais e meta usada naquele dia | Dono e personal ativo leem. O dono grava e exclui. |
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

Na lista de alunos, as leituras de `stats/training` e `stats/nutrition` acontecem em paralelo por vínculo ativo. A página também consulta convites, ficha e progresso de skills para exibir as pendências. Para dados antigos, `scripts/rebuild-stats.mjs` recalcula treino, relatórios e nutrição com as funções do app. O modo padrão compara com o destino. A aplicação das diferenças usa a versão lida para detectar edição concorrente. [Painel](../src/features/students/panel.js) · [Tela de alunos](../src/features/students/StudentsPage.jsx) · [Recálculo](../scripts/rebuild-stats.mjs)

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
| [src/lib/profile.js](../src/lib/profile.js) | `/users/{uid}` |
| [src/lib/program/programs.js](../src/lib/program/programs.js) | `/users/{uid}/programs/{id}` |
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
| `/users/{uid}` | Ler | `isOwner(uid) \|\| isActiveCoachOf(uid)` | [L114](../firestore.rules#L114) |
| `/users/{uid}` | Criar | `isOwner(uid) && isValidNewUser()` | [L115](../firestore.rules#L115) |
| `/users/{uid}` | Alterar | `isOwner(uid) && isValidUserUpdate()` | [L116](../firestore.rules#L116) |
| `/users/{uid}` | Excluir | `false` | [L117](../firestore.rules#L117) |
| `/users/{uid}/foodLogs/{rest=**}` | Ler | `isOwner(uid) \|\| isActiveCoachOf(uid)` | [L121](../firestore.rules#L121) |
| `/users/{uid}/foodLogs/{rest=**}` | Gravar | `isOwner(uid)` | [L122](../firestore.rules#L122) |
| `/users/{uid}/goals/{rest=**}` | Ler, Gravar | `isOwner(uid) \|\| isActiveCoachOf(uid)` | [L126](../firestore.rules#L126) |
| `/users/{uid}/programs/{programId}` | Ler | `isOwner(uid) \|\| isActiveCoachOf(uid)` | [L170](../firestore.rules#L170) |
| `/users/{uid}/programs/{programId}` | Criar | `(isOwner(uid) \|\| isActiveCoachOf(uid)) && !isMigrationId(programId) && isValidProgram(request.resource.data) && request.resource.data.createdBy == request.auth.uid && request.resource.data.createdAt == request.time` | [L172](../firestore.rules#L172) |
| `/users/{uid}/programs/{programId}` | Alterar | `isArchivingOrphan() \|\| ((isActiveCoachOf(uid) \|\| (isOwner(uid) && isCreator())) && isValidProgram(request.resource.data) && request.resource.data.createdBy == resource.data.createdBy && request.resource.data.createdByName == resource.data.createdByName && request.resource.data.createdAt == resource.data.createdAt)` | [L178](../firestore.rules#L178) |
| `/users/{uid}/programs/{programId}` | Excluir | `isActiveCoachOf(uid) \|\| (isOwner(uid) && isCreator())` | [L185](../firestore.rules#L185) |
| `/users/{uid}/exercises/{exerciseId}` | Ler | `isOwner(uid)` | [L211](../firestore.rules#L211) |
| `/users/{uid}/exercises/{exerciseId}` | Criar | `isOwner(uid) && !isMigrationId(exerciseId) && isValidExercise(request.resource.data) && request.resource.data.createdAt == request.time` | [L212](../firestore.rules#L212) |
| `/users/{uid}/exercises/{exerciseId}` | Alterar | `isOwner(uid) && isValidExercise(request.resource.data) && request.resource.data.createdAt == resource.data.createdAt` | [L216](../firestore.rules#L216) |
| `/users/{uid}/exercises/{exerciseId}` | Excluir | `isOwner(uid)` | [L219](../firestore.rules#L219) |
| `/users/{uid}/sessionLocks/{lockId}` | Ler | `isOwner(uid)` | [L235](../firestore.rules#L235) |
| `/users/{uid}/sessionLocks/{lockId}` | Criar | `isOwner(uid) && lockId == 'active' && request.resource.data.keys().hasOnly(['sessionId']) && request.resource.data.sessionId is string && existsAfter(sessionPath(request.resource.data.sessionId)) && getAfter(sessionPath(request.resource.data.sessionId)).data.status == 'active' && getAfter(sessionPath(request.resource.data.sessionId)).data.activeLock == true` | [L236](../firestore.rules#L236) |
| `/users/{uid}/sessionLocks/{lockId}` | Alterar | `false` | [L242](../firestore.rules#L242) |
| `/users/{uid}/sessionLocks/{lockId}` | Excluir | `isOwner(uid) && lockId == 'active' && (!existsAfter(sessionPath(resource.data.sessionId)) \|\| getAfter(sessionPath(resource.data.sessionId)).data.status != 'active')` | [L243](../firestore.rules#L243) |
| `/users/{uid}/sessions/{sessionId}` | Ler | `isOwner(uid) \|\| isActiveCoachOf(uid)` | [L297](../firestore.rules#L297) |
| `/users/{uid}/sessions/{sessionId}` | Criar | `isOwner(uid) && !isMigrationId(sessionId) && isValidSession(request.resource.data) && request.resource.data.status == 'active' && request.resource.data.get('activeLock', false) == true && !exists(activeLockPath()) && getAfter(activeLockPath()).data.sessionId == sessionId && request.resource.data.createdAt == request.time` | [L298](../firestore.rules#L298) |
| `/users/{uid}/sessions/{sessionId}` | Alterar | `isOwner(uid) && isValidSession(request.resource.data) && keepsOrigin() && isValidTransition() && (!resource.data.get('activeLock', false) \|\| resource.data.status != 'active' \|\| (request.resource.data.status == 'active' ? getAfter(activeLockPath()).data.sessionId == sessionId : !existsAfter(activeLockPath())))` | [L306](../firestore.rules#L306) |
| `/users/{uid}/sessions/{sessionId}` | Excluir | `isOwner(uid) && (resource.data.status != 'active' \|\| !resource.data.get('activeLock', false) \|\| !existsAfter(activeLockPath()))` | [L314](../firestore.rules#L314) |
| `/users/{uid}/exerciseStats/{exerciseId}` | Ler | `isOwner(uid) \|\| isActiveCoachOf(uid)` | [L334](../firestore.rules#L334) |
| `/users/{uid}/exerciseStats/{exerciseId}` | Criar, Alterar | `isOwner(uid) && isValidExerciseStats(request.resource.data)` | [L335](../firestore.rules#L335) |
| `/users/{uid}/exerciseStats/{exerciseId}` | Excluir | `isOwner(uid)` | [L336](../firestore.rules#L336) |
| `/users/{uid}/stats/{statsId}` | Ler | `isOwner(uid) \|\| isActiveCoachOf(uid)` | [L437](../firestore.rules#L437) |
| `/users/{uid}/stats/{statsId}` | Criar, Alterar | `isOwner(uid) && ((statsId == 'training' && isValidTrainingStats(request.resource.data)) \|\| (statsId == 'body' && isValidBodyStats(request.resource.data)) \|\| (statsId == 'reports' && isValidReportsStats(request.resource.data)) \|\| (statsId == 'nutrition' && isValidNutritionStats(request.resource.data)) \|\| (statsId == 'supplements' && isValidSupplementStats(request.resource.data)))` | [L438](../firestore.rules#L438) |
| `/users/{uid}/stats/{statsId}` | Excluir | `false` | [L444](../firestore.rules#L444) |
| `/users/{uid}/foodDays/{dayId}` | Ler | `isOwner(uid) \|\| isActiveCoachOf(uid)` | [L478](../firestore.rules#L478) |
| `/users/{uid}/foodDays/{dayId}` | Criar, Alterar | `isOwner(uid) && isValidFoodDay(request.resource.data)` | [L479](../firestore.rules#L479) |
| `/users/{uid}/foodDays/{dayId}` | Excluir | `isOwner(uid)` | [L480](../firestore.rules#L480) |
| `/users/{uid}/foods/{foodId}` | Ler | `isOwner(uid) \|\| isActiveCoachOf(uid)` | [L508](../firestore.rules#L508) |
| `/users/{uid}/foods/{foodId}` | Criar | `isOwner(uid) && !isMigrationId(foodId) && isValidFood(request.resource.data) && request.resource.data.createdAt == request.time` | [L509](../firestore.rules#L509) |
| `/users/{uid}/foods/{foodId}` | Alterar | `isOwner(uid) && isValidFood(request.resource.data) && request.resource.data.createdAt == resource.data.createdAt` | [L513](../firestore.rules#L513) |
| `/users/{uid}/foods/{foodId}` | Excluir | `isOwner(uid)` | [L516](../firestore.rules#L516) |
| `/users/{uid}/meals/{mealId}` | Ler | `isOwner(uid) \|\| isActiveCoachOf(uid)` | [L532](../firestore.rules#L532) |
| `/users/{uid}/meals/{mealId}` | Criar | `isOwner(uid) && !isMigrationId(mealId) && isValidMeal(request.resource.data) && request.resource.data.createdAt == request.time` | [L533](../firestore.rules#L533) |
| `/users/{uid}/meals/{mealId}` | Alterar | `isOwner(uid) && isValidMeal(request.resource.data) && request.resource.data.createdAt == resource.data.createdAt` | [L537](../firestore.rules#L537) |
| `/users/{uid}/meals/{mealId}` | Excluir | `isOwner(uid)` | [L540](../firestore.rules#L540) |
| `/users/{uid}/weights/{dayId}` | Ler | `isOwner(uid) \|\| isActiveCoachOf(uid)` | [L557](../firestore.rules#L557) |
| `/users/{uid}/weights/{dayId}` | Criar, Alterar | `isOwner(uid) && isValidWeight(request.resource.data)` | [L558](../firestore.rules#L558) |
| `/users/{uid}/weights/{dayId}` | Excluir | `isOwner(uid)` | [L559](../firestore.rules#L559) |
| `/users/{uid}/nutrition/{docId}` | Ler | `isOwner(uid) \|\| isActiveCoachOf(uid)` | [L588](../firestore.rules#L588) |
| `/users/{uid}/nutrition/{docId}` | Criar, Alterar | `docId == 'profile' && (isOwner(uid) \|\| isActiveCoachOf(uid)) && isValidNutritionProfile(request.resource.data)` | [L589](../firestore.rules#L589) |
| `/users/{uid}/nutrition/{docId}` | Excluir | `false` | [L592](../firestore.rules#L592) |
| `/users/{uid}/intake/{docId}` | Ler | `isOwner(uid) \|\| isActiveCoachOf(uid)` | [L632](../firestore.rules#L632) |
| `/users/{uid}/intake/{docId}` | Criar, Alterar | `docId == 'main' && isOwner(uid) && isValidIntake(request.resource.data)` | [L633](../firestore.rules#L633) |
| `/users/{uid}/intake/{docId}` | Excluir | `false` | [L634](../firestore.rules#L634) |
| `/users/{uid}/supplements/{supplementId}` | Ler | `isOwner(uid) \|\| isActiveCoachOf(uid)` | [L670](../firestore.rules#L670) |
| `/users/{uid}/supplements/{supplementId}` | Criar | `isOwner(uid) && !isMigrationId(supplementId) && isValidSupplement(request.resource.data) && request.resource.data.createdAt == request.time` | [L671](../firestore.rules#L671) |
| `/users/{uid}/supplements/{supplementId}` | Alterar | `isOwner(uid) && isValidSupplement(request.resource.data) && request.resource.data.createdAt == resource.data.createdAt` | [L675](../firestore.rules#L675) |
| `/users/{uid}/supplements/{supplementId}` | Excluir | `isOwner(uid)` | [L678](../firestore.rules#L678) |
| `/users/{uid}/supplementDays/{dayId}` | Ler | `isOwner(uid) \|\| isActiveCoachOf(uid)` | [L697](../firestore.rules#L697) |
| `/users/{uid}/supplementDays/{dayId}` | Criar, Alterar | `isOwner(uid) && isValidSupplementDay(request.resource.data)` | [L698](../firestore.rules#L698) |
| `/users/{uid}/supplementDays/{dayId}` | Excluir | `isOwner(uid)` | [L699](../firestore.rules#L699) |
| `/users/{uid}/skills/{docId}` | Ler | `docId == 'progress' && (isOwner(uid) \|\| isActiveCoachOf(uid))` | [L862](../firestore.rules#L862) |
| `/users/{uid}/skills/{docId}` | Criar | `docId == 'progress' && isValidSkillProgress(request.resource.data) && isOwnerSkillWrite()` | [L863](../firestore.rules#L863) |
| `/users/{uid}/skills/{docId}` | Alterar | `docId == 'progress' && isValidSkillProgress(request.resource.data) && (isOwnerSkillWrite() \|\| isCoachValidation())` | [L866](../firestore.rules#L866) |
| `/users/{uid}/skills/{docId}` | Excluir | `false` | [L869](../firestore.rules#L869) |
| `/invites/{token}` | Obter um | `isSignedIn()` | [L923](../firestore.rules#L923) |
| `/invites/{token}` | Listar | `isOwnInvite()` | [L924](../firestore.rules#L924) |
| `/invites/{token}` | Criar | `isValidNewInvite()` | [L925](../firestore.rules#L925) |
| `/invites/{token}` | Alterar | `isRevoke() \|\| isConsume()` | [L926](../firestore.rules#L926) |
| `/invites/{token}` | Excluir | `isOwnInvite()` | [L927](../firestore.rules#L927) |
| `/coachLinks/{linkId}` | Ler | `resource == null ? isNamedInId() : isParty(resource.data)` | [L974](../firestore.rules#L974) |
| `/coachLinks/{linkId}` | Criar | `isValidAccept()` | [L976](../firestore.rules#L976) |
| `/coachLinks/{linkId}` | Alterar | `isPersonal() && request.auth.uid == resource.data.personalUid && changedOnly(['status', 'updatedAt']) && request.resource.data.updatedAt == request.time && resource.data.status in ['active', 'paused'] && request.resource.data.status in ['active', 'paused']` | [L979](../firestore.rules#L979) |
| `/coachLinks/{linkId}` | Excluir | `(isPersonal() && request.auth.uid == resource.data.personalUid) \|\| isOwner(resource.data.alunoId)` | [L987](../firestore.rules#L987) |
| `/{document=**}` | Ler, Gravar | `false` | [L994](../firestore.rules#L994) |

<!-- docs-gen:fim regras -->

## Campos dos documentos

Os validadores abaixo declaram uma lista fechada de campos no primeiro nível. A criação ou alteração também precisa atender às condições de identidade, tipo, tamanho e data da regra correspondente. [Regras completas](../firestore.rules)

<!-- docs-gen:inicio campos -->

| Validador | Campos exigidos em `hasAll` | Demais campos aceitos em `hasOnly` |
| --- | --- | --- |
| [isValidNewUser](../firestore.rules#L93) | `name`, `email`, `photoURL`, `role`, `createdAt`, `updatedAt` | Nenhum |
| [isValidProgram](../firestore.rules#L141) | `name`, `active`, `createdBy`, `createdByName`, `days`, `videoUrls`, `createdAt`, `updatedAt` | `goal` |
| [isValidExercise](../firestore.rules#L191) | `name`, `aliases`, `group`, `primary`, `secondary`, `view`, `focus`, `equipment`, `place`, `tracking`, `steps`, `custom`, `createdAt`, `updatedAt` | `nameEn` |
| [isValidSession](../firestore.rules#L249) | `programId`, `programName`, `dayId`, `dayName`, `status`, `startedAt`, `date`, `retro`, `exercises`, `totals`, `prs`, `muscles`, `createdAt`, `updatedAt` | `finishedAt`, `durationSec`, `note`, `previous`, `activeLock` |
| [isValidExerciseStats](../firestore.rules#L323) | `name`, `last`, `best`, `history`, `count`, `updatedAt` | Nenhum |
| [isValidTrainingStats](../firestore.rules#L343) | `lastSession`, `streakWeeks`, `weekKey`, `weekSessions`, `weekVolumeKg`, `weekSets`, `calendar`, `totalSessions`, `recent`, `lastByDay`, `updatedAt` | `programs` |
| [isValidBodyStats](../firestore.rules#L373) | `last`, `first`, `recent`, `trendKg`, `weeklyRateKg`, `updatedAt` | Nenhum |
| [isValidReportsStats](../firestore.rules#L404) | `weeks`, `months`, `total`, `days`, `records`, `updatedAt` | Nenhum |
| [isValidNutritionStats](../firestore.rules#L418) | `days`, `updatedAt` | Nenhum |
| [isValidSupplementStats](../firestore.rules#L430) | `updatedAt` | `items` |
| [isValidFoodDay](../firestore.rules#L465) | `date`, `items`, `waterMl`, `totals`, `updatedAt` | `goalSnapshot` |
| [isValidFood](../firestore.rules#L487) | `name`, `servingLabel`, `kcal`, `proteinG`, `carbsG`, `fatG`, `fiberG`, `favorite`, `source`, `createdAt`, `updatedAt` | `brand`, `servingGrams`, `barcode` |
| [isValidMeal](../firestore.rules#L522) | `name`, `slot`, `items`, `totals`, `createdAt`, `updatedAt` | Nenhum |
| [isValidWeight](../firestore.rules#L546) | `date`, `weightKg`, `updatedAt` | `note` |
| [isValidNutritionProfile](../firestore.rules#L566) | `sex`, `birthYear`, `heightCm`, `activity`, `goal`, `targetKcal`, `targetProteinG`, `targetCarbsG`, `targetFatG`, `targetFiberG`, `targetWaterMl`, `setBy`, `setByName`, `updatedAt` | `targetWeightKg` |
| [isValidIntake](../firestore.rules#L612) | `goal`, `experience`, `daysPerWeek`, `sessionMin`, `setup`, `limitations`, `limitationsNote`, `sex`, `birthYear`, `heightCm`, `weightKg`, `targetWeightKg`, `food`, `foodNote`, `updatedAt` | Nenhum |
| [isValidSupplement](../firestore.rules#L655) | `kind`, `name`, `dose`, `moment`, `schedule`, `active`, `order`, `createdAt`, `updatedAt` | `note` |
| [isValidSupplementDay](../firestore.rules#L688) | `date`, `updatedAt` | `taken` |
| [isValidSkillProgress](../firestore.rules#L786) | `skills`, `xp`, `level`, `lastSkill`, `updatedAt` | Nenhum |
| [isValidNewInvite](../firestore.rules#L878) | `personalUid`, `personalName`, `status`, `createdAt`, `expiresAt`, `usedBy` | `note` |
| [isValidAccept](../firestore.rules#L945) | `personalUid`, `alunoId`, `status`, `inviteToken`, `personalName`, `alunoName`, `alunoPhotoURL`, `createdAt`, `updatedAt` | Nenhum |

<!-- docs-gen:fim campos -->
