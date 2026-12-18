import { useLocation } from 'react-router'
import { Check, ShieldCheck, Sparkles, Users } from 'lucide-react'
import { BackLink } from '@/components/BackLink'
import { ErrorBlock, LoadingLine } from '@/components/Feedback'
import { errorMessage } from '@/lib/errors'
import { LIMITES, usePlano } from '@/lib/plano/acesso'
import { PLAN_LABELS } from '@/lib/plano/store'
import { cn } from '@/lib/utils'

const TIERS = [
  {
    id: 'gratis',
    name: PLAN_LABELS.gratis,
    audience: 'Para todo mundo',
    summary: 'O núcleo completo do Jota Fit segue liberado em todas as contas.',
    items: [
      'Treino, calistenia, nutrição, suplementos e evolução',
      'Ranking, feed e conversas da comunidade',
      `Para personal: ${LIMITES.turmasPorPersonalGratis} turma com até ${LIMITES.pessoasPorTurmaGratis} pessoas e ${LIMITES.desafiosAtivosPorTurmaGratis} desafio ativo`,
    ],
    paid: false,
    icon: ShieldCheck,
  },
  {
    id: 'pro',
    name: PLAN_LABELS.pro,
    audience: 'Para quem treina',
    summary: 'Mais rapidez no registro da dieta com leitura do prato pela foto.',
    items: [
      'Tudo o que está no plano Grátis',
      'Registro de refeição por foto com IA',
      `Até ${LIMITES.fotosIaPorMesPro} fotos analisadas por mês`,
    ],
    paid: true,
    icon: Sparkles,
  },
  {
    id: 'equipe',
    name: PLAN_LABELS.equipe,
    audience: 'Para personal ou academia',
    summary: 'Feito para acompanhar grupos maiores sem limite de turma única.',
    items: [
      'Tudo o que está no plano Pro',
      'Várias turmas ao mesmo tempo',
      `Turmas com mais de ${LIMITES.pessoasPorTurmaGratis} pessoas`,
      'Vários desafios ativos ao mesmo tempo',
    ],
    paid: true,
    icon: Users,
  },
]

function backTarget(state) {
  const from = state?.from
  if (typeof from === 'string' && from.startsWith('/') && !from.startsWith('//')) {
    if (from.startsWith('/comida')) return { to: from, label: 'Nutrição' }
    if (from.startsWith('/comunidade')) return { to: from, label: 'Comunidade' }
  }
  return { to: '/perfil', label: 'Perfil' }
}

function PlanTierCard({ tier, currentPlan, carregando }) {
  const isCurrent = !carregando && currentPlan === tier.id
  const Icon = tier.icon

  return (
    <article
      aria-label={`Plano ${tier.name}`}
      className={cn(
        'jf-surface rounded-3xl p-5 sm:p-6',
        isCurrent && 'shadow-[inset_0_0_0_1.5px_hsl(var(--primary)/0.75),var(--elev-2)]',
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2.5">
            <h2 className="jf-display text-[2rem] leading-none">{tier.name}</h2>
            {isCurrent && (
              <span className="inline-flex items-center rounded-full bg-primary/15 px-2.5 py-1 text-xs font-semibold text-primary">
                Seu plano
              </span>
            )}
          </div>
          <p className="mt-1.5 text-sm text-muted-foreground">{tier.audience}</p>
        </div>
        <span
          aria-hidden="true"
          className={cn(
            'grid size-10 shrink-0 place-items-center rounded-full',
            isCurrent
              ? 'bg-primary/15 text-primary'
              : tier.paid
                ? 'bg-secondary text-secondary-foreground'
                : 'bg-accent/15 text-accent',
          )}
        >
          <Icon className="size-5" strokeWidth={1.85} />
        </span>
      </div>

      <p className="mt-4 text-[15px] leading-relaxed text-secondary-foreground">{tier.summary}</p>

      <ul className="mt-4 space-y-2.5 border-t border-border/70 pt-4">
        {tier.items.map((item) => (
          <li key={item} className="flex items-start gap-2.5 text-[15px] leading-snug text-foreground">
            <Check
              className={cn('mt-0.5 size-[18px] shrink-0', tier.paid ? 'text-primary' : 'text-accent')}
              strokeWidth={2.25}
              aria-hidden="true"
            />
            <span className="jf-tabular">{item}</span>
          </li>
        ))}
      </ul>

      <div className="mt-5 border-t border-border/70 pt-4">
        {isCurrent ? (
          <p className="text-sm font-semibold text-primary">Ativo na sua conta</p>
        ) : !tier.paid ? (
          <p className="text-sm text-muted-foreground">Incluído no seu plano</p>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              disabled
              aria-disabled="true"
              className="inline-flex h-11 cursor-default select-none items-center justify-center rounded-xl bg-secondary px-4 text-sm font-semibold text-foreground/90 shadow-[inset_0_0_0_1px_hsl(var(--border))]"
            >
              Em breve
            </button>
            <p className="text-sm text-muted-foreground">Ainda não está à venda.</p>
          </div>
        )}
      </div>
    </article>
  )
}

// /planos: comparação clara entre Grátis, Pro e Equipe, sem preço nem cobrança.
export function PlanosPage() {
  const { state } = useLocation()
  const back = backTarget(state)
  const { plano, carregando, erro, refetch } = usePlano()

  return (
    <>
      <BackLink to={back.to}>{back.label}</BackLink>

      <header className="mb-6 mt-3">
        <h1 className="jf-display text-[2.75rem] leading-[0.95] sm:text-5xl">Planos</h1>
        <p className="mt-2 text-[15px] leading-relaxed text-muted-foreground">
          Tudo o que você já usa continua grátis. Os planos pagos somam recursos novos para quem quer acelerar o registro ou gerir mais turmas.
        </p>
      </header>

      {carregando && (
        <div className="mb-4">
          <LoadingLine>Conferindo seu plano atual</LoadingLine>
        </div>
      )}

      {erro && (
        <div className="jf-surface mb-5 rounded-2xl px-4 py-3">
          <ErrorBlock
            message={`Não consegui conferir seu plano agora (${errorMessage(erro)}). Tudo o que é grátis continua funcionando normal.`}
            onRetry={() => refetch()}
          />
        </div>
      )}

      <section aria-label="Opções de plano" className="space-y-4">
        {TIERS.map((tier) => (
          <PlanTierCard key={tier.id} tier={tier} currentPlan={plano} carregando={carregando} />
        ))}
      </section>

      <p className="mt-6 text-center text-sm text-muted-foreground">
        Nenhuma cobrança acontece pelo app. Quando os planos Pro e Equipe abrirem para assinatura, avisamos aqui.
      </p>
    </>
  )
}
