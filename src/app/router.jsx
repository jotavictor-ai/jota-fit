import { createBrowserRouter, Navigate } from 'react-router'
import { AppShell } from '@/app/AppShell'
import { RequireAuth, RequirePersonal } from '@/app/guards'
import { RouteError } from '@/app/RouteError'
import { StatusScreen } from '@/components/StatusScreen'
import { EmailLinkPage } from '@/features/auth/EmailLinkPage'
import { LoginPage } from '@/features/auth/LoginPage'
import { FoodPage } from '@/features/food/FoodPage'
import { WeightPage } from '@/features/food/WeightPage'
import { InvitePage } from '@/features/invite/InvitePage'
import { ProfilePage } from '@/features/profile/ProfilePage'
import { WelcomePage } from '@/features/profile/WelcomePage'
import { TodayPage } from '@/features/today/TodayPage'
import { DayPage } from '@/features/training/DayPage'
import { ExercisePage } from '@/features/training/ExercisePage'
import { HistoryPage } from '@/features/training/HistoryPage'
import { LibraryPage } from '@/features/training/LibraryPage'
import { SessionEditPage, SessionPage } from '@/features/training/SessionPage'
import { SummaryPage } from '@/features/training/SummaryPage'
import { TrainingPage } from '@/features/training/TrainingPage'

// Telas pesadas que não são a primeira (editor, relatórios, busca de comida com código de barras, metas,
// ficha, painel do personal, lista e histórico dos suplementos, mapa e página das skills) vêm em arquivo
// próprio, carregado na hora de abrir: o Hoje abre com menos JavaScript. O service worker guarda todos os
// arquivos, então abrem sem internet também. O treino do dia (sessão, resumo) e o check dos suplementos no Hoje
// ficam no arquivo principal de propósito: é o que a academia sem sinal não pode esperar.
const lazyPage = (load, name) => async () => ({ Component: (await load())[name] })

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
      { path: '/convite/:token', element: <InvitePage /> },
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
                  { path: 'treino', element: <TrainingPage /> },
                  { path: 'treino/biblioteca', element: <LibraryPage /> },
                  { path: 'treino/historico', element: <HistoryPage /> },
                  // Telas de foco (empilhadas): sem a navegação em ilha, com a ação principal fixa no pé.
                  { path: 'treino/dia/:dayId', element: <DayPage />, handle: { focused: true } },
                  { path: 'treino/exercicio/:exerciseId', element: <ExercisePage />, handle: { focused: true } },
                  // Sessão: tela imersiva (topo próprio com cronômetro, sem cabeçalho nem navegação do app).
                  { path: 'treino/sessao/:dayId', element: <SessionPage />, handle: { focused: true, immersive: true } },
                  { path: 'treino/sessoes/:sessionId/editar', element: <SessionEditPage />, handle: { focused: true, immersive: true } },
                  { path: 'treino/resumo/:sessionId', element: <SummaryPage />, handle: { focused: true } },
                  { path: 'treino/novo', lazy: ProgramEditorPage, handle: { focused: true } },
                  { path: 'treino/editar/:programId', lazy: ProgramEditorPage, handle: { focused: true } },
                  { path: 'comida', element: <FoodPage /> },
                  { path: 'comida/adicionar', lazy: AddFoodPage, handle: { focused: true } },
                  { path: 'comida/escrever', lazy: WriteFoodPage, handle: { focused: true } },
                  { path: 'comida/metas', lazy: GoalsPage, handle: { focused: true } },
                  { path: 'peso', element: <WeightPage /> },
                  { path: 'suplementos', lazy: SupplementsPage },
                  { path: 'suplementos/:itemId', lazy: SupplementPage },
                  { path: 'skills', lazy: SkillsPage },
                  { path: 'skills/:skillId', lazy: SkillPage, handle: { focused: true } },
                  { path: 'progresso', lazy: ProgressPage },
                  { path: 'perfil', element: <ProfilePage /> },
                  {
                    element: <RequirePersonal />,
                    children: [
                      { path: 'alunos', lazy: StudentsPage },
                      { path: 'alunos/:alunoId', lazy: StudentPage },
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
