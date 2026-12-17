import { useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router'
import { Check, ChevronRight, Clock3, Crown, Lock, Plus, Trash2, X } from 'lucide-react'
import { BackLink } from '@/components/BackLink'
import { BodyPair, MuscleThumb } from '@/components/BodyMap'
import { ConfirmAction } from '@/components/ConfirmAction'
import { CtaBar } from '@/components/CtaBar'
import { ErrorBlock, ErrorLine, LoadingLine } from '@/components/Feedback'
import { Sparkline } from '@/components/Sparkline'
import { Button } from '@/components/ui/button'
import { useAuth } from '@/features/auth/AuthProvider'
import { ProgressStoryButton } from '@/features/progress/ProgressStoryButton'
import { skillStory } from '@/features/progress/storyData'
import { useToday } from '@/features/food/shared'
import { useCatalog } from '@/features/training/queries'
import { MUSCLE_LABELS } from '@/lib/catalog/muscles'
import { errorMessage } from '@/lib/errors'
import { useOwnExplorerPlacement } from '@/lib/explorer/queries'
import {
  attemptScore,
  criterionMet,
  criterionScore,
  entryScore,
  formatTarget,
  meetsCriterion,
  missingPrereqs,
} from '@/lib/skills/model'
import { readSkillSummary } from '@/lib/skills/reading'
import { shortDay } from '@/lib/training/dates'
import { assistLabel } from '@/lib/training/assist'
import { cn, firstName } from '@/lib/utils'
import { useSkillActions, useValidationActions } from './actions'
import { AddToProgramSheet } from './AddToProgramSheet'
import { AttemptSheet } from './AttemptSheet'
import { CriterionBar } from './CriterionBar'
import { LevelUp } from './LevelUp'
import { JoaoExperience } from './JoaoExperience'
import { useOnline } from '@/lib/use-online'
import { MediaSlot } from './MediaSlot'
import { attemptLabel, CONSEQUENCE_NOTICE, STATE_LABEL, trackColor } from './labels'
import { Pictogram } from './Pictogram'
import { PoseFigure } from './PoseFigure'
import { useOwnSkills, useStudentSkills } from './queries'
import { SkillNode } from './SkillNode'
import { SkillSection } from './SkillSection'
import { TechConfirmation } from './TechChecklist'
import { TestAttemptMarks, TestTrainingSets } from './TestTrainingSets'
import { Unbroken } from './Unbroken'
import './skill-page.css'

const VALID_SECTIONS = new Set(['como', 'erros', 'progressoes', 'historico', 'joao', 'caminho'])

const SAVED_TEXT = { queued: 'Salvo neste aparelho. Sobe quando a internet voltar.' }

// ---------- primeira tela ----------

function StatePill({ state }) {
  if (!state) return null
  const label = STATE_LABEL[state]
  if (!label) return null
  return (
    <span
      className={cn(
        'inline-flex h-6 items-center gap-1.5 rounded-full px-2.5 text-[12px] font-semibold leading-none',
        state === 'conquistada' && 'bg-primary text-primary-foreground',
        state === 'aguardando' && 'bg-background/85 text-primary ring-1 ring-primary/50',
        state === 'em_progresso' && 'bg-primary/[0.16] text-primary',
        state === 'disponivel' && 'bg-secondary/90 text-foreground',
        state === 'bloqueada' && 'bg-secondary/90 text-muted-foreground',
      )}
    >
      {state === 'conquistada' && <Check className="size-3.5" strokeWidth={3} aria-hidden="true" />}
      {state === 'aguardando' && <Clock3 className="size-3.5" strokeWidth={2.4} aria-hidden="true" />}
      {state === 'bloqueada' && <Lock className="size-3" strokeWidth={2.4} aria-hidden="true" />}
      {label}
    </span>
  )
}

function TodayStrip({ todayLine, done }) {
  if (!todayLine) return null
  const [setsPart, assistPart] = todayLine.split(' · ')
  return (
    <section
      aria-label={done ? 'Séries da skill' : 'O que fazer hoje'}
      data-skill-today=""
      className="jf-surface mt-2.5 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-2xl px-4 py-2.5 sm:mt-0 sm:py-3"
    >
      <p className="text-[13px] font-medium text-muted-foreground">{done ? 'Séries da skill' : 'O que fazer hoje'}</p>
      <p className="flex flex-wrap items-baseline justify-end gap-x-2 gap-y-0.5">
        <span className="jf-num text-[1.625rem] leading-none text-foreground">{setsPart}</span>
        {assistPart && <span className="text-[13px] font-medium text-primary">{assistPart}</span>}
      </p>
    </section>
  )
}

// Primeira tela enxuta: (1) o que é (figura de pose grande + nome), (2) o que faço hoje (linha de séries)
// e (3) quando passo pro próximo (critério com barra e quanto falta).
function SkillOverview({ skill, view, reading, own, isPlacementStart, onTechnique, makeStory, linkFor }) {
  const state = reading.state
  const entry = view.progress?.skills[skill.id] ?? null
  const track = view.catalog.trackById.get(skill.track)
  const subtitle = view.catalog.version === 2 ? skill.communityName : skill.namePt
  const done = state === 'conquistada' || state === 'aguardando'
  const poseState = state === 'aguardando' ? 'conquistada' : (state ?? 'disponivel')
  const showTech = Boolean(
    entry?.status === 'aguardando_tecnica' || (own && skill.techCheck && attemptScore(skill, entry?.best) === 1 && !reading.met),
  )
  const missing = reading.missingPrereqs
  const visibleMissing = missing.slice(0, 2)
  const extraMissing = Math.max(0, missing.length - visibleMissing.length)

  return (
    <div className="mt-1 space-y-2.5 sm:space-y-3">
      <header data-skill-hero="" className="sm:grid sm:grid-cols-[204px_minmax(0,1fr)] sm:items-stretch sm:gap-4">
        <div
          data-state={state ?? 'disponivel'}
          className="jf-skill-stage flex h-[152px] w-full flex-col overflow-hidden rounded-3xl sm:h-[204px]"
        >
          <div className="flex shrink-0 items-center justify-between gap-2 px-3 pt-2.5">
            <StatePill state={state} />
            {skill.boss && (
              <span className="inline-flex h-6 items-center gap-1 rounded-full bg-primary px-2.5 text-[12px] font-semibold text-primary-foreground">
                <Crown className="size-3.5" strokeWidth={2.4} aria-hidden="true" />
                Chefão
              </span>
            )}
          </div>
          <div className="grid flex-1 place-items-center pb-2">
            {skill.pose ? (
              <PoseFigure
                skill={skill}
                state={poseState}
                idSuffix={`-hero-${skill.id}`}
                className="jf-skill-stage-figure size-[112px] sm:size-[152px]"
              />
            ) : (
              <SkillNode skill={skill} state={state} score={reading.fraction} size={84} />
            )}
          </div>
        </div>

        <div className="mt-2.5 flex min-w-0 flex-col justify-between sm:mt-0">
          <div>
            <h1 className="jf-display text-[2.125rem] leading-[0.98] [overflow-wrap:anywhere] sm:text-[2.5rem]">
              <Unbroken text={skill.name} />
            </h1>
            {subtitle && <p className="mt-0.5 text-[14px] text-muted-foreground">{subtitle}</p>}
            <p className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] text-muted-foreground">
              <span className="inline-flex items-center gap-1.5 text-secondary-foreground">
                <Pictogram icon={track.icon} className="size-3.5 shrink-0" style={{ color: trackColor(track) }} />
                {track.short}
              </span>
              <span aria-hidden="true">·</span>
              <span>
                Nível <span className="jf-num text-[14px] text-foreground">{skill.tier}</span>/10
              </span>
              <span aria-hidden="true">·</span>
              <span className="jf-num text-[14px] text-primary">{skill.xp} XP</span>
            </p>
            {isPlacementStart && (
              <p className="mt-2 inline-flex h-7 items-center rounded-full bg-primary/[0.16] px-3 text-[13px] font-semibold text-primary">
                Seu degrau pelo teste
              </p>
            )}
          </div>

          <TodayStrip todayLine={reading.todayLine} done={done} />
        </div>
      </header>

      <CriterionBar reading={reading}>
        {skill.consequence && <p className="text-[13px] text-muted-foreground">{CONSEQUENCE_NOTICE}</p>}
        {showTech && <TechConfirmation skill={skill} entry={entry} own={own} onConfirm={onTechnique} />}
        {state === 'bloqueada' && visibleMissing.length > 0 && (
          <div className="space-y-1.5">
            <ul className="flex flex-wrap gap-2" aria-label="Etapas anteriores na trilha">
              {visibleMissing.map((item) => (
                <li key={item.id}>
                  <Link
                    to={linkFor(item)}
                    className="jf-press inline-flex min-h-11 items-center gap-2 rounded-full bg-secondary pl-1.5 pr-3 text-[14px] font-semibold hover:bg-secondary/75"
                  >
                    <SkillNode skill={item} state={view.states?.get(item.id)} score={entryScore(item, view.progress?.skills[item.id])} size={28} />
                    <span>{item.name}</span>
                    <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                  </Link>
                </li>
              ))}
            </ul>
            {extraMissing > 0 && (
              <p className="text-[13px] text-muted-foreground">
                E mais {extraMissing} em Vem antes e libera.
              </p>
            )}
          </div>
        )}
        {makeStory && <ProgressStoryButton label="Compartilhar conquista" makeStory={makeStory} />}
      </CriterionBar>
    </div>
  )
}

// ---------- seções recolhidas ----------

function NumberedCues({ title, items, embedded = false }) {
  const list = (
    <ol className={embedded ? 'space-y-3' : 'mt-3 space-y-3'}>
      {items.map((item, index) => (
        <li key={index} className="flex gap-3">
          <span className="jf-num grid size-8 shrink-0 place-items-center rounded-full bg-primary/[0.14] text-[17px] text-primary" aria-hidden="true">
            {index + 1}
          </span>
          <p className="pt-1 text-[15px] leading-relaxed text-secondary-foreground">{item}</p>
        </li>
      ))}
    </ol>
  )
  if (embedded) {
    return (
      <section aria-label={title}>
        <h3 className="mb-3 text-[14px] font-semibold text-secondary-foreground">{title}</h3>
        {list}
      </section>
    )
  }
  return (
    <section aria-label={title} className="jf-surface rounded-3xl p-5">
      <h2 className="text-[15px] font-semibold">{title}</h2>
      {list}
    </section>
  )
}

function SkillMuscles({ skill, offline, embedded = false }) {
  const { primary, secondary } = skill.muscles
  const label = (list) => list.map((muscle) => MUSCLE_LABELS[muscle] ?? muscle).join(', ')
  return (
    <section
      aria-label="Músculos"
      className={embedded ? 'border-t border-border/60 pt-4' : 'jf-surface rounded-3xl p-5'}
    >
      {embedded ? <h3 className="text-[14px] font-semibold text-secondary-foreground">Músculos</h3> : <h2 className="text-[15px] font-semibold">Músculos</h2>}
      {offline && <p className="mt-1 text-sm text-muted-foreground">O vídeo precisa de internet.</p>}
      <div className="mt-3 flex items-center gap-5">
        <BodyPair primary={primary} secondary={secondary} width={64} gap={8} />
        <dl className="min-w-0 space-y-3">
          <div>
            <dt className="flex items-center gap-2 text-[13px] text-muted-foreground">
              <span className="size-2.5 rounded-full bg-primary" aria-hidden="true" />
              Principal
            </dt>
            <dd className="mt-0.5 text-[15px]">{label(primary)}</dd>
          </div>
          {secondary.length > 0 && (
            <div>
              <dt className="flex items-center gap-2 text-[13px] text-muted-foreground">
                <span className="size-2.5 rounded-full bg-primary/40" aria-hidden="true" />
                Ajudam
              </dt>
              <dd className="mt-0.5 text-[15px]">{label(secondary)}</dd>
            </div>
          )}
        </dl>
      </div>
    </section>
  )
}

export function HowTo({ skill, embedded = false, active = true }) {
  const online = useOnline()
  const offline = !online && Boolean(skill.media?.loop)
  if (embedded) {
    return (
      <div className="space-y-4">
        {active && (
          offline ? (
            <div className="space-y-3">
              <MediaSlot skill={skill} offline embedded />
              <SkillMuscles skill={skill} offline embedded />
            </div>
          ) : (
            <MediaSlot skill={skill} embedded />
          )
        )}
        <NumberedCues title="Dicas de execução" items={skill.cues} embedded />
        {(!offline || !active) && <SkillMuscles skill={skill} offline={offline} embedded />}
      </div>
    )
  }
  return (
    <div className="grid grid-cols-1 gap-3">
      <div className="grid gap-3 sm:grid-cols-[repeat(auto-fit,minmax(16rem,1fr))]">
        {offline ? (
          <div className="grid content-start gap-2">
            <MediaSlot skill={skill} offline />
            <SkillMuscles skill={skill} offline />
          </div>
        ) : <MediaSlot skill={skill} />}
        <NumberedCues title="Dicas de execução" items={skill.cues} />
      </div>
      {skill.commonErrors?.length > 0 && (
        <section aria-label="Erros comuns" className="jf-surface rounded-3xl p-5">
          <h2 className="text-[15px] font-semibold">Erros comuns</h2>
          <CommonErrorsList items={skill.commonErrors} className="mt-3" />
        </section>
      )}
      {!offline && <SkillMuscles skill={skill} />}
    </div>
  )
}

function CommonErrorsList({ items, className }) {
  return (
    <ul className={cn('space-y-3', className)}>
      {items.map((item) => (
        <li key={item} className="flex gap-3">
          <span className="grid size-8 shrink-0 place-items-center rounded-full bg-destructive/[0.12] text-destructive" aria-hidden="true">
            <X className="size-4" strokeWidth={2.6} />
          </span>
          <p className="pt-1 text-[15px] leading-relaxed text-secondary-foreground">{item}</p>
        </li>
      ))}
    </ul>
  )
}

// Passos que levam até a skill: exercícios do catálogo (abrem o exercício; "Adicionar ao meu treino") e, quando
// não há exercício no catálogo, o passo por escrito.
function Progressions({ skill, own, onAdd }) {
  const catalog = useCatalog()
  const exercises = skill.progressions.filter((step) => step.exercise)
  const texts = skill.progressions.filter((step) => step.text)
  return (
    <div className="space-y-4">
      <p className="text-[14px] text-muted-foreground">O que treinar para chegar lá, do mais fácil para o mais difícil.</p>
      {exercises.length > 0 && catalog.isPending && <LoadingLine>Abrindo os exercícios</LoadingLine>}
      {catalog.data && exercises.length > 0 && (
        <ul className="divide-y divide-border/60">
          {exercises.map((step) => {
            const exercise = catalog.data.byId.get(step.exercise)
            if (!exercise) return null
            return (
              <li key={step.exercise} className="py-2 first:pt-0 last:pb-0">
                <Link
                  to={`/treino/exercicio/${exercise.id}?skill=${skill.id}`}
                  className="-mx-2 flex min-h-[4.5rem] items-center gap-3 rounded-2xl px-2 py-2 transition-colors duration-150 ease-out hover:bg-secondary/40 focus-visible:-outline-offset-2"
                >
                  <MuscleThumb view={exercise.view} focus={exercise.focus} primary={exercise.primary} secondary={exercise.secondary} size={52} />
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold leading-snug [overflow-wrap:anywhere]">{exercise.name}</span>
                    <span className="mt-0.5 block text-[13px] text-muted-foreground">
                      {exercise.group} · {exercise.equipment}
                    </span>
                  </span>
                  <ChevronRight className="size-5 shrink-0 text-muted-foreground" aria-hidden="true" />
                </Link>
                {own && (
                  <div className="mt-2">
                    <Button variant="secondary" className="w-full" onClick={() => onAdd(exercise)}>
                      <Plus />
                      Adicionar ao meu treino
                    </Button>
                  </div>
                )}
              </li>
            )
          })}
        </ul>
      )}
      {catalog.isError && exercises.length > 0 && <ErrorBlock message={errorMessage(catalog.error)} onRetry={() => catalog.refetch()} />}
      {texts.length > 0 && (
        <div className={exercises.length ? 'border-t border-border/60 pt-4' : undefined}>
          <h3 className="text-[14px] font-semibold text-secondary-foreground">{exercises.length ? 'Também ajuda' : 'Passos'}</h3>
          <ul className="mt-2.5 space-y-2.5">
            {texts.map((step) => (
              <li key={step.text} className="flex gap-3 text-[15px] leading-relaxed text-secondary-foreground">
                <span className="mt-[0.6rem] size-1.5 shrink-0 rounded-full bg-primary" aria-hidden="true" />
                {step.text}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}

function AttemptRow({ skill, attempt, today, onDelete }) {
  const [confirm, setConfirm] = useState(false)
  const meets = meetsCriterion(skill, attempt)
  return (
    <li className="py-3 first:pt-0 last:pb-0">
      <div className="flex min-h-11 items-center gap-3">
        <span className="w-20 shrink-0 text-[14px] text-muted-foreground">{shortDay(attempt.date, today)}</span>
        <span className="min-w-0 flex-1">
          <span className="jf-num text-[19px] leading-none text-foreground">{attemptLabel(skill, attempt)}</span>
          {meets && (
            <span className="ml-2 inline-flex items-center gap-1 align-[2px] text-[13px] font-semibold text-primary">
              <Check className="size-3.5" strokeWidth={3} aria-hidden="true" />
              critério
            </span>
          )}
        </span>
        {onDelete && !confirm && (
          <Button variant="ghost" size="icon" className="-mr-2 shrink-0 text-muted-foreground" aria-label={`Apagar a tentativa de ${shortDay(attempt.date, today)}`} onClick={() => setConfirm(true)}>
            <Trash2 />
          </Button>
        )}
      </div>
      {attempt.note && <p className="mt-0.5 text-[14px] text-secondary-foreground">{attempt.note}</p>}
      {confirm && (
        <div className="jf-toast mt-2 flex items-center justify-end gap-2" role="group" aria-label="Confirmar">
          <Button variant="ghost" size="sm" onClick={() => setConfirm(false)} autoFocus>
            Cancelar
          </Button>
          <Button size="sm" className="bg-destructive text-destructive-foreground shadow-none hover:bg-destructive/90" onClick={onDelete}>
            Apagar
          </Button>
        </div>
      )}
    </li>
  )
}

function History({ skill, view, today, own, uid, onRegister, onDelete, onUndo }) {
  const entry = view.progress.skills[skill.id]
  const attempts = entry?.attempts ?? []
  const state = view.states.get(skill.id)
  if (!attempts.length) {
    return (
      <div>
        <p className="font-semibold">Nenhuma tentativa ainda</p>
        <p className="mt-1 text-[14px] text-muted-foreground">{own ? 'Cada tentativa fica aqui, com a data, para ver a evolução até o critério.' : 'As tentativas aparecem aqui quando forem registradas.'}</p>
        {own && (
          <Button className="mt-4" onClick={() => onRegister()}>
            <Plus />
            Registrar a primeira
          </Button>
        )}
        <TestTrainingSets skill={skill} uid={uid} onRegister={onRegister} />
        {own && (state === 'conquistada' || state === 'aguardando') && <UndoConquest skill={skill} onUndo={onUndo} />}
      </div>
    )
  }
  // Uma nota por dia (a melhor), para a evolução até o critério.
  const byDay = new Map()
  const band = assistLabel(entry.best?.assist)
  const comparable = entry.best ? attempts.filter((attempt) => assistLabel(attempt.assist) === band) : []
  for (const attempt of comparable) byDay.set(attempt.date, Math.max(byDay.get(attempt.date) ?? 0, criterionScore(skill, attempt)))
  const values = [...byDay.values()].map((value) => Math.round(value * 100))
  const ordered = attempts.map((attempt, index) => ({ attempt, index })).reverse()
  return (
    <div className="space-y-4">
      {comparable.length > 0 && (
        <div aria-label="Evolução até o critério" className="flex items-end justify-between gap-3 border-b border-border/60 pb-4">
          <div className="min-w-0">
            <p className="flex items-baseline gap-1.5">
              <span className="jf-num text-[2.5rem] leading-[0.85]">{Math.round(entryScore(skill, entry) * 100)}</span>
              <span className="text-base text-muted-foreground">%</span>
            </p>
            <p className="mt-1.5 text-[13px] text-muted-foreground">
              do critério · {comparable.length} {comparable.length === 1 ? 'tentativa' : 'tentativas'} {band ? `com elástico ${band}` : 'sem elástico'}
            </p>
          </div>
          <Sparkline values={values} width={116} height={42} label={`Evolução das últimas ${values.length} datas, em % do critério`} />
        </div>
      )}
      <ul aria-label="Tentativas" className="divide-y divide-border/60">
        {ordered.map(({ attempt, index }) => (
          <AttemptRow key={`${attempt.date}-${index}`} skill={skill} attempt={attempt} today={today} onDelete={own ? () => onDelete(index) : null} />
        ))}
      </ul>
      <TestAttemptMarks skill={skill} entry={entry} />
      <TestTrainingSets skill={skill} uid={uid} onRegister={onRegister} />
      {own && (state === 'conquistada' || state === 'aguardando') && <UndoConquest skill={skill} onUndo={onUndo} />}
    </div>
  )
}

function UndoConquest({ skill, onUndo }) {
  return (
    <ConfirmAction
      className="mt-3 w-full"
      label="Desfazer conquista"
      message={`Desfazer a conquista do ${skill.name}? Ela volta a ficar em progresso${skill.xp ? ` e os ${skill.xp} XP saem` : ''}. As tentativas ficam.`}
      confirmLabel="Desfazer"
      onConfirm={onUndo}
    />
  )
}

// Antes e depois no caminho: pré-requisitos e o que ela libera, tocáveis.
function Path({ before, after, view, linkFor }) {
  const list = (title, items) =>
    items.length > 0 && (
      <section aria-label={title}>
        <h3 className="mb-2 text-[14px] font-semibold text-secondary-foreground">{title}</h3>
        <ul className="divide-y divide-border/60">
          {items.map((item) => {
            const state = view.states?.get(item.id)
            return (
              <li key={item.id}>
                <Link to={linkFor(item)} className="-mx-2 flex min-h-14 items-center gap-3 rounded-2xl px-2 py-2 transition-colors duration-150 ease-out hover:bg-secondary/40 focus-visible:-outline-offset-2">
                  <SkillNode skill={item} state={state} score={entryScore(item, view.progress?.skills[item.id])} size={40} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold">{item.name}</span>
                    <span className="jf-num block text-[15px] text-muted-foreground">{formatTarget(item)}</span>
                  </span>
                  <ChevronRight className="size-5 shrink-0 text-muted-foreground" aria-hidden="true" />
                </Link>
              </li>
            )
          })}
        </ul>
      </section>
    )
  return (
    <div className="space-y-5">
      {list(before.length === 1 ? 'Vem antes' : 'Vêm antes', before)}
      {list(after.length === 1 ? 'Libera a próxima' : 'Libera as próximas', after)}
    </div>
  )
}

// ---------- página ----------

function NotFound({ back }) {
  return (
    <>
      <BackLink to={back.to}>{back.label}</BackLink>
      <h1 className="jf-display mt-4 text-[2.5rem]">Skill não encontrada</h1>
      <p className="mt-2 text-muted-foreground">Ela saiu do mapa ou o link está errado.</p>
    </>
  )
}

function SkillBody({ skill, view, own, coachName, today, uid, isPlacementStart = false, onTechnique, onRegister, onAdd, onDelete, onUndo, linkFor, makeStory }) {
  const [params] = useSearchParams()
  const initialTab = params.get('aba')
  const [openSections, setOpenSections] = useState(() =>
    VALID_SECTIONS.has(initialTab) ? new Set([initialTab]) : new Set(),
  )
  const [mountedSections, setMountedSections] = useState(() =>
    VALID_SECTIONS.has(initialTab) ? new Set([initialTab]) : new Set(),
  )

  const toggle = (id) => {
    setOpenSections((current) => {
      const next = new Set(current)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
    setMountedSections((current) => (current.has(id) ? current : new Set([...current, id])))
  }

  const isOpen = (id) => openSections.has(id)
  const reading = readSkillSummary(skill, view.progress ?? null, {
    state: view.states?.get(skill.id),
    catalog: view.catalog,
    coachSince: view.context?.coachSince ?? null,
    coachName,
    own,
  })

  const before = skill.prereqs.map((id) => view.catalog.byId.get(id)).filter(Boolean)
  const after = (view.catalog.children.get(skill.id) ?? []).map((id) => view.catalog.byId.get(id)).filter(Boolean)
  const attemptsCount = view.progress?.skills[skill.id]?.attempts?.length ?? 0
  const cuesCount = skill.cues?.length ?? 0
  const errorsCount = skill.commonErrors?.length ?? 0
  const progressionsCount = skill.progressions?.length ?? 0
  const pathCount = before.length + after.length

  const howToMeta = skill.media?.loop
    ? `Vídeo · ${cuesCount} ${cuesCount === 1 ? 'dica' : 'dicas'}`
    : `${cuesCount} ${cuesCount === 1 ? 'dica' : 'dicas'}`
  const errorsMeta = `${errorsCount} ${errorsCount === 1 ? 'erro' : 'erros'}`
  const progressionsMeta = `${progressionsCount} ${progressionsCount === 1 ? 'passo' : 'passos'}`
  const historyMeta = attemptsCount > 0
    ? `${attemptsCount} ${attemptsCount === 1 ? 'tentativa' : 'tentativas'}`
    : 'Sem tentativas'
  const pathMeta = `${pathCount} ${pathCount === 1 ? 'degrau' : 'degraus'}`

  return (
    <>
      <SkillOverview
        skill={skill}
        view={view}
        reading={reading}
        own={own}
        isPlacementStart={isPlacementStart}
        onTechnique={onTechnique}
        makeStory={makeStory}
        linkFor={linkFor}
      />

      <section aria-label="Mais sobre a skill" className="jf-surface mt-4 divide-y divide-border/70 overflow-hidden rounded-3xl">
        <SkillSection id="como" title="Como fazer" meta={howToMeta} open={isOpen('como')} onToggle={() => toggle('como')}>
          <HowTo skill={skill} embedded active={isOpen('como')} />
        </SkillSection>

        {errorsCount > 0 && (
          <SkillSection id="erros" title="Erros comuns" meta={errorsMeta} open={isOpen('erros')} onToggle={() => toggle('erros')}>
            <CommonErrorsList items={skill.commonErrors} />
          </SkillSection>
        )}

        {progressionsCount > 0 && (
          <SkillSection id="progressoes" title="Progressões" meta={progressionsMeta} open={isOpen('progressoes')} onToggle={() => toggle('progressoes')}>
            {mountedSections.has('progressoes') && <Progressions skill={skill} own={own} onAdd={onAdd} />}
          </SkillSection>
        )}

        {view.progress && (
          <SkillSection id="historico" title="Histórico" meta={historyMeta} open={isOpen('historico')} onToggle={() => toggle('historico')}>
            <History skill={skill} view={view} today={today} own={own} uid={uid} onRegister={onRegister} onDelete={onDelete} onUndo={onUndo} />
          </SkillSection>
        )}

        {skill.joaoRef && (
          <SkillSection id="joao" title="Na experiência do João" open={isOpen('joao')} onToggle={() => toggle('joao')}>
            <JoaoExperience text={skill.joaoRef} embedded />
          </SkillSection>
        )}

        {pathCount > 0 && (
          <SkillSection id="caminho" title="Vem antes e libera" meta={pathMeta} open={isOpen('caminho')} onToggle={() => toggle('caminho')}>
            <Path before={before} after={after} view={view} linkFor={linkFor} />
          </SkillSection>
        )}
      </section>
    </>
  )
}

// A skill da própria pessoa: registrar tentativa, marcar a conquista (com a animação de passar de fase),
// desfazer, apagar tentativa e levar uma progressão para o treino.
function OwnSkillPage({ skillId }) {
  const own = useOwnSkills()
  const placement = useOwnExplorerPlacement()
  const navigate = useNavigate()
  const today = useToday()
  const view = own.view
  const [sheet, setSheet] = useState(false)
  const [adding, setAdding] = useState(null)
  const [celebration, setCelebration] = useState(null)
  const actions = useSkillActions(own.uid, { catalog: view?.catalog, context: view?.context, onConquest: setCelebration })
  const [status, setStatus] = useState(null) // { text, tone }

  const skill = (view?.catalog ?? own.offlineCatalog)?.byId.get(skillId)
  const back = { to: skill ? `/skills?trilha=${skill.track}` : '/skills', label: 'Skills' }

  if (own.offlineCatalog) {
    if (!skill) return <NotFound back={back} />
    return (
      <>
        <BackLink to={back.to}>{back.label}</BackLink>
        <SkillBody skill={skill} view={{ catalog: own.offlineCatalog }} isPlacementStart={placement.isPlacementStart(skill.id)} linkFor={(item) => `/skills/${item.id}`} />
      </>
    )
  }
  if (own.error) {
    return (
      <>
        <BackLink to={back.to}>{back.label}</BackLink>
        <ErrorBlock message={errorMessage(own.error)} onRetry={own.refetch} />
      </>
    )
  }
  if (!view) {
    return (
      <>
        <BackLink to={back.to}>{back.label}</BackLink>
        <LoadingLine>Abrindo a skill</LoadingLine>
      </>
    )
  }
  if (!skill) return <NotFound back={back} />

  const state = view.states.get(skill.id)
  const entry = view.progress.skills[skill.id]
  const done = state === 'conquistada' || state === 'aguardando'
  const makeStory = () => skillStory(skill, entry, view.context, view.catalog.trackById.get(skill.track))
  const testNow = !done && missingPrereqs(view.catalog, skill, view.progress).length > 0
  const met = !done && criterionMet(skill, entry)
  const coachName = view.context.coachName
  const last = entry?.attempts?.at(-1) ?? null

  const report = (promise, confirmation) =>
    promise.then(
      (result) => {
        const text = result === 'queued' ? SAVED_TEXT.queued : confirmation
        setStatus(text ? { text } : null)
      },
      (error) => {
        setCelebration(null)
        setStatus({ text: errorMessage(error), tone: 'error' })
      },
    )

  function saveAttempt(attempt) {
    setSheet(false)
    setStatus(null)
    report(actions.addAttempt(skill, attempt, { testNow, today }), 'Tentativa registrada.')
  }

  function markConquered() {
    setStatus(null)
    report(actions.conquer(skill, today))
  }

  return (
    <>
      <BackLink to={back.to}>{back.label}</BackLink>
      <SkillBody
        skill={skill}
        view={view}
        own
        isPlacementStart={placement.isPlacementStart(skill.id)}
        coachName={coachName}
        today={today}
        uid={own.uid}
        makeStory={done ? makeStory : null}
        onRegister={(attempt) => setSheet(attempt ?? true)}
        onTechnique={(candidate, checked) => report(actions.confirmTechnique(skill, candidate, checked, today))}
        onAdd={setAdding}
        onDelete={(index) => {
          setStatus(null)
          report(actions.removeAttempt(skill, index))
        }}
        onUndo={() => {
          setStatus(null)
          report(actions.unconquer(skill))
        }}
        linkFor={(item) => `/skills/${item.id}`}
      />

      <CtaBar>
        {status && (
          <p role="status" className={cn('jf-surface-3 mb-2 rounded-2xl px-4 py-3 text-[14px]', status.tone === 'error' ? 'text-destructive' : 'text-secondary-foreground')}>
            {status.text}
          </p>
        )}
        {met ? (
          <div className="flex gap-2">
            <Button variant="secondary" size="icon" className="size-14 shrink-0 rounded-2xl" onClick={() => setSheet(true)} aria-label="Registrar outra tentativa">
              <Plus />
            </Button>
            <Button size="lg" className="h-14 min-w-0 flex-1 text-base" onClick={markConquered}>
              <Check />
              Marcar como conquistada
            </Button>
          </div>
        ) : (
          <Button size="lg" variant={done ? 'secondary' : 'default'} className="h-14 w-full text-base" onClick={() => setSheet(true)}>
            <Plus />
            {testNow ? 'Já consigo? Testar agora' : 'Registrar tentativa'}
          </Button>
        )}
      </CtaBar>

      <AttemptSheet open={Boolean(sheet)} initial={typeof sheet === 'object' ? sheet : null} testNow={testNow} done={done} skill={skill} last={last} today={today} onClose={() => setSheet(false)} onSave={saveAttempt} />
      <AddToProgramSheet exercise={adding} from={`/skills/${skill.id}`} onClose={() => setAdding(null)} />
      {done && celebration && (
        <LevelUp
          data={celebration}
          makeStory={makeStory}
          coachName={coachName}
          onClose={() => setCelebration(null)}
          onMap={() => {
            setCelebration(null)
            navigate(`/skills?trilha=${skill.track}`, { state: { highlight: { conquered: skill.id, unlocked: celebration.unlocks.map((item) => item.id) } } })
          }}
        />
      )}
    </>
  )
}

// A skill de um aluno, vista pelo personal: só leitura, com "Validar" (e desfazer a própria validação).
function CoachSkillPage({ skillId, alunoId }) {
  const { user, profile } = useAuth()
  const today = useToday()
  const student = useStudentSkills(alunoId)
  const view = student.view
  const coach = { uid: user.uid, name: profile.name }
  const validation = useValidationActions(alunoId, coach)
  const [error, setError] = useState(null)
  const first = firstName(student.link.data?.alunoName) || 'Aluno'
  const back = { to: `/alunos/${alunoId}?aba=skills`, label: first }

  if (student.error) {
    return (
      <>
        <BackLink to={back.to}>{back.label}</BackLink>
        <ErrorBlock message={errorMessage(student.error)} onRetry={student.refetch} />
      </>
    )
  }
  if (student.link.isSuccess && !student.active) {
    return (
      <>
        <BackLink to={back.to}>{back.label}</BackLink>
        <h1 className="jf-display mt-4 text-[2.5rem]">Acompanhamento pausado</h1>
        <p className="mt-2 text-muted-foreground">Com o acompanhamento pausado, o mapa de {first} fica fechado para você.</p>
      </>
    )
  }
  if (!view) {
    return (
      <>
        <BackLink to={back.to}>{back.label}</BackLink>
        <LoadingLine>Abrindo a skill</LoadingLine>
      </>
    )
  }
  const skill = view.catalog.byId.get(skillId)
  if (!skill) return <NotFound back={back} />

  const state = view.states.get(skill.id)
  const entry = view.progress.skills[skill.id]
  const mine = entry?.validatedBy?.uid === user.uid
  const run = (promise) => {
    setError(null)
    return promise.catch((err) => setError(errorMessage(err)))
  }

  return (
    <>
      <BackLink to={back.to}>{back.label}</BackLink>
      <SkillBody skill={skill} view={view} own={false} coachName={null} today={today} uid={alunoId} linkFor={(item) => `/skills/${item.id}?aluno=${alunoId}`}
        onTechnique={(candidate, checked) => run(validation.validate(skill, candidate, checked))} />
      {entry?.status === 'aguardando_tecnica' && !mine && error && <ErrorLine>{error}</ErrorLine>}
      {(state === 'aguardando' || (state === 'conquistada' && mine)) && (
        <CtaBar>
          {error && <ErrorLine>{error}</ErrorLine>}
          {state === 'aguardando' ? (
            <Button size="lg" className="h-14 w-full text-base" onClick={() => run(validation.validate(skill))}>
              <Check />
              Validar a conquista de {first}
            </Button>
          ) : (
            <Button size="lg" variant="secondary" className="h-14 w-full text-base" onClick={() => run(validation.undo(skill))}>
              Desfazer a validação
            </Button>
          )}
        </CtaBar>
      )}
    </>
  )
}

// /skills/:skillId (?aluno=<uid> quando o personal abre a skill de um aluno).
export function SkillPage() {
  const { skillId } = useParams()
  const [params] = useSearchParams()
  const alunoId = params.get('aluno')
  return alunoId ? <CoachSkillPage key={`${alunoId}:${skillId}`} skillId={skillId} alunoId={alunoId} /> : <OwnSkillPage key={skillId} skillId={skillId} />
}
