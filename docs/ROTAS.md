# Rotas do Jota Fit

Conferidas em 06/12/2026 na base `42c6d0e`. O método GET indica a abertura de uma URL de tela. Ao navegar dentro do app, o React Router também pode trocar de tela sem pedir outro HTML. A tabela vem da hierarquia de `createBrowserRouter`, inclusive das rotas carregadas sob demanda. [Roteador](../src/app/router.jsx) · [Gerador](../scripts/docs-gen.mjs)

A página do convite abre por link público. Para consultar ou aceitar o convite, a pessoa precisa entrar. Nas telas protegidas, quem chegou sem sessão segue para `/entrar`. Um perfil sem nome passa por `/bem-vindo` e uma conta nova segue para `/ficha`. Aluno e personal podem usar as telas do próprio treino. Só o personal entra em `/alunos` e `/alunos/:alunoId`. As regras do Firestore verificam o vínculo para a leitura de dados de outra pessoa. [Guarda de acesso](../src/app/guards.jsx) · [Primeira abertura](../src/lib/intake/model.js) · [Convites](../src/features/invite/InvitePage.jsx) · [Permissões](MODELO-DE-DADOS.md)

A configuração da Vercel reserva os caminhos que começam com `/api/` e redireciona os demais para o Hosting. O curinga do roteador trata caminhos desconhecidos de tela. Para funções em `api/`, o gerador procura as operações `@api` e o acesso `@apiPermission` declarados junto do handler. Uma função sem informação de acesso exige conferência. [Configuração da Vercel](../vercel.json)

<!-- docs-gen:inicio rotas -->

## Telas

| Método | Caminho | Acesso no roteador | Tela ou destino |
| --- | --- | --- | --- |
| GET | `/entrar` | Pública | `LoginPage` |
| GET | `/entrar/link` | Pública | `EmailLinkPage` |
| GET | `/convite/:token` | Pública | `InvitePage` |
| GET | `/bem-vindo` | Aluno ou personal | `WelcomePage` |
| GET | `/ficha` | Aluno ou personal | `IntakePage` |
| GET | `/` | Aluno ou personal | `TodayPage` |
| GET | `/treino` | Aluno ou personal | `TrainingPage` |
| GET | `/treino/biblioteca` | Aluno ou personal | `LibraryPage` |
| GET | `/treino/historico` | Aluno ou personal | `HistoryPage` |
| GET | `/treino/dia/:dayId` | Aluno ou personal | `DayPage` |
| GET | `/treino/exercicio/:exerciseId` | Aluno ou personal | `ExercisePage` |
| GET | `/treino/sessao/:dayId` | Aluno ou personal | `SessionPage` |
| GET | `/treino/sessoes/:sessionId/editar` | Aluno ou personal | `SessionEditPage` |
| GET | `/treino/resumo/:sessionId` | Aluno ou personal | `SummaryPage` |
| GET | `/treino/novo` | Aluno ou personal | `ProgramEditorPage` |
| GET | `/treino/editar/:programId` | Aluno ou personal | `ProgramEditorPage` |
| GET | `/comida` | Aluno ou personal | `FoodPage` |
| GET | `/comida/adicionar` | Aluno ou personal | `AddFoodPage` |
| GET | `/comida/escrever` | Aluno ou personal | `WriteFoodPage` |
| GET | `/comida/metas` | Aluno ou personal | `GoalsPage` |
| GET | `/peso` | Aluno ou personal | `WeightPage` |
| GET | `/suplementos` | Aluno ou personal | `SupplementsPage` |
| GET | `/suplementos/:itemId` | Aluno ou personal | `SupplementPage` |
| GET | `/skills` | Aluno ou personal | `SkillsPage` |
| GET | `/skills/:skillId` | Aluno ou personal | `SkillPage` |
| GET | `/progresso` | Aluno ou personal | `ProgressPage` |
| GET | `/perfil` | Aluno ou personal | `ProfilePage` |
| GET | `/comunidade` | Aluno ou personal | Redireciona para `/comunidade/turma` |
| GET | `/comunidade/turma` | Aluno ou personal | `TurmaPage` |
| GET | `/comunidade/turma/:clubId` | Aluno ou personal | `ClubPage` |
| GET | `/comunidade/turma/:clubId/desafio/:challengeId` | Aluno ou personal | `ChallengePage` |
| GET | `/comunidade/entrar/:token` | Aluno ou personal | `JoinClubPage` |
| GET | `/comunidade/feed` | Aluno ou personal | `FeedPage` |
| GET | `/comunidade/pessoa/:personUid` | Aluno ou personal | `PersonPage` |
| GET | `/comunidade/privacidade` | Aluno ou personal | `PrivacyPage` |
| GET | `/comunidade/conversas` | Aluno ou personal | `ChatListPage` |
| GET | `/comunidade/conversas/:chatId` | Aluno ou personal | `ChatPage` |
| GET | `/planos` | Aluno ou personal | `PlanosPage` |
| GET | `/comida/foto` | Aluno ou personal | `FotoRefeicaoPage` |
| GET | `/alunos` | Personal | `StudentsPage` |
| GET | `/alunos/:alunoId` | Personal | `StudentPage` |
| GET | `/painel` | Aluno ou personal | `ExplorerPanelRoute` |
| GET | `*` | Pública | Redireciona para `/` |

## Vercel e /api/

Nenhum endpoint HTTP implementado em `api/`.

| Origem na Vercel | Destino | Comportamento |
| --- | --- | --- |
| `/((?!api/).*)` | `https://jota-fit.web.app/$1` | Redirecionamento temporário |

<!-- docs-gen:fim rotas -->
