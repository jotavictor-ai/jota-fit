import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { ArrowRight, Dumbbell, UtensilsCrossed } from 'lucide-react'
import { readArrival, updateArrival } from '@/features/intake/firstArrival'

export function FirstArrival({ uid }) {
  const [visible] = useState(() => readArrival(uid) === 'ready')
  useEffect(() => {
    if (visible) updateArrival(uid, 'visited')
  }, [uid, visible])

  if (!visible) return null
  return (
    <section aria-label="Primeira chegada" className="jf-onboard-panel mb-6 rounded-3xl p-5">
      <p className="text-xs font-bold uppercase tracking-[0.12em] text-primary">Ficha concluída</p>
      <h2 className="jf-display mt-2 text-[2rem]">Seu começo no Jota Fit</h2>
      <div className="mt-4 grid gap-2">
        <Link to="/treino/novo" className="jf-press flex min-h-14 items-center gap-3 rounded-2xl bg-primary px-4 font-semibold text-primary-foreground">
          <Dumbbell aria-hidden="true" className="size-5 shrink-0" />
          <span className="flex-1">Comece seu primeiro treino</span>
          <ArrowRight aria-hidden="true" className="size-4 shrink-0" />
        </Link>
        <Link to="/comida" className="jf-press flex min-h-14 items-center gap-3 rounded-2xl bg-secondary px-4 font-semibold text-secondary-foreground">
          <UtensilsCrossed aria-hidden="true" className="size-5 shrink-0" />
          <span className="flex-1">Registre o que comeu</span>
          <ArrowRight aria-hidden="true" className="size-4 shrink-0" />
        </Link>
      </div>
    </section>
  )
}
