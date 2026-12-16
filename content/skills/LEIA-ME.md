# Como editar a árvore de skills

Cada YAML desta pasta descreve uma trilha. A ordem das trilhas vem de `track.order`, e a ordem das skills dentro de cada trilha é a do arquivo. O desenho do João está em [Árvore de skills v2](../../docs/ARVORE-SKILLS-V2.md).

Depois de editar, gere os catálogos na ordem abaixo. O primeiro comando usa o export local da Praxis e os movimentos do [manifesto de exercícios](../exercises/arvore.yaml). O segundo confere todas as progressões contra o catálogo de exercícios resultante.

```sh
export PATH=/usr/bin:$PATH
node scripts/build-catalog.mjs .agent-context/data/praxis-exercises.json
node scripts/build-skills.mjs
```

O app e o cache offline continuam lendo `public/catalog/skills.v1.json`. O campo `version` desse arquivo vale `2`. O validador informa os problemas antes de gravar.

## Trilha

| Campo | Uso |
| --- | --- |
| `id`, `name`, `short` | ID fixo, nome na tela e nome curto da aba (até 14 caracteres). |
| `description`, `order` | Uma frase sobre os movimentos e a posição da trilha no mapa. |
| `group` | `push`, `pull`, `legs`, `push-pull` ou `transversal`. Bandeira pertence a `push-pull`. |
| `focus` | `true` em `empurrar-cima` e `puxar-vertical`, que abrem os respectivos dias. O padrão é `false`. |
| `icon`, `tone` | Pictograma existente no app e tom de ouro em HSL, por exemplo `41 92% 58%`. O matiz vai de 30 a 52. |

## Skill

| Campo | Uso |
| --- | --- |
| `id` | Letras minúsculas, números e hífens. O progresso usa esse ID. Consulte o [mapa dos IDs v1](MAPA-IDS-V1-V2.md) para as duas divisões. |
| `name`, `namePt` | No YAML, `name` é o nome habitual do movimento. Quando ele difere do título em português, escreva o título em `namePt`. O JSON entrega o título em `name` e o nome alternativo em `communityName` para o subtítulo. |
| `tier`, `prereqs` | Nível de 1 a 10 e lista de IDs anteriores, inclusive de outras trilhas. Cada pré-requisito tem nível igual ou menor. Use `[]` quando for possível começar do zero. O build calcula o XP pelo nível. |
| `kind`, `target` | `hold` conta segundos e `reps` conta repetições. `{ sets: 3, value: 10 }` representa três séries de dez. Acrescente `perSide: true` quando a meta for por lado. Na mobilidade, a compressão de pike conta elevações dos pés. |
| `criterion` | Critério verificável por extenso. Inclua os apoios, a amplitude, a assistência e a técnica que fazem parte daquela meta. |
| `cues`, `commonErrors` | De 3 a 5 instruções para montar e executar o movimento e de 2 a 3 erros observáveis. |
| `progressions` | De 1 a 6 passos. Use `{ exercise: id }` para um exercício que a pessoa pode adicionar ao treino ou `{ text: instrução }` para uma dica. O último exercício de cada nó é o movimento praticado nesse degrau. |
| `muscles` | Listas `primary` e `secondary` com regiões do mapa muscular, como `chest` e `upper-back`. |
| `source` | `joao`, `pesquisa` ou `catalogo`. Nos nós de origem mista, use a primeira origem da linha da seção 3. |
| `boss`, `entry`, `foundation`, `consequence` | Marcam chefão, comece aqui, fundamento e conquista por consequência. Escreva `true` onde se aplica. Os quatro campos saem como booleanos no JSON. |
| `variantOf` | ID da skill principal. A maltesa nas argolas é variante da maltesa no chão ou nas paralelas. Uma variante nunca pode bloquear outro nó como pré-requisito. |
| `joaoRef` | Relato pessoal em texto, quando documentado. Mantenha a ressalva de que cada corpo tem seu tempo. |
| `techCheck` | Lista opcional de 1 a 6 observações de técnica. O muscle up limpo traz os dois itens. Omita o campo nos outros degraus. |
| `media` | Objeto com `loop` e `poster`. O build preenche os dois com `null` quando o campo é omitido. |
| `publishable` | `true` faz a skill ganhar página pública em /calistenia (Explorer). Precisa de slug em `content/explorer/site.yaml`. |
| `equipment` | Lista do filtro público: `chao`, `parede`, `banco`, `barra-fixa`, `paralelas`, `argolas`, `elastico`. |
| `pose` | Figura de pose da skill (ângulos das articulações, vista de lado). Formato em `src/lib/pose/schema.js`. |
| `review`, `reviewNote` | Para uma dúvida editorial futura, marque `review: true` e explique na nota. |

Os exercícios do manifesto usam o nome, os músculos, a forma de registro e a execução do nó correspondente. Use `skill` quando o ID do exercício for diferente. `name` e `steps` no manifesto permitem uma instrução comum a vários degraus, como o HSPU com diferentes elásticos. O build acrescenta esses movimentos após os itens da Praxis e recusa colisões de ID.
