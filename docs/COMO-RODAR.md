# Como rodar o Jota Fit

Guia conferido em 06/12/2026 na base `42c6d0e`. Os comandos locais abaixo foram exercitados na worktree `sprint/f-docs`, com Node 22, Java 21, Firebase CLI 15 e o `node_modules` da árvore principal em symlink. Use a raiz do repositório e ajuste o PATH em cada terminal.

```bash
export PATH=/usr/bin:$PATH
```

## Desenvolvimento com Auth e Firestore emulados

Use o projeto fictício `demo-jotafit`, com as variáveis `VITE_FIREBASE_*` de produção ausentes. O app tem configuração de demonstração própria. Ele conecta aos emuladores quando o Vite está em desenvolvimento e `VITE_USE_EMULATORS=1` está definido. [Inicialização do cliente](../src/lib/firebase.js)

**Nesta worktree**, o pacote de QA fornece `.agent-context/firebase.q.json` e `.agent-context/vite.qa.config.js`. A CLI resolve os caminhos de regras e índices a partir da pasta da configuração. Nela, `firestore.rules` e `firestore.indexes.json` apontam para os arquivos da raiz. Com a interface do emulador desativada, o `websocketPort` do Firestore usa 5120, reservada ao logging quando ativo. O hub usa 5110. A configuração do Vite libera as fontes do `node_modules` compartilhado e direciona o cliente a Auth 9399 e Firestore 8380.

No primeiro terminal, inicie os emuladores e aguarde a indicação de que estão prontos.

```bash
firebase emulators:start --config .agent-context/firebase.q.json --only firestore,auth --project demo-jotafit
```

No segundo terminal, inicie o app e abra `http://127.0.0.1:5779`.

```bash
VITE_USE_EMULATORS=1 npx vite --config .agent-context/vite.qa.config.js --host 127.0.0.1 --port 5779 --strictPort
```

**Num checkout comum**, Auth e Firestore usam as portas fixas **9099 e 8080** em `src/lib/firebase.js`. A configuração versionada `firebase.json` corresponde a essas portas e habilita a interface local em 4000. Para usar os padrões num checkout com dependências locais, omita as duas opções `--config` dos comandos acima e mantenha o projeto de demonstração e a variável do Vite. Os arquivos em `.agent-context/` pertencem ao pacote da worktree. [Portas do emulador](../firebase.json) · [Portas do cliente](../src/lib/firebase.js)

### E2E no navegador

Com Auth, Firestore e Vite ativos, rode o seed e o roteiro na ordem abaixo. O seed limpa **o emulador desta worktree** e cria Ana, João, Rui e Lia. O roteiro Playwright entra pelo link de e-mail do emulador e visita as skills em Chromium. A largura de 390 cobre as 26 com loop e os sete movimentos de barra sem vídeo. A de 1440 repete dois loops e um degrau da barra. Os prints desta execução estão em `.agent-context/scratch/shots/`. O Playwright e o Chromium já estão disponíveis na VPS.

```bash
node .agent-context/scratch/seed.mjs
node .agent-context/scratch/loops.mjs
```

Encerre o Vite e os emuladores com Ctrl+C nos respectivos terminais antes de rodar os testes de regras e migração. Os testes sobem seus próprios processos nas mesmas portas.

## Gates e documentação

Rode os gates com `FIRESTORE_EMULATOR_HOST` ausente do terminal da suíte do app.

```bash
npm run lint
npm test
firebase emulators:exec --config .agent-context/firebase.q.json --only firestore,auth --project demo-jotafit "npx vitest run tests/rules tests/migration"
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

1. **Backup de leitura.** Na VPS, o utilitário Node `/root/.hermes/skills/software-development/jota-fit-product-ops/scripts/jf-backup.mjs` parte das coleções raiz e percorre as subcoleções dos documentos que encontra. Recebe como argumento o caminho de um arquivo novo em `/root/.hermes/backups/jota-fit/`, grava o JSON com permissão final `0600` e informa contagens e os primeiros 16 caracteres do SHA-256. Com o argumento `-`, percorre o banco e imprime apenas o resumo. O original aponta para o projeto de produção. Para a QA foi exercitado o leitor numa cópia ligada ao emulador de demonstração.
2. **Regras antes do Hosting.** Depois do backup, publique as regras e índices aprovados no projeto `jota-fitnessapp` pelo Firebase CLI, com os alvos `firestore:rules,firestore:indexes`. Essa ordem permite que o app novo grave o formato que o servidor já aceita. [Regras](../firestore.rules) · [Índices](../firestore.indexes.json)
3. **Hosting.** O script Bash `scripts/deploy-hosting.sh` carrega a configuração web do ambiente da VPS, compila, executa `check-build` e publica o alvo `hosting` no site `jota-fit`. A URI OAuth autorizada para esse site é `https://jota-fit.web.app/__/auth/handler`. Após a publicação, confira a entrada, a volta do login e a revisão exibida no Perfil depois de tocar em **Atualizar**. [Script de publicação](../scripts/deploy-hosting.sh) · [Destino](../firebase.json) · [Configuração do login](../README.md#login-do-google)
4. **Retorno.** No histórico de versões do site `jota-fit` no Firebase Hosting, selecione a versão anterior. A publicação das regras e índices tem histórico próprio. Confira a compatibilidade com os documentos que o app já gravou antes de voltar as regras. O Vite e os emuladores escrevem no terminal. O Firestore local também registra a execução em `firestore-debug.log`. [Aviso de versão](../src/components/UpdatePrompt.jsx) · [Arquivos locais de log](../.gitignore)

**Caminhos das credenciais na VPS.** A configuração web do build fica em `/root/.hermes/secrets/jota-fit-vite.env`. A conta de serviço administrativa fica em `/root/.hermes/secrets/jota-fit-firebase-admin.json`, caminho indicado por `GOOGLE_APPLICATION_CREDENTIALS` na operação. Os comandos de QA usam dados fictícios. [Configuração usada pelo Hosting](../scripts/deploy-hosting.sh) · [Uso da credencial administrativa](../scripts/set-role.mjs)

## Atalhos do projeto

<!-- docs-gen:inicio scripts -->

| Atalho usado nos gates ou no catálogo | O que o npm executa |
| --- | --- |
| `build` | `vite build` |
| `lint` | `eslint .` |
| `pretest` | `vitest run --dir docs docs/tests/docs-gen.test.js` |
| `test` | `vitest run` |
| `skills` | `node scripts/build-skills.mjs` |

O pacote também declara `dev`, `preview`, `test:rules`, `test:migration`, `icons`. [Definições no pacote](../package.json)

<!-- docs-gen:fim scripts -->
