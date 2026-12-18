import { NavLink } from 'react-router'
import { cn } from '@/lib/utils'

// Abas da Comunidade: Turma (clube, ranking e desafio), Feed e Conversas. São rotas de verdade, como as da Nutrição:
// voltar, recarregar e links do Hoje continuam funcionando; só o topo da tela é compartilhado.
const TABS = [
  { to: '/comunidade/turma', label: 'Turma' },
  { to: '/comunidade/feed', label: 'Feed' },
  { to: '/comunidade/conversas', label: 'Conversas' },
]

export function CommunityTabs({ className }) {
  return (
    <nav aria-label="Comunidade" className={cn('flex gap-1 rounded-full bg-card p-1', className)}>
      {TABS.map(({ to, label }) => (
        <NavLink
          key={to}
          to={to}
          replace
          preventScrollReset
          className={({ isActive }) =>
            cn(
              'jf-press flex min-h-11 flex-auto items-center justify-center rounded-full px-2 text-center text-[14px] font-semibold',
              isActive ? 'jf-surface-2 text-primary' : 'text-muted-foreground hover:text-foreground',
            )
          }
        >
          {label}
        </NavLink>
      ))}
    </nav>
  )
}

// Cabeçalho comum das três abas.
export function CommunityHeader({ subtitle }) {
  return (
    <header className="mb-4 mt-4">
      <h1 className="jf-display text-[2.75rem] sm:text-5xl">Comunidade</h1>
      {subtitle && <p className="mt-2 text-muted-foreground">{subtitle}</p>}
      <CommunityTabs className="mt-4" />
    </header>
  )
}
