# Como rodar o Jota Fit

Guia atualizado em 06/12/2026. Os comandos de emulador, Vite e E2E abaixo foram exercitados nesta worktree com o `node_modules` da árvore principal em symlink. Use a raiz do repositório e ajuste o PATH em cada terminal.

```bash
export PATH=/usr/bin:$PATH
```

## Desenvolvimento com Auth e Firestore emulados

Use o projeto fictício `demo-jotafit`, com as variáveis `VITE_FIREBASE_*` de produção ausentes. O app tem configuração de demonstração própria. Ele conecta aos emuladores quando o Vite está em desenvolvimento e `VITE_USE_EMULATORS=1` está definido. [Inicialização do cliente](../src/lib/firebase.js)

Para o roteiro E2E, `firebase.e2e.json` reserva Auth 9199, Firestore 8180, hub 4410 e websocket 4420. `tests/e2e/vite.config.js` libera as fontes do `node_modules` compartilhado e troca somente no servidor de QA as portas do cliente. A configuração do app fora desse roteiro continua com 9099 e 8080.

No primeiro terminal, inicie os emuladores e aguarde a indicação de que estão prontos.

```bash
START_LOGGING_EMULATOR=false firebase emulators:start --config firebase.e2e.json --only firestore,auth --project demo-jotafit
```

No segundo terminal, inicie o app em `http://127.0.0.1:5879`.

```bash
VITE_USE_EMULATORS=1 npx vite --config tests/e2e/vite.config.js --host 127.0.0.1 --port 5879 --strictPort
```

**Num checkout comum**, Auth e Firestore usam as portas fixas **9099 e 8080** em `src/lib/firebase.js`. A configuração versionada `firebase.json` corresponde a essas portas e habilita a interface local em 4000. Para usar os padrões num checkout com dependências locais, omita as duas opções `--config` dos comandos acima e mantenha o projeto de demonstração e a variável do Vite. Os arquivos em `.agent-context/` pertencem ao pacote da worktree. [Portas do emulador](../firebase.json) · [Portas do cliente](../src/lib/firebase.js)

### E2E no navegador

Com Auth, Firestore e Vite ativos, rode o roteiro abaixo. Ele limpa **somente os emuladores nas portas desta worktree**, cria contas fictícias, entra pelo link de e-mail do Auth emulado e testa a 390 px: login, treino com série concluída, comida do dia, histórico, progresso, gravação offline e sincronização, logout com duas abas (JF-03), contagem de ativos no Perfil e paginação da lista do personal (JF-08). Os 14 prints vão para `.agent-context/prints/`, pasta ignorada pelo Git. O teste de JF-03 injeta uma recusa `failed-precondition` apenas no módulo servido ao navegador para exercitar o aviso e a nova tentativa; o app do repositório não é alterado. O Playwright vem do `node_modules` da Praxis, por caminho absoluto, e o Chrome do sistema está em `/usr/bin/google-chrome`.

```bash
PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH=/usr/bin/google-chrome node --test tests/e2e/jota-fit.spec.mjs
```

Encerre o Vite e os emuladores com Ctrl+C nos respectivos terminais antes de rodar os testes de regras e migração. Os testes sobem seus próprios processos nas mesmas portas.

## Gates e documentação

Rode os gates com `FIRESTORE_EMULATOR_HOST` ausente do terminal da suíte do app.

```bash
npm run lint
npm test
firebase emulators:exec --config firebase.e2e.json --only firestore,auth --project demo-jotafit "npx vitest run tests/rules tests/migration"
npm run build
node scripts/check-build.mjs
```

O `pretest` confere a documentação antes dos testes do app. O comando do emulador roda regras e migração na mesma instância isolada, arquivo por arquivo. A migração usa a fixture versionada, testa simulação, aplicação repetida, desfazer e recálculo. O caso que exige um export externo fica pulado quando `PRAXIS_EXPORT` está ausente. Os atalhos `test:rules` e `test:migration` do pacote usam as portas da configuração padrão. [Seleção das suítes](../vite.config.js) · [Fixture da migração](../tests/migration/praxis-mini.json) · [Testes de migração](../tests/migration/)

O build gera `dist/`, o service worker e o manifesto de módulos. A checagem seguinte mede o JS gzip da entrada e de Hoje, Treino, Skills, Comida e Perfil. Também confere o precache dos catálogos, a exclusão da mídia e as rotas reservadas. Para inspecionar a versão, veja o commit no rodapé do Perfil. [Verificador do build](../scripts/check-build.mjs) · [Limites em bytes](../scripts/orcamento-js.json) · [Identificação da versão](../src/features/profile/ProfilePage.jsx)

O gerador imprime o inventário com `--rotas`, atualiza os blocos do Markdown quando chamado sem argumentos e confere o conteúdo com `--check`. O teste dirigido também exercita as divergências em cópias temporárias.

```bash
node scripts/docs-gen.mjs --rotas
node scripts/docs-gen.mjs
node scripts/docs-gen.mjs --check
npx vitest related --run --dir docs docs/tests/docs-gen.test.js
```

O gerador preserva o texto fora dos marcadores. Se o roteador ganhar uma entrada, o modelo mudar nos stores ou as regras declararem outra permissão, `--check` aponta o documento desatualizado e sai com erro. Confira também a explicação em português ao regenerar. [Gerador](../scripts/docs-gen.mjs) · [Contraprovas isoladas](tests/docs-gen.test.js)

## Mudar o catálogo de skills

Edite a trilha correspondente em `content/skills/*.yaml`. Preserve os IDs publicados que indexam `skills/progress`. Com as referências de exercício já presentes em `public/catalog/exercises.v1.json`, valide o grafo e regenere o catálogo de skills. Se entrar um exercício novo, atualize primeiro o manifesto em `content/exercises/arvore.yaml` e regenere o catálogo de exercícios conforme o guia das trilhas. [Formato e ordem de geração](../content/skills/LEIA-ME.md) · [Manifesto de exercícios](../content/exercises/arvore.yaml)

```bash
npm run skills
npx vitest related --run src/lib/catalog/skills.js
```

O gerador confere IDs, referências de exercício, pré-requisitos, ciclos e XP por dificuldade antes de escrever `public/catalog/skills.v1.json`. Um degrau com `target.assist` também precisa corresponder à regra `matchesSkillBand`. O teste de mídia verifica os arquivos dos 26 loops. Os sete degraus da barra aguardam a gravação do João. [Validador](../src/lib/catalog/skills.js) · [Catálogo e mídia nos testes](../src/lib/skills/build.test.js) · [Regras de critério](../tests/rules/skills-criterio.test.js)

## Backup, publicação e retorno de versão

O Hosting e a prévia exigem `bash scripts/deploy-hosting.sh` e `bash scripts/deploy-previa-explorer.sh`, respectivamente. Antes de carregar a configuração web, ambos executam [os testes obrigatórios](../scripts/check-deploy.sh). O Firebase exige a confirmação dessa execução para o mesmo commit. Para regras e índices, o próprio `predeploy` executa a suíte. Um erro interrompe a publicação. Não publique com mudanças locais durante os testes.

Pré-requisitos: Java 21, Firebase CLI, dependências instaladas e as bases locais de teste. O script define `JF07_ADAPTER` e `PRAXIS_EXPORT` para incluir os casos condicionais. Os dois testes de backfill exigem `/root/.hermes/backups/jota-fit/jf07-base.json` da migração original. Não use outra base nem envie esses arquivos para o Git.

1. **Backup de leitura.** Na VPS, o utilitário Node `/root/.hermes/skills/software-development/jota-fit-product-ops/scripts/jf-backup.mjs` parte das coleções raiz e percorre as subcoleções dos documentos que encontra. Recebe como argumento o caminho de um arquivo novo em `/root/.hermes/backups/jota-fit/`, grava o JSON com permissão final `0600` e informa contagens e os primeiros 16 caracteres do SHA-256. Com o argumento `-`, percorre o banco e imprime apenas o resumo. O original aponta para o projeto de produção. Para a QA foi exercitado o leitor numa cópia ligada ao emulador de demonstração.
2. **Regras antes do Hosting.** Depois do backup, publique as regras e índices aprovados no projeto `jota-fitnessapp` pelo Firebase CLI, com os alvos `firestore:rules,firestore:indexes`. Essa ordem permite que o app novo grave o formato que o servidor já aceita. [Regras](../firestore.rules) · [Índices](../firestore.indexes.json)
3. **Hosting.** O script Bash `scripts/deploy-hosting.sh` carrega a configuração web do ambiente da VPS, compila, executa `check-build` e publica o alvo `hosting` no site `jota-fit`. A URI OAuth autorizada para esse site é `https://jota-fit.web.app/__/auth/handler`. Após a publicação, confira a entrada, a volta do login e a revisão exibida no Perfil depois de tocar em **Atualizar**. [Script de publicação](../scripts/deploy-hosting.sh) · [Destino](../firebase.json) · [Configuração do login](../README.md#login-do-google)
4. **Retorno.** No histórico de versões do site `jota-fit` no Firebase Hosting, selecione a versão anterior. A publicação das regras e índices tem histórico próprio. Confira a compatibilidade com os documentos que o app já gravou antes de voltar as regras. O Vite e os emuladores escrevem no terminal. O Firestore local também registra a execução em `firestore-debug.log`. [Aviso de versão](../src/components/UpdatePrompt.jsx) · [Arquivos locais de log](../.gitignore)

**Caminhos das credenciais na VPS.** A configuração web do build fica em `/root/.hermes/secrets/jota-fit-vite.env`. A conta de serviço administrativa fica em `/root/.hermes/secrets/jota-fit-firebase-admin.json`, caminho indicado por `GOOGLE_APPLICATION_CREDENTIALS` na operação. Os comandos de QA usam dados fictícios. [Configuração usada pelo Hosting](../scripts/deploy-hosting.sh) · [Uso da credencial administrativa](../scripts/set-role.mjs)

## Atalhos do projeto

<!-- docs-gen:inicio scripts -->

| Atalho usado nos gates ou no catálogo | O que o npm executa |
| --- | --- |
| `build` | `vite build && node scripts/build-explorer.mjs` |
| `lint` | `eslint .` |
| `pretest` | `vitest run --dir docs docs/tests/docs-gen.test.js` |
| `test` | `vitest run` |
| `skills` | `node scripts/build-skills.mjs` |

O pacote também declara `dev`, `preview`, `test:rules`, `test:migration`, `icons`. [Definições no pacote](../package.json)

<!-- docs-gen:fim scripts -->
