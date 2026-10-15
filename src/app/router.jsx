import { createBrowserRouter, Navigate } from 'react-router'
import { AppShell } from '@/app/AppShell'
import { RequireAuth, RequirePersonal } from '@/app/guards'
import { EmailLinkPage } from '@/features/auth/EmailLinkPage'
import { LoginPage } from '@/features/auth/LoginPage'
import { AddFoodPage } from '@/features/food/AddFoodPage'
import { FoodPage } from '@/features/food/FoodPage'
import { GoalsPage } from '@/features/food/GoalsPage'
import { WeightPage } from '@/features/food/WeightPage'
import { WriteFoodPage } from '@/features/food/WriteFoodPage'
import { InvitePage } from '@/features/invite/InvitePage'
import { ProgressPage } from '@/features/progress/ProgressPage'
import { ProfilePage } from '@/features/profile/ProfilePage'
import { WelcomePage } from '@/features/profile/WelcomePage'
import { StudentPage } from '@/features/students/StudentPage'
import { StudentsPage } from '@/features/students/StudentsPage'
import { TodayPage } from '@/features/today/TodayPage'
import { DayPage } from '@/features/training/DayPage'
import { ExercisePage } from '@/features/training/ExercisePage'
import { HistoryPage } from '@/features/training/HistoryPage'
import { LibraryPage } from '@/features/training/LibraryPage'
import { ProgramEditorPage } from '@/features/training/ProgramEditorPage'
import { SessionEditPage, SessionPage } from '@/features/training/SessionPage'
import { SummaryPage } from '@/features/training/SummaryPage'
import { TrainingPage } from '@/features/training/TrainingPage'

export const router = createBrowserRouter([
  { path: '/entrar', element: <LoginPage /> },
  { path: '/entrar/link', element: <EmailLinkPage /> },
  { path: '/convite/:token', element: <InvitePage /> },
  {
    element: <RequireAuth />,
    children: [
      { path: '/bem-vindo', element: <WelcomePage /> },
      {
        element: <AppShell />,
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
          { path: 'treino/novo', element: <ProgramEditorPage />, handle: { focused: true } },
          { path: 'treino/editar/:programId', element: <ProgramEditorPage />, handle: { focused: true } },
          { path: 'comida', element: <FoodPage /> },
          { path: 'comida/adicionar', element: <AddFoodPage />, handle: { focused: true } },
          { path: 'comida/escrever', element: <WriteFoodPage />, handle: { focused: true } },
          { path: 'comida/metas', element: <GoalsPage />, handle: { focused: true } },
          { path: 'peso', element: <WeightPage /> },
          { path: 'progresso', element: <ProgressPage /> },
          { path: 'perfil', element: <ProfilePage /> },
          {
            element: <RequirePersonal />,
            children: [
              { path: 'alunos', element: <StudentsPage /> },
              { path: 'alunos/:alunoId', element: <StudentPage /> },
            ],
          },
        ],
      },
    ],
  },
  { path: '*', element: <Navigate to="/" replace /> },
])
