import { NavLink } from 'react-router'
import { cn } from '@/lib/utils'

// Abas da Nutrição: Alimentação (/comida) e Suplementos e remédios (/suplementos). São rotas de verdade, então
// voltar, recarregar e links do Hoje continuam funcionando; só o topo da tela é compartilhado.
const TABS = [
  { to: '/comida', label: 'Alimentação' },
  { to: '/suplementos', label: 'Suplementos e remédios' },
]

export function NutritionTabs({ className }) {
  return (
    <nav aria-label="Nutrição" className={cn('flex gap-1 rounded-full bg-card p-1', className)}>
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
