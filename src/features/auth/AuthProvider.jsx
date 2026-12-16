import { createContext, useContext, useEffect, useMemo, useState } from 'react'
import { onIdTokenChanged } from 'firebase/auth'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { auth } from '@/lib/firebase'
import { useExplorerSync } from '@/lib/explorer/queries'
import { ensureProfile } from '@/lib/profile'
import { resolveRole } from '@/lib/profile-model'
import { markStartup } from '@/lib/startup-performance'

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const queryClient = useQueryClient()
  const [state, setState] = useState({ status: 'loading', user: null, claimRole: null })

  useEffect(() => {
    // onIdTokenChanged cobre login, logout e renovação do token (claim nova de papel).
    return onIdTokenChanged(auth, async (user) => {
      if (!user) {
        markStartup('auth-known')
        setState({ status: 'signedOut', user: null, claimRole: null })
        return
      }
      let claimRole = null
      try {
        const token = await user.getIdTokenResult()
        claimRole = token.claims.role ?? null
      } catch {
        // offline: segue sem a claim, o documento do perfil cobre a exibição
      }
      markStartup('auth-known')
      setState({ status: 'signedIn', user, claimRole })
    })
  }, [])

  const profileQuery = useQuery({
    queryKey: ['profile', state.user?.uid],
    queryFn: () => ensureProfile(state.user, (fresh, uid, cached) => {
      if (auth.currentUser?.uid !== uid) return
      queryClient.setQueryData(['profile', uid], (current) => (current === cached ? fresh : current))
    }),
    enabled: state.status === 'signedIn',
    staleTime: Infinity,
    retry: 1,
  })

  useExplorerSync(state.user, profileQuery.data)

  const value = useMemo(
    () => ({
      status: state.status,
      user: state.user,
      profile: profileQuery.data ?? null,
      profileStatus: profileQuery.status,
      profileError: profileQuery.error,
      refetchProfile: profileQuery.refetch,
      role: resolveRole(state.claimRole, profileQuery.data?.role),
    }),
    [state, profileQuery.data, profileQuery.status, profileQuery.error, profileQuery.refetch],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth precisa estar dentro de <AuthProvider>')
  return ctx
}
