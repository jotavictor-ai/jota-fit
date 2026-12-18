import { Link } from 'react-router'
import { useQuery } from '@tanstack/react-query'
import { ChevronRight, Globe, Lock, UsersRound } from 'lucide-react'
import { getMySocialSummary } from '@/lib/social/profileSummary'
import { cn, plural } from '@/lib/utils'

const ROW =
  'flex min-h-14 w-full items-center gap-3 px-5 py-3.5 text-left transition-colors duration-150 ease-out hover:bg-secondary/50 focus-visible:-outline-offset-2'

// Encaixe leve no Perfil: mostra estado na comunidade e pedidos pendentes (ou convite discreto se ainda não entrou).
export function ProfileSocialCard({ uid }) {
  const query = useQuery({
    queryKey: ['social', 'summary', uid],
    queryFn: () => getMySocialSummary(uid),
    enabled: Boolean(uid),
    staleTime: 30_000,
  })

  if (!uid || query.isPending || query.isError) return null

  const { profile, pendingCount } = query.data ?? {}

  if (!profile) {
    return (
      <section aria-labelledby="profile-social-heading" className="mt-8">
        <h2 id="profile-social-heading" className="jf-display mb-4 text-[1.75rem]">
          Comunidade
        </h2>
        <div className="jf-surface overflow-hidden rounded-3xl">
          <Link to="/comunidade/feed" className={ROW}>
            <span className="grid size-9 shrink-0 place-items-center rounded-full bg-secondary text-muted-foreground">
              <UsersRound className="size-[18px]" strokeWidth={2} aria-hidden="true" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block font-semibold">Feed da comunidade</span>
              <span className="block text-[13px] text-muted-foreground">
                Você ainda não entrou. Seu perfil está invisível.
              </span>
            </span>
            <ChevronRight className="size-5 shrink-0 text-muted-foreground" aria-hidden="true" />
          </Link>
        </div>
      </section>
    )
  }

  const isPrivate = profile.private !== false
  const Icon = isPrivate ? Lock : Globe
  const subtitle =
    pendingCount > 0
      ? plural(pendingCount, 'pedido pendente para seguir', 'pedidos pendentes para seguir')
      : 'Gerenciar privacidade, seguidores e bloqueios'

  return (
    <section aria-labelledby="profile-social-heading" className="mt-8">
      <h2 id="profile-social-heading" className="jf-display mb-4 text-[1.75rem]">
        Comunidade
      </h2>
      <div className="jf-surface overflow-hidden rounded-3xl">
        <Link to="/comunidade/privacidade" state={{ from: '/perfil' }} className={ROW}>
          <span className="grid size-9 shrink-0 place-items-center rounded-full bg-secondary text-primary">
            <Icon className="size-[18px]" strokeWidth={2} aria-hidden="true" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block font-semibold">
              {isPrivate ? 'Perfil fechado no feed' : 'Perfil aberto no feed'}
            </span>
            <span className={cn('block text-[13px]', pendingCount > 0 ? 'font-medium text-primary' : 'text-muted-foreground')}>
              {subtitle}
            </span>
          </span>
          {pendingCount > 0 && (
            <span className="jf-num grid min-w-6 place-items-center rounded-full bg-primary px-2 py-0.5 text-xs font-bold text-primary-foreground">
              {pendingCount}
            </span>
          )}
          <ChevronRight className="size-5 shrink-0 text-muted-foreground" aria-hidden="true" />
        </Link>
      </div>
    </section>
  )
}
