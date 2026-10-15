import { Navigate, Outlet, useLocation } from 'react-router'
import { StatusScreen } from '@/components/StatusScreen'
import { useAuth } from '@/features/auth/AuthProvider'
import { errorMessage } from '@/lib/errors'

// Logado + perfil carregado. Sem nome, manda pro /bem-vindo.
export function RequireAuth() {
  const { status, profile, profileStatus, profileError, refetchProfile } = useAuth()
  const location = useLocation()

  if (status === 'loading') return <StatusScreen loading />
  if (status === 'signedOut') return <Navigate to="/entrar" replace state={{ from: location.pathname }} />
  if (profileStatus === 'error') {
    return (
      <StatusScreen
        title="Não deu para abrir seu perfil"
        message={errorMessage(profileError)}
        action="Tentar de novo"
        onAction={() => refetchProfile()}
      />
    )
  }
  if (!profile) return <StatusScreen loading title="Abrindo seu perfil" />
  if (!profile.name && location.pathname !== '/bem-vindo') return <Navigate to="/bem-vindo" replace />

  return <Outlet />
}

export function RequirePersonal() {
  const { role } = useAuth()
  if (role !== 'personal') return <Navigate to="/" replace />
  return <Outlet />
}
