# JF-07: documentos menores para dados aninhados

Proposta para revisão. As regras atuais limitam o tamanho das listas `days`, `exercises` e `items`, mas não conseguem validar cada elemento de forma sustentável no documento pai. O objetivo é validar cada item em uma gravação própria, preservando leitura offline e documentos antigos durante a migração. Nenhuma mudança de esquema está implementada aqui.

## Modelo proposto

| Agregado atual | Documentos propostos | Validação por documento |
| --- | --- | --- |
| `programs/{programId}` com `days` | Pai com metadados, autoria, `schemaVersion: 2` e IDs ordenados; `programs/{programId}/days/{dayId}` com nome e foco; `days/{dayId}/items/{itemId}` com exercício, alvo e link | Validar ID, campos fechados, valores e snapshot do exercício em cada item. Limitar quantidade por pai e dia por contador ou lista de IDs validada no pai. |
| `sessions/{sessionId}` com `exercises` | Pai com origem, estado, datas, totais e `schemaVersion: 2`; `sessions/{sessionId}/exercises/{itemId}` com alvo e snapshot; `exercises/{itemId}/sets/{setId}` com uma série | Validar tipo, carga, repetições, duração e transições em cada série. Manter `sessionLocks/active` e a mudança de estado da sessão no mesmo lote. |
| `foodDays/{date}` com `items` | Pai com data, água, meta, totais e `schemaVersion: 2`; `foodDays/{date}/items/{itemId}` com alimento, quantidade e macros | Validar quantidade e macros por item. Usar IDs estáveis para repetição e edição; atualizar totais e item no mesmo lote, com operação idempotente. |

As regras dos filhos devem conferir dono ou vínculo ativo conforme a coleção atual, existência e versão do pai, autoria do programa e limites numéricos. A exclusão do pai não apaga subcoleções no Firestore: a operação de exclusão precisa apagar os filhos e confirmar a remoção. Para evitar uma lista ou contador como novo ponto de inconsistência, os limites, a exclusão e a atomicidade devem ser provados no emulador antes da adoção. A quantidade de gravações por lote e o custo de leitura precisam ser medidos com programas e sessões no limite atual.

## Migração e liberação

1. Inventariar no emulador e em exportações autorizadas as formas legadas, tamanhos e campos inválidos. Registrar decisões de normalização sem descartar dado silenciosamente.
2. Criar leitores que aceitem v1 e v2, incluindo edição, histórico, exportação, importador Praxis e reconstrução de resumos. Manter a leitura v1 enquanto houver documentos antigos. Testar ausência de filhos, ordem dos itens e uso offline.
3. Adicionar regras v2 com testes negativos de forma, limites, acesso entre contas e transições. Testar também os limites de expressões e de acessos `getAfter`, além de lotes concorrentes e falhas parciais. Preservar as regras v1 para documentos v1 durante a transição.
4. Fazer backfill administrativo idempotente por usuário e documento: simular, criar filhos com IDs determinísticos, conferir contagem e conteúdo, marcar `schemaVersion: 2` por último. Guardar progresso e log de divergências. Se falhar, retomar sem duplicar filhos. Não executar backfill a partir do cliente.
5. Após a conferência, habilitar gravações v2 para clientes atualizados; monitorar recusas e divergências. Clientes antigos continuam no contrato v1 até uma janela de atualização definida. Só então retirar escrita v1 e, depois de exportação e prazo de reversão, remover arrays antigos.

Reversão antes da retirada de v1: desabilitar novas gravações v2 e voltar a ler v1, mantendo os filhos já criados para uma retomada. Depois da retirada, a reversão exige reconstruir v1 a partir dos filhos e conferir totais; portanto essa etapa precisa de aprovação separada e cópia verificável dos dados.
