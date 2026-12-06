# Jota Fit

Documentação conferida em 06/12/2026 na base `42c6d0e`.

O Jota Fit é um app de calistenia para qualquer pessoa que treina, com ou sem personal. No **Hoje**, a pessoa vê o treino do dia. Em **Treino**, monta o programa, registra séries e consulta o histórico. Em **Skills**, acompanha a própria progressão em 130 degraus de dez trilhas. Em **Nutrição**, registra alimentação, água, suplementos e remédios. O personal também tem a aba **Alunos** para convidar, montar programas e acompanhar quem aceitou o vínculo. [Navegação](src/app/AppShell.jsx) · [Mapa de skills](src/features/skills/SkillsPage.jsx) · [Painel de alunos](src/features/students/StudentsPage.jsx)

O app abre em `jota-fit.web.app` e pode ser instalado. Depois do primeiro carregamento do PWA, o catálogo fica disponível sem internet. Em **Perfil > Seus dados**, a pessoa pode baixar os dados da conta em JSON e quatro planilhas CSV. A exportação exige conexão. [Arquitetura e funcionamento offline](docs/ARQUITETURA.md) · [Exportação no Perfil](src/features/profile/DataExportCard.jsx)

## Rodar localmente

Nesta worktree, `node_modules` já aponta para as dependências da árvore principal. Abra dois terminais na raiz, com `export PATH=/usr/bin:$PATH` em ambos. Suba primeiro os emuladores de teste e depois o Vite. A configuração de QA e as instruções para um checkout comum estão no [guia de execução](docs/COMO-RODAR.md).

```bash
firebase emulators:start --config .agent-context/firebase.q.json --only firestore,auth --project demo-jotafit
```

```bash
VITE_USE_EMULATORS=1 npx vite --config .agent-context/vite.qa.config.js --host 127.0.0.1 --port 5779 --strictPort
```

Abra `http://127.0.0.1:5779`. O login por link de e-mail pode ser exercitado inteiramente no emulador. Encerre os dois processos com Ctrl+C ao terminar.

## Documentação de manutenção

| Para quê | Onde consultar |
| --- | --- |
| Entender Hosting, Auth, Firestore, catálogos, cache, instalação, exportação e orçamento de JS | [Arquitetura](docs/ARQUITETURA.md) |
| Ver o método, o caminho e o acesso de cada tela e a reserva de `/api/` na Vercel | [Rotas](docs/ROTAS.md) |
| Saber quem lê e grava cada documento, como o progresso é validado e quais IDs pertencem à migração | [Modelo de dados](docs/MODELO-DE-DADOS.md) |
| Rodar testes e E2E, editar skills, conferir o build, fazer backup e publicar | [Como rodar](docs/COMO-RODAR.md) |
| Consultar as entregas com seus commits e as propostas que dependem do João | [Fases do produto](docs/PRD-JOTA-FIT-APP.md#7-fases-só-construção-e-validação) |
| Consultar a sequência decidida pelo João e os critérios que o app usa | [Desenho da árvore v2](docs/ARVORE-SKILLS-V2.md) · [Fonte do catálogo](content/skills/LEIA-ME.md) |

## Login do Google

No site `jota-fit.web.app`, o app usa o próprio host como `authDomain`. O cliente OAuth do Google precisa autorizar `https://jota-fit.web.app/__/auth/handler`. O celular e o PWA instalado usam redirecionamento. No computador o app tenta abrir uma janela e usa redirecionamento se o navegador bloquear. O login por link de e-mail também está disponível. [Escolha do domínio e do método](src/lib/auth-flow.js) · [Ações de login](src/features/auth/actions.js)
