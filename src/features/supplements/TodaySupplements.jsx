import { useState } from 'react'
import { Link } from 'react-router'
import { Pill, X } from 'lucide-react'
import { ErrorBlock, LoadingLine } from '@/components/Feedback'
import { Button } from '@/components/ui/button'
import { useAuth } from '@/features/auth/AuthProvider'
import { useToday } from '@/features/food/shared'
import { errorMessage } from '@/lib/errors'
import { STORAGE_PREFIX } from '@/lib/session'
import { SupplementChecklist } from './Checklist'
import { useSupplements } from './queries'

// Dispensar o convite vale para este aparelho (prefixo jotafit:, sair do app apaga). A lista segue no Perfil.
const dismissKey = (uid) => `${STORAGE_PREFIX}suplementos-convite:${uid}`

function readDismissed(uid) {
  try {
    return globalThis.localStorage?.getItem(dismissKey(uid)) === '1'
  } catch {
    return false
  }
}

// Sem nenhum item: convite curto para cadastrar (some de vez com o X).
function Invite({ uid }) {
  const [dismissed, setDismissed] = useState(() => readDismissed(uid))
  if (dismissed) return null

  function dismiss() {
    try {
      globalThis.localStorage?.setItem(dismissKey(uid), '1')
    } catch {
      // armazenamento bloqueado: some só nesta tela
    }
    setDismissed(true)
  }

  return (
    <section aria-label="Suplementos e remédios" className="jf-surface mb-8 flex items-center gap-1 rounded-3xl p-1.5">
      <Link
        to="/suplementos?novo=1"
        state={{ from: '/' }}
        className="flex min-h-[3.75rem] min-w-0 flex-1 items-center gap-3 rounded-[1.25rem] py-2 pl-3 pr-2 transition-colors duration-150 ease-out hover:bg-secondary/40 focus-visible:-outline-offset-2"
      >
        <span className="grid size-10 shrink-0 place-items-center rounded-full bg-primary/[0.14] text-primary">
          <Pill className="size-5" strokeWidth={2} aria-hidden="true" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block font-semibold leading-snug">Suplementos e remédios</span>
          <span className="block text-[13px] leading-snug text-muted-foreground">Cadastre o que você toma e marque com um toque.</span>
        </span>
      </Link>
      <Button variant="ghost" size="icon" className="shrink-0 text-muted-foreground" aria-label="Dispensar o convite dos suplementos" onClick={dismiss}>
        <X />
      </Button>
    </section>
  )
}

// Hoje: os suplementos e remédios do dia, com o check de 1 toque. Tudo pausado: o card sai do Hoje.
export function TodaySupplements() {
  const { user } = useAuth()
  const uid = user.uid
  const today = useToday()
  const items = useSupplements(uid)

  if (items.isSuccess && !items.data.length) return <Invite uid={uid} />
  if (items.isSuccess && !items.data.some((item) => item.active)) return null

  let body
  if (items.isPending) body = <div className="jf-surface flex min-h-48 items-center rounded-3xl px-5"><LoadingLine>Carregando seus suplementos</LoadingLine></div>
  else if (items.isError) body = <ErrorBlock message={errorMessage(items.error)} onRetry={() => items.refetch()} />
  else body = <SupplementChecklist uid={uid} items={items.data} date={today} />

  return (
    <section aria-labelledby="hoje-suplementos" className="mb-8">
      <div className="mb-4 flex items-baseline justify-between gap-3">
        <h2 id="hoje-suplementos" className="jf-display text-[1.75rem]">
          Suplementos e remédios
        </h2>
        <Link to="/suplementos" state={{ from: '/' }} className="-my-3 inline-flex min-h-11 shrink-0 items-center text-sm font-semibold text-primary underline-offset-4 hover:underline">
          Ver todos
        </Link>
      </div>
      {body}
    </section>
  )
}
