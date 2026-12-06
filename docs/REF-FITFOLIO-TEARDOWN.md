# Teardown do Fitfolio: o que faz o app ser referência e o que o JotaFit pode aprender

> **Histórico da pesquisa da Íris**, salva em 05/12/2026 a partir de `brains/iris-brain-core/entregas/fitfolio-teardown.md`. Em 06/12/2026, base `42c6d0e`, o PRD identifica o que o passe Fitfolio entregou e as propostas que ainda dependem do João. [Entregas do sprint](PRD-JOTA-FIT-APP.md#7-fases-só-construção-e-validação) · [Ideias em espera](PRD-JOTA-FIT-APP.md#ideias-em-espera-decisão-do-joão) · [Auditoria visual de outubro](BENCHMARK-FITFOLIO-FITNESS-ONLINE.md)

Pesquisa feita em 2026-12-05, só com fontes públicas (lojas de aplicativo, site oficial, posts e vídeos do criador e de usuários, análises de terceiros). Nenhum acesso com login ou pagamento foi usado.

Como ler: cada bloco marca **[Fato]** quando a informação vem de uma fonte pública citada, e **[Inferência]** quando é leitura minha a partir das evidências. Onde a fonte pública não alcança, eu digo que é lacuna em vez de chutar.

## 1. Ficha rápida

- **[Fato]** Desenvolvedor: Matheus Vasconcelos Gobbi Fernandes (Matheus Gobbi), empresa FITFOLIO SERVICOS DIGITAIS LTDA, de São Paulo, SP. Fonte: páginas do app na App Store e no Google Play, consultadas em 2026-12-05.
- **[Fato]** Ele largou a faculdade (Universidade Presbiteriana Mackenzie) em 23 de janeiro de 2025 para construir o app sozinho, sem equipe e sem investimento, com ajuda de ferramentas de IA. Fonte: posts do próprio criador no Instagram e no Facebook, 2026-10-27.
- **[Fato]** Nas lojas, o app aparece no iOS desde junho de 2025 e no Android desde outubro de 2025. Fonte: AppBrain, consultado em 2026-12-05.
- **[Fato]** O site oficial exibe "+150 mil downloads" e nota 4,9. Fonte: fitfolio.com.br, consultado em 2026-12-05.
- **[Fato]** Nota no Google Play: 4,8, com 1.590 avaliações. Nota na App Store: 4,6, com 27 avaliações. Fonte: páginas das lojas, consultadas em 2026-12-05.
- **[Fato]** No Google Play, o app já chegou ao posto 71 do ranking de maior faturamento da categoria Saúde e Fitness no Brasil. Fonte: AppBrain, consultado em 2026-12-05.
- **[Fato]** Cadência de atualização altíssima para um dev solo: uma versão nova a cada 4 dias, em média. A versão 1.8.15 saiu em 27 de novembro de 2026. Fonte: AppsHunter (comparativos de out. a nov. de 2026) e App Store.
- **[Fato]** Números que o próprio criador divulgou: 100 mil downloads com 1.343 assinantes ativos, cerca de R$ 40 mil de receita recorrente mensal e perto de R$ 150 mil faturados no total, tudo sem gastar com anúncios (post de 2026-09-14). Em post de 2026-11-10, ele fala em mais de 2.000 assinantes e 150 mil downloads. Em post de 2026-10-27, mostra cerca de R$ 43,8 mil de receita nos 28 dias anteriores.
- **[Fato]** O crescimento veio de conteúdo orgânico no TikTok e no Instagram, com o criador construindo em público. Um vídeo viral em fevereiro de 2026 trouxe mais de 30 mil usuários e 700 assinaturas em um mês, segundo o próprio criador (posts de 2026-09-14 e 2026-03-05).

## 2. Posicionamento

- **[Fato]** O criador define o Fitfolio como "um Strava para quem faz musculação e dieta". Fonte: posts do criador, 2026-01-31 e 2026-10-27.
- **[Fato]** A promessa das lojas é juntar tudo num app só: treino, dieta, progresso e comunidade, para a pessoa não precisar de vários aplicativos. Fonte: descrições na App Store e no Google Play.
- **[Inferência]** O nome ajuda: "folio" é portfólio. Uma análise de branding publicada por @ojohnsoncarvalho (2026-11-05) lê o nome como transformar registros privados de treino e dieta num portfólio fitness público, e resume a estratégia como "ele não anuncia o app, ele é o anúncio", com o fundador trazendo os primeiros usuários e o produto retendo e trazendo os próximos.

## 3. Onboarding

O que dá para afirmar com fonte:

- **[Fato]** O cadastro inclui criação de username e uma tela de código de indicação. Em fevereiro de 2026, vários usuários relataram nos comentários de um post de divulgação que não conseguiam digitar o username nem passar da tela de indicação, e marcaram o criador pedindo ajuda. Fonte: comentários no post de Laura Tuttman (@lauratuttman), Instagram, 2026-02-06.
- **[Fato]** O onboarding tem um componente de conversa. O changelog da versão 1.8.15 (27 de novembro de 2026) anuncia "melhorias no onboarding: chat mais fluido, entrada de horário mais fácil e unidades mais claras em libras e pés". Fonte: App Store.
- **[Fato]** Um review em destaque na App Store elogia justamente o começo: "app excelente, fácil de configurar e atualizar os dados". Fonte: App Store, consultada em 2026-12-05.
- **[Inferência]** O chat de onboarding provavelmente coleta objetivo, dados corporais e rotina para calcular as metas de calorias e montar o ponto de partida da pessoa. É a leitura mais coerente com o changelog e com o plano Pro vender "planos personalizados de treino e alimentação". Não encontrei fonte pública com o passo a passo completo, tela a tela: isso é uma lacuna desta pesquisa.
- **[Inferência]** A primeira ação de valor é registrar algo (treino ou refeição) e ver a recompensa imediata: no vídeo em que o criador apresenta a gamificação (2025-12-10), a interface celebra "Primeiro dia de streak!" e "+50 XP" já no nível 1. O desenho empurra a pessoa para o primeiro registro no primeiro dia.

## 4. Navegação e telas principais

- **[Fato]** Feed inicial: uma home social com posts e estatísticas de treino de quem a pessoa segue. Fonte: vídeo oficial do perfil @fitfolio.app, Instagram, 2026-01-27.
- **[Fato]** Aba de Treinos: fichas organizadas (no vídeo oficial aparecem planos A, B, C e D) e a lista de treinos da semana. Fonte: vídeo oficial de 2026-01-27 e imagem principal do site oficial.
- **[Fato]** Tela do exercício: registro de carga, repetições e timer de descanso entre séries. Fonte: vídeo oficial de 2026-01-27 e descrições das lojas.
- **[Fato]** Aba de Nutrição: refeições do plano, macros do dia, registro de refeição por foto ou por busca de texto. Fonte: site oficial, vídeo oficial e descrições das lojas.
- **[Fato]** Perfil: calendário de check-ins com fotos, contador de streak, histórico de atividades e integrações (Strava e Apple Health). Fonte: site oficial (FAQ e imagens) e descrições das lojas.
- **[Fato]** Clubes: área própria, com clubes como o "Projeto 90 Dias" aparecendo já nos materiais de janeiro de 2026. Fonte: posts do criador e vídeo oficial.
- **[Fato]** Área da equipe: existe um espaço do "FitFolio Team" com chat de suporte dentro do próprio app. Fonte: descrições das lojas.
- **[Fato]** Widget de clube para a tela inicial do celular, lançado na versão 1.8.15: mostra a última postagem do clube e abre direto no toque. Fonte: changelog na App Store, novembro de 2026.

## 5. Treino, registro e progresso

- **[Fato]** Registro completo de treino: montar fichas e registrar exercícios, séries, repetições e cargas, com histórico e timer de descanso. Fonte: descrições das lojas.
- **[Fato]** Ao abrir um exercício, a pessoa consulta as cargas e repetições das sessões anteriores para comparar o desempenho. Fonte: FAQ do site oficial.
- **[Fato]** Dá para importar o histórico de treinos do Hevy via arquivo CSV, salvando os treinos como fichas. Fonte: FAQ do site oficial. É um gesto claro de reduzir o custo de troca de quem já usa outro app.
- **[Fato]** Nutrição: calorias, proteína, carboidrato, gordura e água, com metas ajustáveis e plano de refeições. Fonte: descrições das lojas.
- **[Fato]** Registro de refeição por foto: a IA estima alimentos, calorias e macros a partir da foto, e a pessoa revisa e ajusta as porções antes de salvar. Fonte: descrições das lojas e FAQ do site oficial.
- **[Fato]** Progresso: peso, medidas corporais, histórico de atividades e fotos de progresso. Fonte: descrições das lojas.
- **[Fato]** Cards de conquista personalizáveis para compartilhar fora do app, inclusive com fundo transparente, no estilo dos cards do Strava. Fonte: descrições das lojas e vídeo de Laura Tuttman, 2026-02-06.
- **[Fato]** A biblioteca de treinos foi aprimorada na versão 1.8.5 (setembro de 2026) para facilitar organização e personalização. Fonte: histórico de versões registrado pelo IndieTower.

## 6. Gamificação, retenção e social

- **[Fato]** Sistema de XP e níveis: registrar treinos e refeições rende XP para subir de nível (o vídeo de lançamento da gamificação mostra o nível 1, "Iniciante"), e manter o streak de dias rende XP bônus. O criador cita o Duolingo como inspiração de retenção. Fonte: vídeo do criador, Instagram, 2025-12-10.
- **[Fato]** Streak de dias: conta como dia ativo publicar um post do tipo Treino, Cardio ou Refeição, e o total aparece no perfil. Fonte: FAQ do site oficial.
- **[Fato]** Rede social completa dentro do app: seguir pessoas, postar treinos e refeições, curtir e comentar. Fonte: descrições das lojas e vídeos oficiais.
- **[Fato]** Clubes e desafios: criar e entrar em clubes, participar de desafios em grupo e competir em rankings. Fonte: descrições das lojas.
- **[Fato]** Rankings: ranking entre amigos e ranking por dias ativos. Fonte: post do criador, 2026-01-31.
- **[Fato]** Desafios oficiais do Fitfolio com metas diárias claras: postar treino, postar refeição, foto tirada na hora dentro do app e passos diários vindos do Apple Health, com ranking ao vivo, pódio e prêmios reais. Fonte: descrição na App Store. O vídeo do "Natal Challenge" (2026-11-22) mostra a mecânica em tela: entrar no desafio, postar a foto treinando, a tela de "Dia cumprido", a jornada em calendário e a subida no ranking até o primeiro lugar.
- **[Fato]** O chat de suporte com a equipe dentro do app aproxima o criador do usuário e aparece nos elogios (ver seção 8).
- **[Inferência]** O desenho de retenção combina quatro motores ao mesmo tempo: hábito (streak), progresso visível (XP, níveis e calendário), pressão social boa (clubes, rankings e desafios) e distribuição (cards compartilháveis e posts que viram conteúdo fora do app). Cada motor alimenta o outro: o desafio faz postar, o post alimenta o feed, o feed segura a comunidade, a comunidade renova o desafio.

## 7. Visual e experiência

- **[Fato]** Uma transição animada de elemento compartilhado do app foi celebrada publicamente no X em fevereiro de 2026, citada como exemplo de cuidado com detalhe de produto. Fonte: análise de @ojohnsoncarvalho, 2026-11-05.
- **[Fato]** Os vídeos oficiais mostram interface em modo escuro, limpa, com dados de treino e macros apresentados de forma direta, e o próprio criador destaca o design limpo nas divulgações. Fonte: vídeos do criador e do perfil oficial, jan. a mar. de 2026.
- **[Fato]** Os changelogs mencionam "melhorias visuais" com frequência, dentro da cadência de atualização de cerca de 4 dias. Fonte: App Store e AppsHunter.
- **[Fato]** Pontos de atenção: o app é pesado (cerca de 140 MB no Android e 158 MB no iOS, segundo as lojas) e a versão gratuita exibe anúncios (Google Play marca "contém anúncios").

## 8. Monetização e preços

- **[Fato]** Modelo: download gratuito, com anúncios na versão gratuita e assinatura Pro por compras dentro do app. Fonte: Google Play e App Store.
- **[Fato]** Preços públicos da vitrine americana da App Store, consultados em 2026-12-05: semanal com desconto de US$ 2,59 e semanal cheio de US$ 4,99; mensal com desconto de US$ 9,99 e mensal cheio de US$ 19,99; semestral de US$ 49,99; anual com desconto de US$ 49,99 e anual cheio de US$ 99,99 (incluindo uma oferta "Annual Black Friday" de US$ 99,99). Não encontrei tabela pública oficial em reais; a loja brasileira mostra os valores convertidos só dentro da vitrine local, então o preço em BRL fica como lacuna desta pesquisa.
- **[Fato]** O que o Pro libera, segundo as descrições das lojas: planos personalizados de treino e alimentação, ferramentas de IA, mais recursos de acompanhamento e de insights de progresso, e a opção de salvar e reutilizar treinos e refeições.
- **[Inferência]** A estratégia de monetização, na leitura da análise de branding de @ojohnsoncarvalho (2026-11-05), é proteger o motor de crescimento: os recursos que constroem comunidade (feed, clubes, desafios, rankings) ficam gratuitos, e o que é individual e avançado (planos personalizados e IA) é que vira pago. A receita declarada pelo criador (seção 1) mostra que o desenho sustenta de 1,3 mil a mais de 2 mil assinantes pagantes.

## 9. O que os usuários mais elogiam e mais criticam

Elogios:

- **[Fato]** Review em destaque na App Store: "app excelente, fácil de configurar e atualizar os dados; eficiente para calcular as calorias da minha dieta; o plano pago vale muito a pena; o suporte é excelente". Fonte: App Store, consultada em 2026-12-05.
- **[Fato]** Outros reviews curtos na App Store: "esse é literalmente o melhor app" e "esse app é incrível". Fonte: App Store.
- **[Fato]** No Google Play, review de março de 2026: "melhor aplicativo que eu baixei nos últimos anos". A nota 4,8 com 1.590 avaliações sustenta o sentimento geral. Fonte: Google Play.
- **[Fato]** Entre 84% e 86% das reviews escritas na App Store são positivas, índice bem acima do de concorrentes comparados nas mesmas análises. Fonte: AppsHunter, comparativos de out. a nov. de 2026.
- **[Fato]** Nos comentários do post de Laura Tuttman (2026-02-06), dezenas de usuários dizem que já usam, chamam o app de "perfeito" e dizem que ele mudou a rotina deles. No vídeo de gamificação do criador (2025-12-10), comentaristas dizem que treinariam só para ganhar XP e falam em "zerar o game", sinal de que a camada de jogo conversa com o público.

Críticas:

- **[Fato]** A crítica pública mais concreta e repetida é o bug de cadastro de fevereiro de 2026: usuários travados sem conseguir digitar o username ou passar da tela de código de indicação. Fonte: comentários no post de Laura Tuttman, 2026-02-06. É o atrito de onboarding mais documentado do app.
- **[Fato]** Pedidos de recursos nos mesmos comentários: registro específico para Pilates e dúvidas sobre a versão Android. Fonte: comentários no post de Laura Tuttman, 2026-02-06.
- **[Fato]** A base de avaliações no iOS ainda é pequena (27), então a nota 4,6 da App Store é menos consolidada que a do Android. Fonte: App Store e Google Play.
- **[Inferência]** Não encontrei volume relevante de reclamações públicas sobre preço ou cancelamento nas fontes consultadas. O risco conhecido do modelo é outro: anúncios na versão gratuita e app pesado podem virar atrito conforme a base cresce, mas isso é leitura minha, não reclamação documentada.

## 10. Contexto: para onde o criador está indo

- **[Fato]** Em novembro de 2026, Matheus anunciou o Pumpy, um aplicativo novo e separado, com um mascote kettlebell e um agente de IA que conversa com o usuário, monta treinos rápidos, registra refeições por foto e manda lembretes do tipo "não te vi na academia hoje". Os dois apps compartilham o mesmo backend e a mesma conta: quem tem conta em um entra no outro. Fonte: posts do criador, 2026-11-10 e 2026-11-13.
- **[Inferência]** A direção dele é trocar a interface de formulários por conversa com IA, mantendo a base social e de registro que o Fitfolio construiu. Para o JotaFit, vale observar: o diferencial que ele está perseguindo agora é companhia e cobrança diária, não mais uma tela de registro.

## 11. O que o JotaFit deveria copiar, adaptar ou evitar

### Copiar (prioridade alta)

1. **Gamificação ligada ao registro, desde já.** XP por registrar treino e por registrar refeição, níveis com nome, streak de dias e celebração visual na tela a cada ganho. No JotaFit, isso casa direto com a escadinha de skills que o João já desenhou: avançar um degrau pode ser o evento de maior XP do app.
2. **Primeira ação de valor em menos de um minuto.** Sair do cadastro e já registrar algo, com recompensa visível (XP, streak iniciado, primeiro degrau marcado). O onboarding do Fitfolio tropeçou no cadastro, mas a lógica de recompensa imediata pós cadastro é o que segura o usuário.
3. **Cards compartilháveis de conquista.** Card bonito de treino feito e de skill desbloqueada, com a marca do JotaFit, pensado para stories. É o motor de distribuição orgânica do Fitfolio e combina com o canal que o João já tem no @jotav.fit e com o vídeo de lançamento do app.
4. **Desafios curtos com metas diárias simples e ranking.** Exemplo natural: desafio de 7 dias com uma tarefa diária ligada à escadinha (registrar treino, postar foto, bater um degrau). Meta diária clara, jornada em calendário e pódio no fim, como no Natal Challenge deles.
5. **Proximidade do criador dentro do produto.** Chat ou área da equipe no app e o João aparecendo como a cara do JotaFit, do mesmo jeito que o Gobbi é a cara do Fitfolio. Em nicho de calistenia, autoridade de quem pratica vale mais que qualquer campanha.

### Adaptar (prioridade média)

6. **Onboarding conversacional, mas curto e à prova de trava.** Um chat breve que coleta objetivo, nível atual e dias de treino e já posiciona a pessoa no degrau certo da escadinha de Push, Pull e Legs. Adaptar, não copiar: poucas perguntas, tudo pulável, e nenhum campo capaz de bloquear a entrada (ver item 9).
7. **Social em escala menor no começo.** Em vez da rede social completa de uma vez, começar por ranking entre alunos e seguidores, check-ins públicos e comentários nos desafios. Rede social cheia exige massa crítica e moderação que um time enxuto não sustenta no lançamento.
8. **Registro de refeição por foto com IA.** O JotaFit já tem diário de nutrição com código de barras e macros; a foto com IA é a evolução natural desse módulo, mas depois que o núcleo de skills estiver redondo.
9. **Freemium com a comunidade gratuita.** Núcleo de treino, escadinha e desafios gratuitos para crescer; Pro com planos personalizados, IA e insights avançados de progresso. Como referência de preço, o Fitfolio trabalha na vitrine americana com mensal cheio de US$ 19,99 e anual de US$ 99,99; a faixa em reais do JotaFit deve ser testada com o público do João, não copiada.

### Evitar

10. **Qualquer etapa obrigatória que possa travar o cadastro.** A maior crítica pública ao Fitfolio foi gente presa na tela de username e de código de indicação. Código de indicação, se existir, tem que ser opcional e pulável, e o cadastro precisa funcionar mesmo se algo der errado.
11. **Copiar o escopo inteiro de uma vez.** O Fitfolio chegou ao pacote atual (treino, dieta, social, clubes, desafios, widget) com quase dois anos de atualizações a cada poucos dias. Para o JotaFit, a ordem certa é skills e treino primeiro; social e desafios entram como camada seguinte.
12. **Anúncios de terceiros na versão gratuita, pelo menos por enquanto.** O Fitfolio usa anúncios porque joga o jogo da escala de massa. O JotaFit nasce como produto de nicho e de autoridade; anúncio de terceiro barato pode custar percepção de qualidade. Se precisar monetizar o gratuito, melhor limitar recursos do que poluir a experiência. (Recomendação minha, a partir do posicionamento dos dois produtos.)
13. **Promessa de prazo para skill.** O Fitfolio vende constância, não milagre. O JotaFit já tem essa regra no desenho do João (tempos dele entram como referência, nunca como meta) e o teardown confirma que é o caminho certo: o que retém é streak, XP e progresso visível, não promessa de data.
