# Árvore de skills v2: a escadinha do João (Push, Pull, Pernas)

> **Histórico do desenho da fase 12**, entregue em 05/12/2026. Na conferência de 06/12/2026, base `42c6d0e`, o catálogo tem 130 skills em dez trilhas e 26 pares de loop e pôster. Os YAMLs dão a ordem e os critérios em uso. [Como editar](../content/skills/LEIA-ME.md) · [Catálogo efetivo](../public/catalog/skills.v1.json) · [Mídia e offline](ARQUITETURA.md#catálogo-e-mídia-sem-conexão)

Base: rascunho da Íris com o relato do João (`brains/iris-brain-core/entregas/escadinha-skills-jotafit-2026-12-05.md`, seções 1 a 13) cruzado com pesquisa pública de progressões.
Substitui o catálogo da fase 11, que tinha 75 skills em nove trilhas por família. Os identificadores publicados são as chaves do progresso individual. [Persistência do progresso](../src/lib/skills/store.js)

## 1. Regras de desenho (decididas pelo João)

1. **Duas camadas.** O grupo é o dia de treino: Push, Pull, Pernas. Dentro do grupo, a trilha é o padrão de movimento, com nome simples: Empurrar para cima, Empurrar para frente, Puxar na vertical, Puxar na horizontal, Agachamento, Flexão de perna, Extensão de perna. Core e Mobilidade são trilhas transversais (servem a todos os dias). Bandeira fica numa trilha própria que aparece em Push e em Pull, porque usa os dois.
2. **Calistenia junto com musculação.** Ninguém precisa largar a academia. O dia de Push começa pelo degrau atual de Empurrar para cima (handstand); o dia de Pull começa pelo degrau atual de Puxar na vertical (muscle up). Core no fim do dia de Push e do dia de Pull.
3. **Fundamentos.** Paralela com peso e barra com peso são nós com selo "Fundamento": força geral, a base de tudo.
4. **Primeiras skills.** L-sit, frog stand e elbow lever têm selo "Comece aqui".
5. **Chefões.** Front lever, planche e maltesa (a última do mapa). Visíveis bloqueados desde o primeiro dia, para motivar: difícil de verdade, alcançável seguindo a escadinha.
6. **Sem prazo prometido.** Os tempos do João aparecem como "Na experiência do João", sempre com "cada corpo tem seu tempo" (lição do elbow lever).
7. **Skill que destrava por consequência.** Existe gente que conquista uma skill sem treinar ela direto (o João e o back lever). Toda skill bloqueada tem "Já consigo? Testar agora": passou no critério, conquista, e os próximos degraus abrem. Os degraus anteriores não são marcados como conquistados (honestidade do mapa). Skills com `consequence: true` mostram o aviso "muita gente destrava esta treinando outras".
8. **Back lever é Push** (ombro e peito), não dia de costas. Erro comum que o produto corrige.
9. **Maltesa no chão e nas paralelas** (baixa e alta) como caminho principal. Argolas entram como variante mais difícil dentro da escadinha, sem bloquear nada.
10. **Linguagem de gente comum.** Nome em português na tela; o nome da comunidade embaixo, menor. Nada de plano sagital nem biomecânica.
11. **Todos os exercícios da calistenia entram.** A meta é o app de calistenia e musculação mais completo possível.

## 2. O que a pesquisa mudou ou completou

Fontes: wiki de HSPU do r/bodyweightfitness, threads de muscle up do r/bodyweightfitness, guias de bandeira (Caliplaces, Strive Up, Titanmode), back lever (Simple Calisthenics, Titanmode), maltesa no chão (Calisthenics.com, Leverage), nórdica inversa (Stronger by Science, Simple Calisthenics), remada (Playthenics, CalisthenicsAI), espacate lateral e pancake (Berg Movement), síntese de estáticos da Sêneca (`agentes/seneca/03-knowledge/syntheses/edf/2026-08-22-elite-statics-para-jota.md`).

Escadinhas do João mantidas na ordem dele. Entraram só degraus marcados `source: pesquisa`:

| Onde | O que entrou | Por quê |
|---|---|---|
| HSPU | Saída segura girando de lado no degrau "subir chutando" | Primeiro passo de segurança de toda fonte de handstand |
| HSPU | Descida controlada de HSPU na parede, entre a pike mais inclinada e o HSPU de costas | Ponte padrão da wiki; o salto da pike para o HSPU completo é o maior da escada |
| HSPU | Nota: a parede de barriga é a linha final (corpo reto); a de costas vem antes por ser mais fácil, mas arqueia | Wiki r/bodyweightfitness |
| Muscle up | Muscle up negativo (descer devagar pela transição) | Consenso: a transição é o gargalo; a descida ensina o caminho |
| Muscle up | Referência de força antes do primeiro: 10 barras, 8 a 10 dips na barra reta | Benchmarks recorrentes; viram pré-requisito |
| Muscle up | Regra: série de barra fixa sempre presente no dia de Pull | Degrau 7 do João (treino constante de barra) vira regra do botão, não nó |
| Bandeira | Bandeira agarrada (clutch), vertical, descida da vertical, grupada, uma perna, afastada, completa | Ordem padrão nas fontes |
| Back lever | Pegada por cima (pronada) nos primeiros degraus; subida lenta de carga | Risco no tendão do bíceps e frente do ombro |
| Maltesa | Inclinação maltesa com os pés no chão, planche aberta, maltesa afastada | Progressão de chão: a largura das mãos é o ajuste fino |
| Pernas | Nórdica inversa parcial, negativa e completa; sissy squat no topo | Progressão por amplitude, sem carga |
| Pernas | Flexão de perna deslizando o calcanhar e nórdica com elástico antes da negativa | Degrau intermediário que faltava |
| Horizontal | Remada inclinada, remada com pés elevados, arqueira, front lever grupado com remada, remada de um braço | Hoje o salto era da australiana direto para o front lever |
| Mobilidade | Posterior (dobra, pike sentado, compressão), lateral (sapo, afastamento sentado, pancake, espacate lateral), ombro (parede) | Foco declarado do João; medido por tempo segurando a posição |

**HSPU aberto (straddle): definição do João.**
- Confirmado (descrições do João de 11/11 e 23/11, repassadas pelo Alfred): o degrau é HSPU aberto **em déficit**. Ele cita a amplitude do step e um step mais alto na versão assistida. Nome, critério e loop dos nós 15 a 18 representam o déficit.
- **Montagem (confirmada pelo João em áudio em 05/12/2026, registrada pela Íris na §6 do rascunho):** o exercício é feito na estrutura do agachamento, entre as duas barras verticais. Mãos no chão, um pouco atrás da linha das barras; sobe para a parada e apoia os pés abertos (straddle) nas duas barras. O elástico fica preso na cintura, embaixo da barriga. O step entra para aumentar a amplitude (déficit). Princípio dele: amplitude máxima com a carga aliviada pelo elástico, afinando o elástico (grosso, médio, fino) até sair no peso corporal. A leitura antiga deste doc (elástico preso na barra alta) está descartada. Variação rara, que ele trata como diferencial do método.

## 3. A árvore

Formato: `id` · nome na tela (comunidade) · nível 1 a 10 · pré-requisitos · critério. Origem: J = João, P = pesquisa, A = catálogo atual mantido. ★ = chefão. ⓕ = fundamento. ▶ = comece aqui. ⟳ = destrava por consequência.

### PUSH

#### Empurrar para cima (foco do dia de Push: handstand e HSPU)

| # | id | Na tela | Nív. | Pré-requisitos | Critério | Orig. |
|---|---|---|---|---|---|---|
| 1 | `flexao-ombro-frente` | Flexão com o corpo à frente | 3 | flexao | 3 × 8, ombros passando das mãos | J |
| 2 | `flexao-escapular` | Flexão escapular (push-up plus) | 2 | flexao | 3 × 10, braço sempre esticado | J |
| 3 | `chute-parada` | Subir chutando para a parada | 3 | flexao-ombro-frente, flexao-escapular | 10 subidas com o quadril sobre as mãos e saída segura girando de lado | J+P |
| 4 | `parada-parede-costas` | Parada na parede, de costas | 3 | chute-parada | 30 s | J |
| 5 | `parada-parede-barriga` | Parada na parede, de barriga | 4 | parada-parede-costas | 30 s, mãos a um palmo da parede | J |
| 6 | `pike-inclinada` | Pike com as mãos no alto | 3 | flexao | 3 × 8 | J |
| 7 | `pike-elastico` | Pike com elástico na barra | 3 | pike-inclinada | 3 × 8 | J |
| 8 | `flexao-pike` | Pike no chão | 4 | pike-elastico | 3 × 8, cabeça à frente das mãos | J/A |
| 9 | `pike-pes-elevados` | Pike com os pés no banco | 5 | flexao-pike | 3 × 8, pés na altura do joelho | J |
| 10 | `pike-pes-elevados-alto` | Pike quase na vertical | 5 | pike-pes-elevados | 3 × 6, pés na altura do quadril ou mais | J |
| 11 | `hspu-negativa-parede` | Descida de HSPU na parede | 5 | pike-pes-elevados-alto, parada-parede-costas | 3 × 3 descidas de 5 s até a cabeça encostar | P |
| 12 | `hspu-parede-costas` | HSPU na parede, de costas | 6 | hspu-negativa-parede | 3 × 5 | J |
| 13 | `hspu-parede-barriga` | HSPU na parede, de barriga | 7 | hspu-parede-costas, parada-parede-barriga | 3 × 3 | J |
| 14 | `parada-livre` | Parada de mão livre | 6 | parada-parede-barriga, chute-parada | 10 s em 3 de 5 tentativas | J/A |
| 15 | `hspu-straddle-elastico-grosso` | HSPU aberto em déficit com elástico grosso | 7 | hspu-parede-barriga, parada-livre | 3 × 3 na amplitude do déficit (o app guarda o elástico) | J |
| 16 | `hspu-straddle-elastico-medio` | HSPU aberto em déficit com elástico médio | 7 | hspu-straddle-elastico-grosso | 3 × 3 na amplitude do déficit | J |
| 17 | `hspu-straddle-elastico-fino` | HSPU aberto em déficit com elástico fino | 8 | hspu-straddle-elastico-medio | 3 × 3 na amplitude do déficit | J |
| 18 | `hspu-straddle` | HSPU aberto em déficit, sem elástico | 8 | hspu-straddle-elastico-fino | 1 × 3 na amplitude do déficit, série sem elástico | J |
| 19 | `hspu-livre` | HSPU livre | 9 | hspu-straddle | 1 limpa, pernas juntas | J/A |
| 20 | `parada-livre-30` | Parada livre de 30 s | 7 | parada-livre | 30 s | A |
| 21 | `press-handstand` | Subir para a parada sem chutar (press) | 8 | parada-livre-30, straddle-l, mob-compressao-pike | 1 limpa | A |
| 22 | `parada-um-braco` | Parada com um braço | 10 | parada-livre-30, mob-espacate-lateral-alto | 5 s cada lado | A+J |
| ramo | `parada-cabeca` | Parada de cabeça (tripé) | 3 | frog-stand | 30 s, mais peso nas mãos | A |
| ramo | `shoulder-stand` | Parada de ombro na paralela | 4 | paralela, parada-cabeca | 10 s | A |

Referências do João: parada livre consistente de 10 s com cerca de 6 meses (nó 14); HSPU com cerca de 9 meses (nó 19).

Nós 15 a 18: montagem definida pelo João (ver §2). Entre as barras verticais da estrutura do agachamento, mãos no chão um pouco atrás da linha das barras, pés abertos apoiados nas barras, elástico na cintura embaixo da barriga (nós 15 a 17) e step para o déficit. Na versão assistida o step é mais alto (relato do João); a altura exata do step não vira critério.

#### Empurrar para frente (flexão, paralela, planche, maltesa, back lever)

| # | id | Na tela | Nív. | Pré-requisitos | Critério | Orig. |
|---|---|---|---|---|---|---|
| 1 | `flexao-inclinada` | Flexão com as mãos no alto | 1 | (nenhum) | 3 × 10 | A |
| 2 | `flexao` | Flexão | 2 | flexao-inclinada, prancha | 3 × 10 | A/J |
| 3 | `frog-stand` ▶ | Sapinho (frog stand) | 2 | (nenhum) | 3 × 10 s, pés fora do chão | J/A |
| 4 | `elbow-lever` ▶ | Alavanca no cotovelo (elbow lever) | 3 | frog-stand, prancha | 3 × 10 s, corpo na horizontal | J/A |
| 5 | `apoio-paralela` | Apoio na paralela | 2 | flexao-inclinada | 30 s | A |
| 6 | `paralela` | Paralela | 3 | apoio-paralela, flexao | 1 × 10 | A |
| 7 | `paralela-peso` ⓕ | Paralela com peso | 5 | paralela | 1 × 5 com 25% do peso do corpo | J |
| 8 | `flexao-diamante` | Flexão diamante | 3 | flexao | 3 × 10 | A |
| 9 | `archer-flexao` | Flexão arqueira | 4 | flexao-diamante | 1 × 5 cada lado | A/J |
| 10 | `flexao-um-braco-inclinada` | Flexão de um braço com a mão no alto | 5 | archer-flexao | 1 × 5 cada lado | P |
| 11 | `flexao-um-braco` | Flexão de um braço | 7 | flexao-um-braco-inclinada | 1 × 3 cada lado | A/J |
| 12 | `planche-lean` | Inclinação da planche | 3 | flexao | 3 × 15 s | A |
| 13 | `pseudo-planche-flexao` | Flexão com as mãos na cintura | 4 | planche-lean | 3 × 8 | A |
| 14 | `tuck-planche` | Planche grupada | 5 | planche-lean, frog-stand | 3 × 10 s | A |
| 15 | `advanced-tuck-planche` | Planche grupada de costas retas | 6 | tuck-planche | 3 × 10 s | A |
| 16 | `straddle-planche` | Planche aberta (straddle) | 8 | advanced-tuck-planche | 1 × 5 s | A |
| 17 | `full-planche` ★ | Planche | 9 | straddle-planche | 1 × 3 s | A |
| 18 | `maltesa-lean` | Inclinação maltesa (pés no chão) | 6 | advanced-tuck-planche | 3 × 10 s, mãos a 2 larguras de ombro | P |
| 19 | `maltesa-straddle` | Maltesa aberta | 9 | straddle-planche, maltesa-lean | 1 × 2 s | P |
| 20 | `maltesa` ★ | Maltesa (no chão ou nas paralelas) | 10 | full-planche, maltesa-straddle | 1 × 2 s parado | J/P |
| var. | `maltesa-argolas` | Maltesa nas argolas | 10 | maltesa (variante, não bloqueia nada) | 1 × 2 s | J |
| 21 | `skin-the-cat` | Volta na barra (skin the cat) | 3 | dead-hang, elevacao-joelhos | 1 × 3 lentas | A |
| 22 | `german-hang` | Pendurado alemão (german hang) | 3 | skin-the-cat | 15 s | A |
| 23 | `tuck-back-lever` | Back lever grupado | 4 | german-hang | 3 × 10 s | A |
| 24 | `advanced-tuck-back-lever` | Back lever grupado de costas retas | 5 | tuck-back-lever | 3 × 10 s | A |
| 25 | `straddle-back-lever` ⟳ | Back lever aberto | 6 | advanced-tuck-back-lever | 1 × 10 s | A |
| 26 | `back-lever` ⟳ | Back lever | 7 | straddle-back-lever | 1 × 5 s | A/J |

Back lever: pegada por cima nos primeiros degraus; dica de carga lenta (tendão do bíceps).

### PULL

#### Puxar na vertical (foco do dia de Pull: muscle up)

| # | id | Na tela | Nív. | Pré-requisitos | Critério | Orig. |
|---|---|---|---|---|---|---|
| 1 | `dead-hang` | Pendurado na barra | 1 | (nenhum) | 30 s | A |
| 2 | `barra-escapular` | Barra escapular | 2 | dead-hang | 3 × 8 | A |
| 3 | `barra-negativa` | Descida da barra | 2 | dead-hang, remada-australiana | 3 × 5 de 5 s | A |
| 4 | `barra` | Barra fixa | 3 | barra-negativa, barra-escapular | 1 × 5 | A |
| 5 | `barra-10` | 10 barras | 4 | barra | 1 × 10 | A+P |
| 6 | `barra-peso` ⓕ | Barra com peso | 5 | barra-10 | 1 × 5 com 15% do peso do corpo | J |
| 7 | `balanco-barra` | Balanço na barra | 3 | dead-hang, barra | 3 × 10 balanços com ombro ativo | J |
| 8 | `balanco-impulso` | Balanço com impulso das pernas | 4 | balanco-barra, elevacao-joelhos | 3 × 5, quadril subindo perto da barra | J |
| 9 | `barra-explosiva-elastico` | Barra explosiva com elástico | 4 | barra | 3 × 5 com o peito na barra (o app guarda qual elástico) | J |
| 10 | `barra-explosiva` | Barra explosiva | 5 | barra-explosiva-elastico, barra-10 | 1 × 5, peito encostando na barra | A/J |
| 11 | `peito-acima-barra` | Passar o peito da barra | 6 | barra-explosiva, balanco-impulso | 3 × 3, barra chegando abaixo do peito | J |
| 12 | `dip-barra-reta` | Paralela na barra reta | 4 | paralela | 3 × 8 | J |
| 13 | `transicao-pendulo` | Transição em pêndulo | 6 | peito-acima-barra | 3 × 3 passagens inclinando à frente (com elástico ou barra baixa vale) | J |
| 14 | `muscle-up-negativo` | Descida do muscle up | 6 | dip-barra-reta | 3 × 3 descidas de 5 s pela transição | P |
| 15 | `muscle-up` | Muscle up | 7 | transicao-pendulo, dip-barra-reta | 1 rep | J/A |
| 16 | `muscle-up-limpo` | Muscle up limpo | 8 | muscle-up | 1 × 3 sem elástico **e** checklist técnico confirmado (sem chute de perna, cotovelos passando juntos). Só a contagem não destrava | J |
| 17 | `barra-l` | Barra em L | 5 | barra-10, l-sit | 1 × 5 | A |
| 18 | `archer-barra` | Barra arqueira | 6 | barra-10 | 1 × 3 cada lado | A/J |
| 19 | `barra-typewriter` | Barra máquina de escrever | 7 | archer-barra | 1 × 3 | A |
| 20 | `barra-um-braco-assistida` | Barra de um braço assistida | 8 | barra-typewriter | 1 × 3 cada lado | A |
| 21 | `barra-um-braco` | Barra de um braço | 10 | barra-um-braco-assistida | 1 cada lado | A |

Referências do João: primeiro muscle up com cerca de 3 meses (nó 15); muscle up limpo com cerca de 6 meses (nó 16). Regra do dia de Pull: sempre manter uma série de barra fixa, em qualquer degrau.

Elástico no Pull: série com elástico e série sem elástico do mesmo exercício são registros distintos. Série com elástico conta para o degrau com elástico (`barra-explosiva-elastico`, e a transição assistida aceita em `transicao-pendulo`) e nunca para degrau sem elástico (`barra-explosiva`, `muscle-up`, `muscle-up-limpo`).

#### Puxar na horizontal (remadas e front lever)

| # | id | Na tela | Nív. | Pré-requisitos | Critério | Orig. |
|---|---|---|---|---|---|---|
| 1 | `remada-inclinada` | Remada inclinada (barra alta) | 1 | (nenhum) | 3 × 12, corpo a 45° | P |
| 2 | `remada-australiana` | Remada australiana | 2 | remada-inclinada | 3 × 10, corpo na horizontal | A |
| 3 | `remada-pes-elevados` | Remada com os pés no alto | 3 | remada-australiana | 3 × 10 | P |
| 4 | `remada-arqueira` | Remada arqueira | 5 | remada-pes-elevados | 3 × 5 cada lado | P |
| 5 | `remada-um-braco` | Remada de um braço | 7 | remada-arqueira | 3 × 3 cada lado | P |
| 6 | `tuck-front-lever` | Front lever grupado | 4 | barra, remada-australiana | 3 × 10 s | A |
| 7 | `remada-front-lever-grupada` | Remada no front lever grupado | 6 | tuck-front-lever, remada-pes-elevados | 1 × 5 | P |
| 8 | `advanced-tuck-front-lever` | Front lever grupado de costas retas | 5 | tuck-front-lever | 3 × 10 s | A |
| 9 | `one-leg-front-lever` | Front lever com uma perna | 6 | advanced-tuck-front-lever | 3 × 8 s | A |
| 10 | `straddle-front-lever` | Front lever aberto | 7 | one-leg-front-lever | 1 × 10 s | A |
| 11 | `front-lever` ★ | Front lever | 8 | straddle-front-lever | 1 × 5 s | A |
| 12 | `front-lever-remada` | Remada no front lever | 9 | front-lever | 1 × 3 | A |

### PUSH + PULL

#### Bandeira (aparece no dia de Push e no de Pull)

| # | id | Na tela | Nív. | Pré-requisitos | Critério | Orig. |
|---|---|---|---|---|---|---|
| 1 | `clutch-flag` | Bandeira agarrada (clutch) | 4 | prancha-lateral, barra | 10 s cada lado | A/P |
| 2 | `bandeira-vertical` | Bandeira vertical | 5 | clutch-flag, parada-parede-costas | 3 × 10 s, braço de baixo travado | A/P |
| 3 | `bandeira-descida` | Descida da bandeira vertical | 5 | bandeira-vertical | 3 × 3 descidas de 3 a 5 s | P |
| 4 | `tuck-flag` | Bandeira grupada | 6 | bandeira-descida | 3 × 5 s, quadril na altura das mãos | A |
| 5 | `bandeira-uma-perna` | Bandeira com uma perna | 7 | tuck-flag | 3 × 5 s cada perna | P |
| 6 | `straddle-flag` | Bandeira aberta | 7 | bandeira-uma-perna | 1 × 5 s | A |
| 7 | `bandeira` ⟳ | Bandeira humana | 8 | straddle-flag | 1 × 5 s | A/J |

### PERNAS

#### Agachamento

| # | id | Na tela | Nív. | Pré-requisitos | Critério | Orig. |
|---|---|---|---|---|---|---|
| 1 | `agachamento` | Agachamento livre | 1 | (nenhum) | 3 × 20 | A |
| 2 | `afundo` | Afundo | 2 | agachamento | 3 × 10 cada perna | A |
| 3 | `agachamento-lateral` | Agachamento lateral (cossack) | 3 | agachamento, mob-sapo | 3 × 6 cada lado, calcanhar no chão | J |
| 4 | `agachamento-bulgaro` | Agachamento búlgaro | 3 | afundo | 3 × 10 cada perna | A |
| 5 | `pistol-assistido` | Pistol com apoio | 4 | agachamento-bulgaro | 3 × 5 cada perna | A |
| 6 | `pistol` | Pistol | 5 | pistol-assistido | 1 × 5 cada perna | A |
| 7 | `shrimp` | Agachamento camarão (shrimp) | 6 | pistol-assistido | 1 × 5 cada perna | A |
| 8 | `shrimp-avancado` | Camarão segurando o pé | 7 | shrimp | 1 × 3 cada perna, joelho encosta no chão | P |

#### Flexão de perna (posterior da coxa)

| # | id | Na tela | Nív. | Pré-requisitos | Critério | Orig. |
|---|---|---|---|---|---|---|
| 1 | `ponte-unilateral` | Ponte com uma perna | 2 | agachamento | 3 × 12 cada perna | A |
| 2 | `flexao-perna-deslizante` | Flexão de perna deslizando o calcanhar | 3 | ponte-unilateral | 3 × 10 | P |
| 3 | `nordica-elastico` | Nórdica com elástico | 4 | flexao-perna-deslizante | 3 × 5 | P |
| 4 | `nordica-negativa` | Descida da nórdica | 5 | nordica-elastico | 3 × 5 descidas lentas | A/J |
| 5 | `nordica` | Nórdica | 7 | nordica-negativa | 1 × 3 | A/J |

#### Extensão de perna (frente da coxa)

| # | id | Na tela | Nív. | Pré-requisitos | Critério | Orig. |
|---|---|---|---|---|---|---|
| 1 | `nordica-inversa-parcial` | Nórdica inversa até a metade | 3 | agachamento | 3 × 8, quadril esticado | J/P |
| 2 | `nordica-inversa-negativa` | Descida da nórdica inversa | 4 | nordica-inversa-parcial | 3 × 5 descidas de 3 s | P |
| 3 | `nordica-inversa` | Nórdica inversa | 5 | nordica-inversa-negativa | 3 × 6, ombros perto dos calcanhares | J |
| 4 | `sissy-squat` | Sissy squat | 6 | nordica-inversa | 3 × 8 | P |

### TRANSVERSAIS

#### Core (no fim do dia de Push e de Pull)

| # | id | Na tela | Nív. | Pré-requisitos | Critério | Orig. |
|---|---|---|---|---|---|---|
| 1 | `prancha` | Prancha | 1 | (nenhum) | 60 s | A |
| 2 | `prancha-lateral` | Prancha lateral | 2 | prancha | 45 s cada lado | A |
| 3 | `hollow-body` | Canoa (hollow body) | 2 | prancha | 30 s | A |
| 4 | `elevacao-joelhos` | Elevação de joelhos na barra | 2 | dead-hang | 3 × 10 | A |
| 5 | `tuck-l-sit` | L-sit grupado | 2 | apoio-paralela | 3 × 10 s | A |
| 6 | `l-sit` ▶ | Esquadro (L-sit) | 3 | tuck-l-sit, hollow-body | 15 s | J/A |
| 7 | `elevacao-pernas` | Elevação de pernas na barra | 3 | elevacao-joelhos | 3 × 8 | A |
| 8 | `toes-to-bar` | Pés na barra | 4 | elevacao-pernas | 1 × 10 | A |
| 9 | `straddle-l` | L-sit aberto | 5 | l-sit, mob-afastamento-sentado | 10 s | A |
| 10 | `dragon-flag` | Dragon flag | 6 | elevacao-pernas, hollow-body | 1 × 5 | A |
| 11 | `v-sit` | V-sit | 7 | straddle-l, toes-to-bar, mob-compressao-pike | 5 s | A |
| 12 | `manna` | Manna | 10 | v-sit | 3 s | A |

#### Mobilidade (perna lateral e posterior, ombro)

Medida por tempo segurando a posição descrita (`kind: hold`), sem código novo de amplitude.

| # | id | Na tela | Nív. | Pré-requisitos | Critério | Orig. |
|---|---|---|---|---|---|---|
| 1 | `mob-dobra-pe` | Mãos no chão de pernas esticadas | 1 | (nenhum) | 30 s, joelho esticado | P |
| 2 | `mob-pike-sentado` | Dobra sentado (pike) | 3 | mob-dobra-pe | 30 s, mãos passando dos pés | P |
| 3 | `mob-compressao-pike` | Levantar as pernas sentado (compressão) | 4 | mob-pike-sentado | 3 × 10 levantando os pés do chão | P |
| 4 | `mob-sapo` | Sapo (abertura de quadril) | 1 | (nenhum) | 60 s | P |
| 5 | `mob-afastamento-sentado` | Pernas abertas sentado | 2 | mob-sapo | 45 s, mãos no chão à frente | P |
| 6 | `mob-pancake-antebracos` | Pancake nos antebraços | 4 | mob-afastamento-sentado | 30 s, antebraços no chão | P |
| 7 | `mob-pancake` | Pancake (peito no chão) | 6 | mob-pancake-antebracos | 30 s | P |
| 8 | `mob-espacate-lateral-alto` | Espacate lateral com as mãos no chão | 5 | mob-afastamento-sentado, agachamento-lateral | 45 s, quadril a um palmo do chão | J/P |
| 9 | `mob-espacate-lateral` | Espacate lateral | 7 | mob-espacate-lateral-alto | 30 s, quadril no chão | P |
| 10 | `mob-ombro-parede` | Ombro na parede (braços para cima) | 1 | (nenhum) | 30 s, braços e costas encostados | P |

Mobilidade como pré-requisito de skill de superiores: `press-handstand` pede compressão; `parada-um-braco` pede espacate lateral com as mãos no chão (perna bem aberta); `v-sit` pede compressão; `straddle-l` pede afastamento sentado.

### Contagem

Empurrar para cima 24 · Empurrar para frente 27 · Puxar na vertical 21 · Puxar na horizontal 12 · Bandeira 7 · Agachamento 8 · Flexão de perna 5 · Extensão de perna 4 · Core 12 · Mobilidade 10. **Total 130** (era 75). Ids do catálogo atual foram mantidos onde a skill é a mesma; `parada-parede` e `hspu-parede` foram divididos em versão de costas e de barriga (`parada-parede-costas`, `parada-parede-barriga`, `hspu-parede-costas`, `hspu-parede-barriga`); trilhas `base` e `equilibrio` deixam de existir.

## 4. O que muda no código (contrato da fase 12)

1. **Formato do catálogo** (`content/skills/*.yaml` → `public/catalog/skills.v1.json`, versão 2): trilha ganha `group` (`push`, `pull`, `legs`, `push-pull`, `transversal`) e `focus: true` na trilha que abre o dia (empurrar-cima, puxar-vertical). Skill ganha `boss`, `entry`, `foundation`, `consequence`, `variantOf`, `joaoRef` (texto), `source` (`joao`, `pesquisa`, `catalogo`) e `media` (`{ loop, poster }`, vazio até a Athena entregar). O build valida o grafo como hoje, aceita pré-requisito entre trilhas e recusa `variantOf` como pré-requisito de outro nó.
2. **Mapa:** pílulas por grupo (Push, Pull, Pernas, Core e mobilidade), trilhas com nome de padrão, nó de chefão destacado e visível bloqueado desde o início, selos "Comece aqui" e "Fundamento", variante pendurada no nó principal.
3. **Testar agora:** em skill bloqueada, registrar tentativa e, se passar no critério, conquistar (personal continua validando quando houver). Aviso de consequência nas skills marcadas.
   - **Critério técnico além da contagem:** skill ganha `techCheck` (lista curta de itens de técnica). Com `techCheck`, bater as reps não conquista: a tentativa fica "aguardando confirmação técnica" até os itens serem confirmados um a um (pela pessoa no registro, ou pelo personal, que grava `validatedBy`). Primeira skill com `techCheck`: `muscle-up-limpo`. Vale no Testar agora e no caminho normal.
   - **Elástico conta separado:** o critério lê `assist` da série (`57e5df8`). Degrau sem elástico só aceita série sem `assist`; degrau com elástico aceita a faixa dele. No registro da sessão, no histórico e no detalhe da skill, séries com e sem elástico aparecem distintas (rótulo do elástico na série), nunca somadas no mesmo número.
4. **"Na experiência do João"** no detalhe da skill, com "cada corpo tem seu tempo".
5. **Dia de treino começa pelo degrau:** dia do programa ganha `split` (`push`, `pull`, `legs`). Botão "Começar pelo degrau" põe no topo do dia um bloco ligado à trilha de foco (empurrar-cima no Push, puxar-vertical no Pull, escolha livre em Pernas), resolvido na hora da sessão para o degrau atual: conquistou, o próximo dia já começa pelo exercício seguinte. Core entra no fim do Push e do Pull. No Pull, a série de barra fixa fica sempre.
6. **Exercícios novos no catálogo de exercícios** para os degraus que não existem lá (pike com mãos no alto, pike com elástico, pike com pés elevados, descida de HSPU, HSPU aberto com elástico, balanço na barra, balanço com impulso, transição em pêndulo, descida do muscle up, inclinação maltesa, remadas inclinada/pés elevados/arqueira/um braço, bandeira agarrada e descida, nórdica inversa e variações, flexão deslizante, alongamentos de mobilidade). O elástico de cada série já existe (`57e5df8`) e cobre os degraus com elástico.
7. **Mídia:** `media.loop` aponta para `public/media/skills/<id>.mp4` (loop curto, mudo, leve) servido pelo Hosting; sem loop, cai no mapa muscular atual.
8. **Progresso.** Antes de substituir identificadores já publicados, verifique o impacto nos registros por pessoa em `users/{uid}/skills/progress` e planeje o mapeamento dos IDs atingidos.
9. **Testes obrigatórios com dados fictícios** (seed do emulador, `demo-jotafit`), além dos atuais:
   - mesmo exercício de Pull com uma série com elástico e uma sem: aparecem distintas no registro da sessão, no histórico e no detalhe da skill; a série com elástico não conquista `barra-explosiva` nem `muscle-up`;
   - 3 reps de muscle up sem elástico e sem checklist técnico: `muscle-up-limpo` continua não conquistada (estado "aguardando confirmação técnica"); com o checklist confirmado, conquista;
   - série de HSPU aberto com elástico não conquista `hspu-straddle` (nó 18).
10. **Montagem do HSPU aberto (definida pelo João em 05/12/2026):** o texto de execução e a dica dos nós 15 a 18 descrevem a montagem da §2: estrutura do agachamento, mãos no chão um pouco atrás das duas barras verticais, pés abertos apoiados nas barras, elástico preso na cintura embaixo da barriga (nós 15 a 17) e step para o déficit. Nada fica pendente fora do código para esses nós.

Pronto quando: uma pessoa leiga abre o mapa, entende por onde começar em Push, Pull e Pernas, vê os chefões, testa uma skill que destravou por consequência, e o dia de Push dela começa pelo degrau atual do handstand e muda sozinho quando ela passa de fase.

## 5. Mídia (Athena, aprovado com gasto de crédito)

Na versão publicada do catálogo, o componente usa o loop e o pôster de cada skill que tem mídia. Os sete movimentos de barra reservados à gravação do João seguem com o mapa muscular. A ordem de produção abaixo registra o plano original. [Arquivos de mídia](../public/media/skills/) · [Exibição e fallback](../src/features/skills/MediaSlot.jsx)

Loop curto por movimento (cerca de 110 movimentos únicos, porque vários degraus compartilham o mesmo gesto), a partir dos ids desta árvore. Ordem: primeiro as duas escadinhas do João (HSPU e muscle up, cerca de 30 loops) como piloto que o João valida; depois o resto por grupo.

Storyboard do HSPU aberto (montagem definida pelo João, §2): estrutura do agachamento vista de lado; mãos no chão um pouco atrás da linha das duas barras verticais; subida para a parada com os pés abertos apoiados nas duas barras; elástico preso na cintura, embaixo da barriga (nós 15 a 17, com a espessura do nó: grosso, médio, fino); step aumentando a amplitude, com o **déficit** e a amplitude completa visíveis. O nó 18 é o mesmo quadro sem elástico. Os loops dos nós 15 a 18 entram no piloto. O João grava ele mesmo só se quiser, nos movimentos principais (muscle up, handstand), que viram também conteúdo do @jotav.fit.
