# Referência: PushOn (Michael Smith) + checkout Playbook

Salvo em 31/10/2026 a pedido do João, "pra futuramente". Não entra no PRD agora. Serve para quando o Jota Fit tiver página pública de venda/entrada e plano pago.

Fontes: https://pushon.app/ (página de vendas) e https://my.playbookapp.io/michael-smith/checkout (print em `.agent-context/refs/pushon-playbook/checkout-playbook.jpg`, fora do git, terceiros).

## O que é
O pushon.app é vitrine e funil do treinador Michael Smith, feito no template premium da plataforma **Playbook** (white-label: "Powered by Playbook"). Não mostra o app por dentro. O que vale é a estrutura de venda e o checkout.

## Página de vendas (ordem das seções)
1. Capa preta/branca, nome grande, "TRAINING with…", um único CTA ("Unlock your Free Trial").
2. Vídeo curto "Where to start?" (2:31) explicando o método antes do preço.
3. Transformações de alunos em grade (10 fotos).
4. Perks: programas para qualquer nível, treino novo toda semana (domingo), treinos de 45/60/90 min, guia de nutrição por macros, comunidade, chat direto com o treinador.
5. Programas exclusivos em blocos alternados: mockup do app + foto + 3 bullets + CTA repetido (Upper/Lower, Push/Pull, Collection 45).
6. Nutrition Guide: plano personalizado, lista de compras, receitas café/almoço/jantar.
7. Fecho emocional ("Find your reason to push on"), redes sociais, newsletter.
8. FAQ que derruba objeção: preço, iniciante, equipamento, academia.

## Checkout (melhor parte)
- Duas etapas na mesma tela: **1 Select Plan** e **2 Join App**.
- Anual já marcado: US$99,99/ano, equivalente US$8,33/mês com US$14,99 riscado; faixa "Save 44% with annual"; mensal US$14,99.
- Miniaturas do que está incluso (Start Here, Weekly, The Cut, The Bulk).
- 7 dias grátis; texto de confiança: "No payment required today, cancel anytime" e "$0.00 for 7 days; converts to…".
- Nota 4.9/5 (32 mil avaliações) ao lado do treinador; Google Pay + cartão; campo de cupom.
- E-mail digitado duas vezes ("use this email when signing into the app").

## Como encaixa no Jota Fit
- **Start Here**: ponto de partida óbvio para aluno novo (ex.: "Começa por aqui: calistenia do zero"), ligando com a árvore de skills.
- **Programas com capa própria**, como produto nomeado.
- **Diferencial**: ele vende físico em academia; nós vendemos força + estética via calistenia ("Por que só parecer forte, se você pode ser?").
- Treino + comida no mesmo app (aqui ele separa nutrição como produto).
- Equivalente mensal + preço riscado + trial sem cobrança hoje, se um dia houver plano pago.

## Não copiar
- Logos de imprensa (Vogue, GQ etc.): não temos, fingir queima confiança.
- Cobrança em dólar com cartão no trial: público é brasileiro, Pix.
- Estética genérica de fitness gringo: manter preto e ouro, sem virar Playbook.
- Fotos, textos e assets dele são de terceiros.

## Gatilho para retomar
Quando houver decisão de página pública de venda ou plano pago. Aí abrir também o app de demo do Playbook (tela de treino, exercício, séries) para complementar o `BENCHMARK-FITFOLIO-FITNESS-ONLINE.md`. Gasto, trial real e cadastro com e-mail do João só com OK dele.

## Anexo: padrões de movimento (Arc UI "Live checkout")

Fonte: post de @eliakuratli (30/10/2026, https://x.com/eliakuratli/status/2116099810055086507) e https://uiarc.dev/components/blocks/checkout-live. O código é do plano **Arc Pro (pago)**; não comprar. O preview e a documentação são públicos, e o efeito se reproduz com React + Tailwind + shadcn + lib Motion. O vídeo do post não foi visto (X bloqueou o navegador); o que vale aqui vem do texto do post e da doc.

Padrões a replicar na fase de polimento:
- **Número rolando dígito por dígito** (spring), animando só os dígitos que mudaram. Usos: XP, séries, repetições, calorias e macros do dia, peso.
- **Resumo que recalcula ao vivo** enquanto a pessoa edita (ex.: totais do dia ao marcar refeição, volume do treino ao fechar série).
- **Destaque compartilhado que desliza** entre opções (anel do plano, pílula mensal/anual). Usos: menu inferior (Hoje, Treino, Skills, Nutrição, Perfil), abas Alimentação/Suplementos e remédios, seletor de dia.
- **Linhas que abrem/fecham com altura animada** (smooth spring) em vez de aparecer de uma vez.
- **Sucesso que vira recibo**: o formulário some, o resumo desliza pro centro e se desdobra. Uso: tela de fim de treino (resumo da sessão) e skill conquistada.
- **Acessibilidade**: valor completo em texto oculto para leitor de tela (não ler dígito solto), foco movido ao título do resultado, e `prefers-reduced-motion` troca deslocamento por mudança instantânea.
- **Responsivo**: duas colunas com resumo fixo em tela larga; em celular o resumo sobe e vira total recolhível.

Regra: movimento é acabamento. Entra depois do conteúdo e do fluxo estarem certos, sem gasto e sem dependência paga.
