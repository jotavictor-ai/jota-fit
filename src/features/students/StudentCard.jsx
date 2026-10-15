import { Link } from 'react-router'
import { ChevronRight } from 'lucide-react'
import { Avatar } from '@/components/Avatar'
import { daysAgoLabel } from '@/lib/reports/panel'
import { formatWeekday } from '@/lib/training/dates'
import { cn, plural } from '@/lib/utils'

// Faixa de segunda a domingo: dia treinado em ouro, hoje com contorno, futuro apagado.
function WeekDots({ days }) {
  const trained = days.filter((day) => day.trained).map((day) => formatWeekday(day.date))
  return (
    <div className="mt-2">
      <ol aria-hidden="true" className="grid grid-cols-7 gap-1">
        {days.map((day) => (
          <li key={day.date} className="flex flex-col items-center gap-1">
            <span
              className={cn(
                'h-2 w-full rounded-full',
                day.trained ? 'bg-primary' : day.today ? 'shadow-[inset_0_0_0_1.5px_hsl(var(--primary))]' : day.future ? 'bg-secondary/50' : 'bg-secondary',
              )}
            />
            <span className={cn('text-[11px] leading-none', day.today ? 'font-semibold text-foreground' : 'text-muted-foreground')}>{formatWeekday(day.date).charAt(0).toUpperCase()}</span>
          </li>
        ))}
      </ol>
      <span className="sr-only">{trained.length ? `Treinou ${trained.join(', ')}` : 'Nenhum treino nesta semana'}</span>
    </div>
  )
}

function dietText(card) {
  const diet = card.diet
  if (!diet) return { value: '—', sub: card.loading ? 'Carregando' : 'Sem conexão agora' }
  if (!diet.logged && !diet.judged) return { value: '—', sub: 'A semana começou hoje' }
  if (!diet.logged) return { value: '—', sub: 'Nada lançado na semana' }
  if (!diet.hasGoal) return { value: '—', sub: `Sem meta · ${plural(diet.logged, 'dia lançado', 'dias lançados')}` }
  if (diet.pct == null) return { value: '—', sub: 'Hoje ainda abaixo da meta' }
  return { value: `${diet.pct}%`, sub: `${diet.inTarget} de ${plural(diet.judged, 'dia', 'dias')} na meta` }
}

function lastText(card) {
  if (!card.known) return card.loading ? 'Carregando a semana' : 'Sem conexão para ver os treinos'
  if (!card.last) return card.idle != null ? `Nenhum treino desde que entrou, ${daysAgoLabel(card.idle)}` : 'Nenhum treino ainda'
  return `Último treino ${daysAgoLabel(card.last.ago)} · ${card.last.dayName}`
}

// A semana do aluno em números: treinos (sobre os dias do programa) com a faixa seg–dom e a dieta na meta.
export function StudentWeek({ card, className }) {
  const diet = dietText(card)
  return (
    <dl className={cn('grid grid-cols-2 gap-4', className)}>
      <div className="min-w-0">
        <dt className="text-[12px] text-muted-foreground">Treinos na semana</dt>
        <dd className="mt-1">
          <span className="jf-num text-[1.875rem] leading-none text-foreground">{card.known ? card.week.sessions : '—'}</span>
          {card.known && card.week.planned ? <span className="jf-num text-[1.125rem] text-muted-foreground">/{card.week.planned}</span> : null}
          {card.known && card.week.planned ? <span className="sr-only"> de {card.week.planned} dias do programa</span> : null}
          <WeekDots days={card.week.days} />
        </dd>
      </div>
      <div className="min-w-0">
        <dt className="text-[12px] text-muted-foreground">Dieta na semana</dt>
        <dd className="mt-1">
          <span className="jf-num text-[1.875rem] leading-none text-foreground">{diet.value}</span>
          <span className="mt-2 block text-[12px] leading-snug text-muted-foreground">{diet.sub}</span>
        </dd>
      </div>
    </dl>
  )
}

export function MissingPill({ card, className }) {
  if (!card.missing) return null
  return (
    <span className={cn('inline-flex h-7 shrink-0 items-center rounded-full bg-destructive/[0.14] px-2.5 text-[13px] font-semibold text-destructive', className)}>
      Sumiu
      <span className="sr-only">: {plural(card.idle, 'dia', 'dias')} sem treinar</span>
    </span>
  )
}

// Selo do painel: o aluno ainda não respondeu a ficha (só quando se sabe; carregando ou sem rede, nada).
function IntakePill() {
  return <span className="inline-flex h-6 items-center rounded-full bg-primary/[0.14] px-2.5 text-[12px] font-semibold text-primary">Ficha pendente</span>
}

// Selo do painel: skills que o aluno conquistou e esperam a validação do personal.
function SkillsPill({ count }) {
  return (
    <span className="inline-flex h-6 items-center rounded-full bg-primary px-2.5 text-[12px] font-bold text-primary-foreground">
      {count === 1 ? '1 skill para validar' : `${count} skills para validar`}
    </span>
  )
}

// Card do painel: foto, nome, último treino e a semana. Toque abre o aluno (com skill para validar, na aba Skills).
export function StudentCard({ card, intakePending = false, skillsPending = 0 }) {
  return (
    <Link
      to={skillsPending > 0 ? `/alunos/${card.id}?aba=skills` : `/alunos/${card.id}`}
      className="jf-surface jf-press block rounded-3xl p-4 hover:bg-card-raised focus-visible:outline-offset-2"
    >
      <div className="flex items-center gap-3">
        <Avatar name={card.name} photoURL={card.photoURL} className="size-12" />
        <div className="min-w-0 flex-1">
          <p className="truncate text-[17px] font-semibold leading-snug">{card.name}</p>
          <p className={cn('text-[13px] leading-snug', card.missing ? 'text-destructive' : 'text-muted-foreground')}>{lastText(card)}</p>
          {(intakePending || skillsPending > 0) && (
            <p className="mt-1.5 flex flex-wrap gap-1.5">
              {skillsPending > 0 && <SkillsPill count={skillsPending} />}
              {intakePending && <IntakePill />}
            </p>
          )}
        </div>
        <MissingPill card={card} />
        <ChevronRight className="size-5 shrink-0 text-muted-foreground" aria-hidden="true" />
      </div>
      <StudentWeek card={card} className="mt-4 border-t border-border/70 pt-3" />
    </Link>
  )
}
