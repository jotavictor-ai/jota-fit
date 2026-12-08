# Jotinha: companheiro animado de treino (função futura, só registro)

Registrado em 2026-12-08 (Íris, a pedido do João). Origem: teaser no X de app com mascote que treina junto; avaliação em `brains/iris-brain-core/entregas/cartao-jotinha-companheiro-treino-2026-12-08.md`.

**TRAVA:** não entra em desenvolvimento, sprint nem backlog ativo até o personagem ser validado no conteúdo do @jotav.fit (design e estreia pela Athena) com aprovação do João. Nada é construído agora; a estrutura atual (migração da Opção A) não muda.

## Onde encaixa
- **Descanso entre séries:** o timer já existe (`src/features/training/session/RestOverlay`, `alarm.js`, descanso por timestamp). O Jotinha vira o visual do overlay (respira junto, segura a contagem). Só intervalo e resumo; durante a série ninguém olha a tela.
- **Reações:** streak (`trainingDayStreak`, `TrainingStreak.jsx`), conquista de degrau (`conquestFeedback`) e recorde. Os eventos já existem; falta só um consumidor visual.
- **Evolução:** estágios amarrados ao nível/degrau da escadinha (`SkillLevel`, XP, trilhas da árvore v2). Mapeamento estágio→nível é decisão de produto, a definir com o design.

## Asset e o que pede do app
- Formato natural: loops curtos entregues pela Athena, no mesmo contrato dos loops de skills: `public/media/skills/<id>.mp4` + pôster, `MediaSlot`, fora do precache do SW.
- Pedidos da estrutura: (1) pasta própria `public/media/jotinha/<estado>-<estagio>.mp4|webm` e componente `JotinhaSlot` irmão do `MediaSlot`; (2) offline: o Jotinha aparece no descanso, onde pode faltar sinal, então os loops mínimos precisam entrar no precache (hoje `globIgnores: media/**`), com estouro do gate de `check-build.mjs`; (3) CSP já permite `media-src 'self' blob:`; (4) estado do estágio derivado do XP já gravado, sem campo novo obrigatório; (5) fallback sem arquivo (como o mapa muscular nas skills).
- Preferir WebM/MP4 com alfa ou Lottie/sprite leve; vídeo com fundo opaco combina mal com overlay. Definir com a Athena antes de ela produzir.

## Fatores que mais pesam no esforço
1. **Volume de animações:** estados x estágios de evolução (ex. 4 estados x 3 estágios = 12 loops). É o maior custo e é da Athena, não do código.
2. **Offline e orçamento de peso:** loops no precache contra o teto de `orcamento-js.json`/gate de build; decidir tamanho e formato.
3. **Formato com transparência** e desempenho em iPhone (autoplay, bateria, `prefers-reduced-motion`).
4. **Regras de evolução e reações:** mapeamento nível→estágio, gatilhos e não irritar (frequência, opção de desligar).
5. **Atrito no fluxo do treino:** não atrasar registro de série; Jotinha nunca bloqueia a UI.
6. **Escopo creep** e concorrência com o lançamento (casado com o tutorial de muscle up).
Código em si é pequeno (um slot, um mapa de estados, um hook de eventos); o peso é asset e decisão de produto.
