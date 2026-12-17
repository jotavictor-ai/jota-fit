import { Navigate, Outlet, useLocation, useMatches } from 'react-router'
import { StatusScreen } from '@/components/StatusScreen'
import { AppOpening } from '@/components/AppOpening'
import { useAuth } from '@/features/auth/AuthProvider'
import { errorMessage } from '@/lib/errors'
import { isExplorerOwner } from '@/lib/explorer/owner'
import { entryRedirect } from '@/lib/intake/model'
import { safeNext } from '@/lib/invite-model'

// Logado + perfil carregado. Sem nome, manda pro /bem-vindo; conta nova, depois do nome, para a ficha (uma vez).
// Quem já tinha conta nunca é levado: o Hoje mostra o card para completar.
export function RequireAuth() {
  const { status, user, profile, profileStatus, profileError, refetchProfile } = useAuth()
  const location = useLocation()
  const OpeningQueries = useMatches().at(-1)?.handle?.OpeningQueries

  if (status === 'loading') return <AppOpening />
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
  if (!profile) {
    // A rota pode iniciar a leitura da própria conta enquanto aguarda o perfil para aparecer.
    return <><AppOpening profile />{OpeningQueries && <OpeningQueries uid={user.uid} />}</>
  }
  const redirect = entryRedirect(profile, location.pathname)
  if (redirect) {
    const next = safeNext(here)
    const target = next && next !== '/' ? `${redirect}?next=${encodeURIComponent(next)}` : redirect
    return <Navigate to={target} replace state={{ from: here }} />
  }

  return <Outlet />
}

export function RequirePersonal() {
  const { role } = useAuth()
  if (role !== 'personal') return <Navigate to="/" replace />
  return <Outlet />
}

export function RequireExplorerOwner() {
  const { user } = useAuth()
  if (!isExplorerOwner(user)) return <Navigate to="/" replace />
  return <Outlet />
}
