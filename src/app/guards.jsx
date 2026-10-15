import { Navigate, Outlet, useLocation } from 'react-router'
import { StatusScreen } from '@/components/StatusScreen'
import { useAuth } from '@/features/auth/AuthProvider'
import { errorMessage } from '@/lib/errors'

// Logado + perfil carregado. Sem nome, manda pro /bem-vindo.
export function RequireAuth() {
  const { status, profile, profileStatus, profileError, refetchProfile } = useAuth()
  const location = useLocation()

  if (status === 'loading') return <StatusScreen loading />
  const here = location.pathname + location.search
  // ?next= (e não só state) para o destino sobreviver ao redirect do Google.
  if (status === 'signedOut') {
    return <Navigate to={here === '/' ? '/entrar' : `/entrar?next=${encodeURIComponent(here)}`} replace />
  }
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
  if (!profile.name && location.pathname !== '/bem-vindo') {
    return <Navigate to="/bem-vindo" replace state={{ from: here }} />
  }

  return <Outlet />
}

export function RequirePersonal() {
  const { role } = useAuth()
  if (role !== 'personal') return <Navigate to="/" replace />
  return <Outlet />
}
