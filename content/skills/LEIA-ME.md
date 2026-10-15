# Árvore de skills: como editar

Cada arquivo `.yaml` desta pasta é uma trilha (ramo) da árvore. Depois de editar, rode:

```bash
npm run skills
```

O script (`scripts/build-skills.mjs`) confere tudo e regera `public/catalog/skills.v1.json`, que é o que o app lê
(e guarda para abrir sem internet). Se algo estiver errado, ele não grava e diz o arquivo, a skill e o problema.
O `npm test` também falha se o JSON ficar desatualizado em relação a estes arquivos.

## Trilha (`track`)

| Campo | O que é |
|---|---|
| `id` | identificador fixo (não mude depois de publicado: o progresso das pessoas usa os ids das skills) |
| `name` / `short` | nome completo (cabeçalho) e curto (pílula, até 14 letras) |
| `description` | uma frase sobre a trilha |
| `order` | posição nas pílulas e na visão "Todas" |
| `icon` | pictograma desenhado no app: `base`, `equilibrio`, `core`, `puxada`, `planche`, `front-lever`, `back-lever`, `bandeira`, `pernas` |
| `tone` | tom de ouro da trilha em HSL (`"41 92% 58%"`), matiz de 30 a 52: nada de laranja nem teal |

## Skill (`skills`)

A ordem no arquivo é a ordem do caminho dentro do mesmo tier.

| Campo | O que é |
|---|---|
| `id` | letras minúsculas, números e hífen; **não mude** depois de publicado |
| `name` | como a comunidade fala ("Front lever"); `namePt` é o nome em português, quando houver |
| `tier` | dificuldade de 1 a 10 (vale para a árvore toda); o XP sai daqui: 10, 20, 35, 50, 75, 100, 150, 200, 300, 400 |
| `prereqs` | ids das skills que precisam estar conquistadas antes (podem ser de outra trilha) |
| `kind` | `hold` (segurar, em segundos) ou `reps` (repetições) |
| `target` | `{ sets, value }` e, se for por lado, `perSide: true`. Ex.: 3 × 10 s = `{ sets: 3, value: 10 }` |
| `criterion` | o critério em uma linha, como a pessoa lê na tela |
| `cues` | 3 a 5 dicas de execução |
| `commonErrors` | 2 a 3 erros comuns |
| `progressions` | 1 a 6 passos para chegar lá: `- exercise: <id do catálogo de exercícios>` (vira botão "Adicionar ao meu treino") ou `- text: "..."` |
| `muscles` | `primary` e `secondary` com as chaves do mapa muscular (`chest`, `upper-back`, `front-deltoids`...) |
| `review` / `reviewNote` | `review: true` marca o que a ordem ou o critério merecem o seu olhar; a nota diz o quê |
