# Arquitetura do Jota Fit

Conferida em 06/12/2026 na base `42c6d0e`.

## Do navegador aos dados

O Vite compila o PWA em React, Tailwind e componentes shadcn em `dist/`. O Firebase Hosting serve essa pasta no site `jota-fit` e encaminha as rotas de tela para `index.html`. A Vercel redireciona as páginas para `jota-fit.web.app`, preserva o caminho e reserva `/api/`. Esta revisão tem zero handlers nessa pasta e não usa Cloud Functions. A Praxis abre o app por link. [Build](../vite.config.js) · [Hosting](../firebase.json) · [Vercel](../vercel.json) · [Inventário de rotas](ROTAS.md)

O Firebase Auth aceita link por e-mail e Google. No site `jota-fit.web.app`, esse também é o `authDomain`. Assim, o retorno do Google em `/__/auth/handler` usa o mesmo domínio no iPhone. O app usa redirecionamento no celular e no modo instalado. No computador, tenta popup e pode recorrer a redirecionamento. [Ações de autenticação](../src/features/auth/actions.js) · [Escolha do domínio e do fluxo](../src/lib/auth-flow.js)

Depois da autenticação, `RequireAuth` aguarda o perfil e aplica a regra de primeira abertura. Nesse intervalo a rota já pode consultar a própria conta pelo UID autenticado. Treino inicia a leitura do programa, Skills lê catálogo e progresso, e Comida lê o dia selecionado. TanStack Query compartilha o resultado com a tela que abre em seguida. As rotas mais pesadas, entre elas sessão, edição, relatórios e Perfil, carregam seus módulos sob demanda. `RequirePersonal` limita as telas de alunos. [Guardas](../src/app/guards.jsx) · [Roteador](../src/app/router.jsx) · [Treino](../src/features/training/TrainingPage.jsx) · [Skills](../src/features/skills/SkillsPage.jsx) · [Comida](../src/features/food/FoodPage.jsx)

O cliente usa o Firestore Standard, banco `(default)` em `southamerica-east1`, com cache persistente em IndexedDB compartilhado entre abas. Os stores de cada área leem e gravam diretamente pelo SDK. Ao fechar uma sessão, o app atualiza os resultados usados no histórico e os agregados de treino. As regras verificam o dono, a claim de personal e os participantes do vínculo ativo. Regras e migração têm testes contra o emulador. [Configuração do banco](../firebase.json) · [Registro da edição do banco](PRD-JOTA-FIT-APP.md#31-estado-da-infraestrutura-feito-em-2026-10-14) · [Cliente](../src/lib/firebase.js) · [Serviço de treino](../src/lib/training/service.js) · [Modelo e permissões](MODELO-DE-DADOS.md)

## Catálogo e mídia sem conexão

O Hosting entrega três catálogos em `public/catalog/`. O de exercícios tem 1.444 itens e o de alimentos tem 63. O de skills vem dos YAMLs de `content/skills/`, tem versão interna 2 e conserva o nome `skills.v1.json`. Seus 130 degraus formam dez trilhas. Ordem, critérios e referências à mídia vêm do catálogo. Tentativas e validações vêm do progresso da conta. [Catálogos](../public/catalog/) · [Gerador de skills](../scripts/build-skills.mjs) · [Progresso](../src/lib/skills/store.js)

Após a instalação do service worker, o precache inclui o app, os módulos de tela, as fontes e os três JSONs. A biblioteca, a ficha de exercício, o mapa, o detalhe da skill e a busca de alimentos conseguem mostrar o catálogo offline. Se o progresso da conta ainda não existe no aparelho, o mapa informa que ele aparecerá quando a conexão voltar. [Precache](../vite.config.js) · [Listas offline](../src/lib/offline-lists.test.js) · [Mapa](../src/features/skills/SkillsPage.jsx)

Há 26 pares MP4/JPG em `public/media/skills/`. Com rede, o vídeo carrega ao entrar na área visível. Quem prefere movimento reduzido vê o pôster. O service worker exclui `media/` do precache e guarda sob demanda apenas imagens de pôster da própria origem com resposta 200, até 26 por 30 dias, com `CacheFirst`. Offline, a skill pode mostrar o pôster já visto e o mapa muscular. Os sete degraus da barra reservados à gravação do João usam o mapa muscular. Nenhum MP4 entra nos caches do service worker. [Mídia](../public/media/skills/) · [MediaSlot](../src/features/skills/MediaSlot.jsx) · [Detalhe da skill](../src/features/skills/SkillPage.jsx) · [Política de cache](../vite.config.js)

## Instalação, atualização e cabeçalhos

O app pode oferecer instalação depois de marcar uma série como feita, registrar uma tentativa de skill ou lançar um alimento. Se o navegador fornecer `beforeinstallprompt`, o botão usa a instalação nativa. No iPhone, a folha orienta a adicionar o app à Tela de Início pelo Safari. A dispensa vale por 14 dias no aparelho. O Perfil também dá acesso às instruções. [Condições da oferta](../src/lib/pwa-install.js) · [Eventos e preferência](../src/features/profile/install.js) · [Oferta](../src/features/profile/InstallOffer.jsx) · [Instruções](../src/features/profile/InstallSheet.jsx)

O Workbox usa `registerType: 'prompt'`. O app procura versão nova a cada hora e ao voltar à aba visível. Ao tocar em **Atualizar**, a pessoa ativa o novo worker e a página recarrega. A lista de exclusão das navegações deixa `/__/` e `/api/` seguirem para a rede. No Hosting, HTML de entrada e manifesto pedem revalidação, `sw.js` tem idade máxima zero e os assets com hash têm cache imutável por um ano. [Aviso de atualização](../src/components/UpdatePrompt.jsx) · [Exclusões de navegação](../src/lib/pwa-routes.js) · [Cabeçalhos de cache](../firebase.json)

Nas páginas do app, o Hosting envia `X-Content-Type-Options: nosniff` e `Referrer-Policy: strict-origin`. A `Permissions-Policy` permite câmera na própria origem e desabilita microfone e geolocalização. A CSP impede incorporação em frames e objetos, limita a base à própria origem e restringe atributos de script, fontes, mídia, workers e manifesto. Os auxiliares do Firebase e `/api/` ficam fora dessa política de páginas. [Configuração](../firebase.json) · [Testes dos cabeçalhos](../tests/hosting.test.js)

## Orçamento de JavaScript

Depois do build, `scripts/check-build.mjs` percorre o manifesto de `dist/.vite/`. Para a entrada e para cada uma das cinco abas, soma os bytes gzip de cada arquivo JS uma vez, seguindo os imports estáticos dos módulos usados naquela abertura. Se uma soma passar do limite ou um módulo esperado faltar, o comando falha e o script de publicação para. A checagem também exige `index.html` e os três catálogos no precache e verifica a exclusão de mídia e das rotas reservadas. [Medição](../scripts/check-build.mjs) · [Limites por aba](../scripts/orcamento-js.json) · [Publicação](../scripts/deploy-hosting.sh)

## Exportação da conta

Em **Perfil > Seus dados**, o app espera as gravações pendentes e lê do servidor o perfil, 15 subcoleções conhecidas, `skills/progress`, os vínculos dos quais a pessoa participa e os convites que ela criou. As consultas paginam por ID em lotes de 100. Falta de rede, resposta apenas do cache ou mudança de conta interrompe a leitura. Os arquivos só aparecem quando todas as origens terminam. [Leitura e paginação](../src/lib/exportacao/leitura.js) · [Card do Perfil](../src/features/profile/DataExportCard.jsx)

O navegador gera um JSON de formato 1 com contagens e datas normalizadas e quatro CSVs em UTF-8 com BOM, de séries, alimentação, peso e skills. As planilhas escapam vírgulas, aspas e quebras de linha e protegem campos de texto que uma planilha poderia interpretar como fórmula. O JSON omite o ID que abre o convite e o campo `inviteToken` do vínculo. A pessoa baixa os arquivos ou os compartilha quando o navegador oferece esse recurso. Data e tamanho da última exportação ficam no aparelho, por conta. [Montagem do JSON](../src/lib/exportacao/montagem.js) · [Planilhas](../src/lib/exportacao/planilhas.js) · [Arquivos e resumo local](../src/lib/exportacao/arquivos.js)
