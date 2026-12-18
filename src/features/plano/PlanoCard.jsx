import { Link } from 'react-router'
import { ChevronRight, Sparkles } from 'lucide-react'
import { usePlano } from '@/lib/plano/acesso'
import { PLAN_LABELS } from '@/lib/plano/store'

const HINTS = {
  gratis: 'Ver o que entra no Pro e no Equipe',
  pro: 'Refeição por foto liberada · ver planos',
  equipe: 'Turmas e desafios ampliados · ver planos',
}

// Encaixe no Perfil (FROZEN): leve no bundle, mostra o plano atual e leva para /planos.
export function PlanoCard({ uid }) {
  const { plano, carregando, erro } = usePlano()
  if (!uid) return null

  const nome = PLAN_LABELS[plano] ?? PLAN_LABELS.gratis
  const sub = carregando
    ? 'Conferindo sua conta'
    : erro
      ? 'Não deu para conferir agora · ver planos'
      : HINTS[plano]

  return (
    <section aria-labelledby="plano-perfil-titulo" className="mt-8">
      <h2 id="plano-perfil-titulo" className="jf-display mb-4 text-[1.75rem]">
        Plano
      </h2>
      <div className="jf-surface overflow-hidden rounded-3xl">
        <Link
          to="/planos"
          state={{ from: '/perfil' }}
          className="flex min-h-16 w-full items-center gap-3 px-5 py-3.5 text-left transition-colors duration-150 ease-out hover:bg-secondary/50 focus-visible:-outline-offset-2"
        >
          <span className="grid size-9 shrink-0 place-items-center rounded-full bg-secondary text-primary">
            <Sparkles className="size-[18px]" strokeWidth={2} aria-hidden="true" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block font-semibold">
              Seu plano: <span className={plano !== 'gratis' ? 'text-primary' : undefined}>{nome}</span>
            </span>
            <span className="block text-[13px] text-muted-foreground">{sub}</span>
          </span>
          <ChevronRight className="size-5 shrink-0 text-muted-foreground" aria-hidden="true" />
        </Link>
      </div>
    </section>
  )
}
