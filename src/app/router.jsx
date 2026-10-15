import { createBrowserRouter, Navigate } from 'react-router'
import { AppShell } from '@/app/AppShell'
import { RequireAuth, RequirePersonal } from '@/app/guards'
import { EmailLinkPage } from '@/features/auth/EmailLinkPage'
import { LoginPage } from '@/features/auth/LoginPage'
import { FoodPage } from '@/features/food/FoodPage'
import { InvitePage } from '@/features/invite/InvitePage'
import { ProfilePage } from '@/features/profile/ProfilePage'
import { WelcomePage } from '@/features/profile/WelcomePage'
import { StudentPage } from '@/features/students/StudentPage'
import { StudentsPage } from '@/features/students/StudentsPage'
import { TodayPage } from '@/features/today/TodayPage'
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
          { path: 'comida', element: <FoodPage /> },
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
