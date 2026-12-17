import { createBrowserRouter, Navigate } from 'react-router'
import { AppShell } from '@/app/AppShell'
import { RequireAuth, RequireExplorerOwner, RequirePersonal } from '@/app/guards'
import { RouteError } from '@/app/RouteError'
import { StatusScreen } from '@/components/StatusScreen'
import { EmailLinkPage } from '@/features/auth/EmailLinkPage'
import { LoginPage } from '@/features/auth/LoginPage'
import { ExplorerPanelRoute } from '@/features/panel/ExplorerPanelRoute'
import { WelcomePage } from '@/features/profile/WelcomePage'
import { TodayPage } from '@/features/today/TodayPage'
import { OpeningQueries as TrainingOpeningQueries, TrainingPage } from '@/features/training/TrainingPage'

// A sessão, a edição e o resumo só carregam quando abertos. O SW guarda as rotas para uso offline.
const lazyPage = (load, name) => async () => {
  const page = await load()
  const route = { Component: page[name] }
  if (page.OpeningQueries) route.handle = { OpeningQueries: page.OpeningQueries }
  return route
}

const DayPage = lazyPage(() => import('@/features/training/DayPage'), 'DayPage')
const SessionPage = lazyPage(() => import('@/features/training/SessionPage'), 'SessionPage')
const SessionEditPage = lazyPage(() => import('@/features/training/SessionPage'), 'SessionEditPage')
const SummaryPage = lazyPage(() => import('@/features/training/SummaryPage'), 'SummaryPage')
const FoodPage = lazyPage(() => import('@/features/food/FoodPage'), 'FoodPage')
const WeightPage = lazyPage(() => import('@/features/food/WeightPage'), 'WeightPage')
const InvitePage = lazyPage(() => import('@/features/invite/InvitePage'), 'InvitePage')
const ProfilePage = lazyPage(() => import('@/features/profile/ProfilePage'), 'ProfilePage')
const ExercisePage = lazyPage(() => import('@/features/training/ExercisePage'), 'ExercisePage')
const HistoryPage = lazyPage(() => import('@/features/training/HistoryPage'), 'HistoryPage')
const LibraryPage = lazyPage(() => import('@/features/training/LibraryPage'), 'LibraryPage')
const IntakePage = lazyPage(() => import('@/features/intake/IntakePage'), 'IntakePage')
const ProgramEditorPage = lazyPage(() => import('@/features/training/ProgramEditorPage'), 'ProgramEditorPage')
const ProgressPage = lazyPage(() => import('@/features/progress/ProgressPage'), 'ProgressPage')
const StudentsPage = lazyPage(() => import('@/features/students/StudentsPage'), 'StudentsPage')
const StudentPage = lazyPage(() => import('@/features/students/StudentPage'), 'StudentPage')
const AddFoodPage = lazyPage(() => import('@/features/food/AddFoodPage'), 'AddFoodPage')
const WriteFoodPage = lazyPage(() => import('@/features/food/WriteFoodPage'), 'WriteFoodPage')
const GoalsPage = lazyPage(() => import('@/features/food/GoalsPage'), 'GoalsPage')
const SupplementsPage = lazyPage(() => import('@/features/supplements/SupplementsPage'), 'SupplementsPage')
const SupplementPage = lazyPage(() => import('@/features/supplements/SupplementPage'), 'SupplementPage')
const SkillsPage = lazyPage(() => import('@/features/skills/SkillsPage'), 'SkillsPage')
const SkillPage = lazyPage(() => import('@/features/skills/SkillPage'), 'SkillPage')

export const router = createBrowserRouter([
  {
    errorElement: <RouteError />,
    hydrateFallbackElement: <StatusScreen loading />,
    children: [
      { path: '/entrar', element: <LoginPage /> },
      { path: '/entrar/link', element: <EmailLinkPage /> },
      { path: '/convite/:token', lazy: InvitePage },
      {
        element: <RequireAuth />,
        children: [
          { path: '/bem-vindo', element: <WelcomePage /> },
          { path: '/ficha', lazy: IntakePage },
          {
            element: <AppShell />,
            children: [
              {
                // Erro numa tela: a tela de erro aparece no lugar dela, com o cabeçalho e a navegação do app.
                errorElement: <RouteError />,
                children: [
                  { index: true, element: <TodayPage /> },
                  { path: 'treino', element: <TrainingPage />, handle: { OpeningQueries: TrainingOpeningQueries } },
                  { path: 'treino/biblioteca', lazy: LibraryPage },
                  { path: 'treino/historico', lazy: HistoryPage },
                  // Telas de foco (empilhadas): sem a navegação em ilha, com a ação principal fixa no pé.
                  { path: 'treino/dia/:dayId', lazy: DayPage, handle: { focused: true } },
                  { path: 'treino/exercicio/:exerciseId', lazy: ExercisePage, handle: { focused: true } },
                  // Sessão: tela imersiva (topo próprio com cronômetro, sem cabeçalho nem navegação do app).
                  { path: 'treino/sessao/:dayId', lazy: SessionPage, handle: { focused: true, immersive: true } },
                  { path: 'treino/sessoes/:sessionId/editar', lazy: SessionEditPage, handle: { focused: true, immersive: true } },
                  { path: 'treino/resumo/:sessionId', lazy: SummaryPage, handle: { focused: true } },
                  { path: 'treino/novo', lazy: ProgramEditorPage, handle: { focused: true } },
                  { path: 'treino/editar/:programId', lazy: ProgramEditorPage, handle: { focused: true } },
                  { path: 'comida', lazy: FoodPage },
                  { path: 'comida/adicionar', lazy: AddFoodPage, handle: { focused: true } },
                  { path: 'comida/escrever', lazy: WriteFoodPage, handle: { focused: true } },
                  { path: 'comida/metas', lazy: GoalsPage, handle: { focused: true } },
                  { path: 'peso', lazy: WeightPage },
                  { path: 'suplementos', lazy: SupplementsPage },
                  { path: 'suplementos/:itemId', lazy: SupplementPage },
                  { path: 'skills', lazy: SkillsPage },
                  { path: 'skills/:skillId', lazy: SkillPage, handle: { focused: true } },
                  { path: 'progresso', lazy: ProgressPage },
                  { path: 'perfil', lazy: ProfilePage },
                  {
                    element: <RequirePersonal />,
                    children: [
                      { path: 'alunos', lazy: StudentsPage },
                      { path: 'alunos/:alunoId', lazy: StudentPage },
                    ],
                  },
                  {
                    element: <RequireExplorerOwner />,
                    children: [
                      { path: 'painel', element: <ExplorerPanelRoute />, handle: { focused: true } },
                    ],
                  },
                ],
              },
            ],
          },
        ],
      },
      { path: '*', element: <Navigate to="/" replace /> },
    ],
  },
])
