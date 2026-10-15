import { useState } from 'react'
import { useNavigate } from 'react-router'
import { useQueryClient } from '@tanstack/react-query'
import { LogOut } from 'lucide-react'
import { Avatar } from '@/components/Avatar'
import { Spinner } from '@/components/StatusScreen'
import { Button } from '@/components/ui/button'
import { useAuth } from '@/features/auth/AuthProvider'
import { signOut } from '@/features/auth/actions'
import { ROLES } from '@/lib/profile-model'
import { cn } from '@/lib/utils'

function Row({ label, children }) {
  return (
    <div className="flex min-h-14 items-center justify-between gap-4 px-5 py-3">
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd className="min-w-0 truncate text-right text-[15px]">{children}</dd>
    </div>
  )
}

export function ProfilePage() {
  const { user, profile, role } = useAuth()
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const [leaving, setLeaving] = useState(false)

  async function handleSignOut() {
    setLeaving(true)
    try {
      await signOut()
      queryClient.clear()
      navigate('/entrar', { replace: true })
    } catch {
      setLeaving(false)
    }
  }

  const isPersonal = role === 'personal'

  return (
    <>
      <header className="mb-8 mt-4 flex items-center gap-4">
        <Avatar
          name={profile?.name}
          email={user?.email}
          photoURL={profile?.photoURL ?? user?.photoURL}
          className="size-[4.5rem] text-xl"
        />
        <div className="min-w-0">
          <h1 className="jf-display truncate text-[2.5rem]">{profile?.name}</h1>
          <p className="truncate text-muted-foreground">{user?.email}</p>
        </div>
      </header>

      <dl className="jf-surface divide-y divide-border/70 rounded-3xl">
        <Row label="Nome">{profile?.name}</Row>
        <Row label="E-mail">{user?.email}</Row>
        <Row label="Papel">
          <span
            className={cn(
              'inline-flex rounded-full px-2.5 py-1 text-sm font-semibold',
              isPersonal ? 'bg-primary/15 text-primary' : 'bg-secondary text-secondary-foreground',
            )}
          >
            {ROLES[role]}
          </span>
        </Row>
      </dl>

      <Button variant="danger" className="mt-8 w-full" onClick={handleSignOut} disabled={leaving}>
        {leaving ? <Spinner className="size-[18px] text-destructive" /> : <LogOut />}
        Sair
      </Button>
    </>
  )
}
