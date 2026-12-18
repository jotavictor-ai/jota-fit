import { useEffect } from 'react'
import { Link, NavLink, Outlet, ScrollRestoration, useLocation, useMatches } from 'react-router'
import { CalendarCheck2, ClipboardList, Dumbbell, Route, UsersRound, UtensilsCrossed } from 'lucide-react'
import { Avatar } from '@/components/Avatar'
import { BrandMark } from '@/components/BrandMark'
import { ConnectionStatus } from '@/components/ConnectionStatus'
import { useAuth } from '@/features/auth/AuthProvider'
import { InstallOffer } from '@/features/profile/InstallOffer'
import { usePendingRepair } from '@/features/training/usePendingRepair'
import { LateWriteNotice } from '@/features/training/LateWriteNotice'
import { cn } from '@/lib/utils'
import { markStartup } from '@/lib/startup-performance'

// Skills (fase 11) entre Treino e Nutrição. Personal ganha Alunos como 6º item: o painel e as validações ficam a um
// toque, e quem é só aluno vê os mesmos 5 de sempre.
const NAV = [
  { to: '/', label: 'Hoje', icon: CalendarCheck2, end: true },
  { to: '/treino', label: 'Treino', icon: Dumbbell },
  { to: '/skills', label: 'Skills', icon: Route },
  // Nutrição = Alimentação (/comida) + Suplementos e remédios (/suplementos): o item fica aceso nas duas.
  { to: '/comida', label: 'Nutrição', icon: UtensilsCrossed, also: '/suplementos' },
  // Comunidade (18/12/2026) entra no lugar de Perfil: o Perfil continua a um toque pela foto no topo de toda tela.
  { to: '/comunidade', label: 'Comunidade', icon: UsersRound },
  { to: '/alunos', label: 'Alunos', icon: ClipboardList, personalOnly: true },
]

function BottomNav({ isPersonal }) {
  const items = NAV.filter((item) => !item.personalOnly || isPersonal)
  const { pathname } = useLocation()
  return (
    <nav
      aria-label="Principal"
      className="jf-safe-bottom pointer-events-none fixed inset-x-0 bottom-0 z-40 flex justify-center px-3"
    >
      <ul
        className={cn('jf-nav-island pointer-events-auto grid w-full max-w-[720px] gap-1 rounded-[1.75rem] p-1.5', isPersonal && 'jf-nav-personal')}
        style={isPersonal ? undefined : { gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))` }}
      >
        {items.map(({ to, label, icon: Icon, end, also }) => (
          <li key={to}>
            <NavLink
              to={to}
              end={end}
              className={({ isActive }) =>
                cn(
                  'flex h-[3.75rem] flex-col items-center justify-center gap-1 rounded-[1.375rem] text-xs font-medium transition-colors duration-150 ease-out',
                  isActive || (also && pathname.startsWith(also)) ? 'bg-primary/[0.12] text-primary' : 'text-muted-foreground hover:text-foreground',
                )
              }
            >
              {({ isActive: active }) => {
                const isActive = active || Boolean(also && pathname.startsWith(also))
                return (
                <>
                  <Icon className="size-[22px]" strokeWidth={isActive ? 2.25 : 1.75} aria-hidden="true" />
                  {label}
                </>
                )
              }}
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  )
}

export function AppShell() {
  const { user, profile, role } = useAuth()
  usePendingRepair(user?.uid)
  useEffect(() => markStartup('shell-ready'), [])
  // Tela de foco (dia, exercício, editor): some a navegação, a ação fica fixa no pé.
  // Imersiva (sessão de treino): some também o cabeçalho; a tela tem o próprio topo.
  const matches = useMatches()
  const focused = matches.some((match) => match.handle?.focused)
  const immersive = matches.some((match) => match.handle?.immersive)

  return (
    <div className={cn('min-h-dvh', role === 'personal' && 'jf-personal-nav-layout')}>
      {!immersive && (
        <header className="jf-safe-top sticky top-0 z-30 bg-background/90 backdrop-blur-md">
          <div className="mx-auto flex h-16 max-w-[720px] items-center justify-between px-5">
            <Link to="/" aria-label="Jota Fit, ir para Hoje" className="-ml-1 rounded-xl p-1">
              <BrandMark />
            </Link>
            <Link to="/perfil" aria-label="Seu perfil" className="grid size-11 place-items-center rounded-full">
              <Avatar
                name={profile?.name}
                email={user?.email}
                photoURL={profile?.photoURL ?? user?.photoURL}
                className="size-9"
              />
            </Link>
          </div>
        </header>
      )}

      <main
        className={cn(
          'mx-auto w-full max-w-[720px] px-5',
          focused
            ? 'pb-[calc(env(safe-area-inset-bottom,0px)+8rem)]'
            : 'pb-[calc(var(--nav-height)+env(safe-area-inset-bottom,0px)+2.5rem)]',
        )}
      >
        <ConnectionStatus />
        <LateWriteNotice uid={user.uid} />
        <Outlet />
      </main>

      {!focused && <BottomNav isPersonal={role === 'personal'} />}
      <InstallOffer />
      {/* Ir para outra tela começa do topo; voltar devolve onde estava (lista do dia, biblioteca). */}
      <ScrollRestoration />
    </div>
  )
}
