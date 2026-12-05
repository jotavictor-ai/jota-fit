import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { ArrowRight } from 'lucide-react'
import { readArrival, updateArrival } from '@/features/intake/firstArrival'

export function FirstArrival({ uid }) {
  const [visible] = useState(() => readArrival(uid) === 'ready')
  useEffect(() => {
    if (visible) updateArrival(uid, 'visited')
  }, [uid, visible])

  if (!visible) return null
  return (
    <section aria-label="Primeira chegada" className="jf-onboard-panel mb-6 rounded-3xl p-5">
      <h2 className="jf-display text-[2rem]">Sua ficha está pronta.</h2>
      <p className="mt-2 text-[15px] text-secondary-foreground">Quer conhecer os exercícios para o seu treino?</p>
      <Link to="/treino/biblioteca" className="mt-2 inline-flex min-h-11 items-center gap-2 font-semibold text-primary">
        Explorar a biblioteca <ArrowRight aria-hidden="true" className="size-4" />
      </Link>
    </section>
  )
}
