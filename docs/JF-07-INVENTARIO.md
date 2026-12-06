# Inventário JF-07

| Coleção | Documentos | Maior JSON (bytes) | Máx. lista pai | Máx. lista interna |
| --- | ---: | ---: | ---: | ---: |
| programs | 2 | 18314 | 5 | 11 |
| sessions | 25 | 8276 | 14 | 7 |
| foodDays | 30 | 6720 | 17 | 0 |

## Formas dos documentos pais

### programs

- 2×: active,createdAt,createdBy,createdByName,days,goal,name,updatedAt,videoUrls

### sessions

- 22×: createdAt,date,dayId,dayName,durationSec,exercises,finishedAt,muscles,note,previous,programId,programName,prs,retro,startedAt,status,totals,updatedAt
- 2×: createdAt,date,dayId,dayName,exercises,muscles,programId,programName,prs,retro,startedAt,status,totals,updatedAt
- 1×: createdAt,date,dayId,dayName,durationSec,exercises,finishedAt,muscles,note,programId,programName,prs,retro,startedAt,status,totals,updatedAt

### foodDays

- 21×: date,items,totals,updatedAt,waterMl
- 9×: date,goalSnapshot,items,totals,updatedAt,waterMl

## Campos fora do contrato atual

Nenhum campo inesperado nas camadas inspecionadas.

## Fonte e decisão de normalização

Fonte: cópia local de 06/12/2026, 415 documentos, lida sem acesso ao Firestore. Os tamanhos são bytes de `JSON.stringify` dos dados do documento no backup, não a medição do protocolo do Firestore. O inventário cobre campos do pai e dos níveis aninhados que serão migrados. Não foram encontrados IDs ausentes ou repetidos em dias, itens de programa, exercícios de sessão ou itens de alimentação. Os dados atuais cabem nos limites do app.

Não há campo fora do contrato observado que exija normalização automática. O backfill deve copiar os itens e arrays v1 sem perdas e registrar divergência, sem converter ou descartar um valor desconhecido. Se outro backup trouxer campo inesperado, ID repetido, valor fora do limite ou formato inválido, a migração desse documento deve parar e exigir decisão explícita antes da aplicação.
