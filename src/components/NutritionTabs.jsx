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
    <nav aria-label="Nutrição" className={cn('flex gap-1.5', className)}>
      {TABS.map(({ to, label }) => (
        <NavLink
          key={to}
          to={to}
          replace
          preventScrollReset
          className={({ isActive }) =>
            cn(
              'jf-press flex h-11 flex-auto items-center justify-center whitespace-nowrap rounded-full px-3 text-[14px] font-semibold',
              isActive ? 'bg-primary text-primary-foreground' : 'bg-secondary text-secondary-foreground hover:bg-secondary/70',
            )
          }
        >
          {label}
        </NavLink>
      ))}
    </nav>
  )
}
