import { useState } from 'react'
import { Link } from 'react-router'
import { ChevronRight, ClipboardList, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { STORAGE_PREFIX } from '@/lib/session'
import { STEPS, readDraft, remainingSteps } from '@/lib/intake/model'
import { useIntake } from './queries'

// Dispensar vale para este aparelho (prefixo jotafit:, sair do app apaga). A ficha segue no Perfil.
const dismissKey = (uid) => `${STORAGE_PREFIX}ficha-card:${uid}`

function readDismissed(uid) {
  try {
    return globalThis.localStorage?.getItem(dismissKey(uid)) === '1'
  } catch {
    return false
  }
}

// Hoje: card discreto para completar a ficha. Só aparece quando se sabe que ela não existe (sem rede e sem
// cópia, fica quieto). Com rascunho, diz quanto falta.
export function IntakeCard({ uid, coachName }) {
  const intake = useIntake(uid)
  const [dismissed, setDismissed] = useState(() => readDismissed(uid))
  const [left] = useState(() => remainingSteps(readDraft(globalThis.localStorage, uid) ?? {}))

  if (dismissed || !intake.isSuccess || intake.data) return null

  const started = left < STEPS.length
  const title = started ? 'Continue a sua ficha' : 'Complete a sua ficha'
  let sub = 'Leva menos de 2 minutos.'
  if (started) sub = `${left === 1 ? 'Falta 1 pergunta' : `Faltam ${left} perguntas`}.`
  else if (coachName) sub = `${coachName} usa para montar o seu treino.`

  function dismiss() {
    try {
      globalThis.localStorage?.setItem(dismissKey(uid), '1')
    } catch {
      // armazenamento bloqueado: some só nesta tela
    }
    setDismissed(true)
  }

  return (
    <section aria-label="Ficha" className="jf-surface mb-6 flex items-center gap-1 rounded-3xl py-1.5 pl-1.5 pr-1.5">
      <Link
        to="/ficha"
        state={{ from: '/' }}
        className="flex min-h-[3.75rem] min-w-0 flex-1 items-center gap-3 rounded-[1.25rem] py-2 pl-3 pr-2 transition-colors duration-150 ease-out hover:bg-secondary/40 focus-visible:-outline-offset-2"
      >
        <span className="grid size-10 shrink-0 place-items-center rounded-full bg-primary/[0.14] text-primary">
          <ClipboardList className="size-5" strokeWidth={2} aria-hidden="true" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block font-semibold leading-snug">{title}</span>
          <span className="block text-[13px] leading-snug text-muted-foreground [text-wrap:pretty]">{sub}</span>
        </span>
        <ChevronRight className="size-5 shrink-0 text-muted-foreground" aria-hidden="true" />
      </Link>
      <Button variant="ghost" size="icon" className="shrink-0 text-muted-foreground" aria-label="Dispensar o lembrete da ficha" onClick={dismiss}>
        <X />
      </Button>
    </section>
  )
}
