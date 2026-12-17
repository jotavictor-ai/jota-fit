import { useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router'
import { Check, ChevronRight, Clock3, Crown, Lock, Plus, Trash2, X } from 'lucide-react'
import { BackLink } from '@/components/BackLink'
import { BodyPair, MuscleThumb } from '@/components/BodyMap'
import { ConfirmAction } from '@/components/ConfirmAction'
import { CtaBar } from '@/components/CtaBar'
import { ErrorBlock, ErrorLine, LoadingLine } from '@/components/Feedback'
import { PillTabs, TabPanel } from '@/components/PillTabs'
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
import { TechConfirmation } from './TechChecklist'
import { TestAttemptMarks, TestTrainingSets } from './TestTrainingSets'
import { Unbroken } from './Unbroken'
import './skill-page.css'

const TABS = [
  { id: 'como', label: 'Como fazer' },
  { id: 'progressoes', label: 'Progressões' },
  { id: 'historico', label: 'Histórico' },
]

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
      className="jf-surface mt-3 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 rounded-2xl px-4 py-3 sm:mt-0"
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
function SkillOverview({ skill, view, reading, own, uid, isPlacementStart, onRegister, onTechnique, makeStory, linkFor }) {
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
          className="jf-skill-stage relative grid h-[164px] w-full place-items-center overflow-hidden rounded-3xl sm:h-[204px]"
        >
          <div className="pointer-events-none absolute left-3 top-3 z-[2]">
            <StatePill state={state} />
          </div>
          {skill.boss && (
            <span className="pointer-events-none absolute right-3 top-3 z-[2] inline-flex h-6 items-center gap-1 rounded-full bg-primary px-2.5 text-[12px] font-semibold text-primary-foreground">
              <Crown className="size-3.5" strokeWidth={2.4} aria-hidden="true" />
              Chefão
            </span>
          )}
          {skill.pose ? (
            <PoseFigure
              skill={skill}
              state={poseState}
              idSuffix={`-hero-${skill.id}`}
              className="jf-skill-stage-figure size-[144px] sm:size-[172px]"
            />
          ) : (
            <SkillNode skill={skill} state={state} score={reading.fraction} size={96} />
          )}
        </div>

        <div className="mt-3 flex min-w-0 flex-col justify-between sm:mt-0">
          <div>
            <h1 className="jf-display text-[2.125rem] leading-[0.98] [overflow-wrap:anywhere] sm:text-[2.5rem]">
              <Unbroken text={skill.name} />
            </h1>
            {subtitle && <p className="mt-1 text-[14px] text-muted-foreground">{subtitle}</p>}
            <p className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] text-muted-foreground">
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
        <TestAttemptMarks skill={skill} entry={entry} />
        <TestTrainingSets skill={skill} uid={uid} onRegister={onRegister} />
      </CriterionBar>
    </div>
  )
}

// ---------- abas ----------

function NumberedCard({ title, items }) {
  return (
    <section aria-label={title} className="jf-surface rounded-3xl p-5">
      <h2 className="text-[15px] font-semibold">{title}</h2>
      <ol className="mt-3 space-y-3">
        {items.map((item, index) => (
          <li key={index} className="flex gap-3">
            <span className="jf-num grid size-8 shrink-0 place-items-center rounded-full bg-primary/[0.14] text-[17px] text-primary" aria-hidden="true">
              {index + 1}
            </span>
            <p className="pt-1 text-[15px] leading-relaxed text-secondary-foreground">{item}</p>
          </li>
        ))}
      </ol>
    </section>
  )
}

function SkillMuscles({ skill, offline }) {
  const { primary, secondary } = skill.muscles
  const label = (list) => list.map((muscle) => MUSCLE_LABELS[muscle] ?? muscle).join(', ')
  return (
    <section aria-label="Músculos" className="jf-surface rounded-3xl p-5">
      <h2 className="text-[15px] font-semibold">Músculos</h2>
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

export function HowTo({ skill }) {
  const online = useOnline()
  const offline = !online && Boolean(skill.media?.loop)
  return (
    <div className="grid grid-cols-1 gap-3">
      <div className="grid gap-3 sm:grid-cols-[repeat(auto-fit,minmax(16rem,1fr))]">
        {offline ? (
          <div className="grid content-start gap-2">
            <MediaSlot skill={skill} offline />
            <SkillMuscles skill={skill} offline />
          </div>
        ) : <MediaSlot skill={skill} />}
        <NumberedCard title="Dicas de execução" items={skill.cues} />
      </div>
      <section aria-label="Erros comuns" className="jf-surface rounded-3xl p-5">
        <h2 className="text-[15px] font-semibold">Erros comuns</h2>
        <ul className="mt-3 space-y-3">
          {skill.commonErrors.map((item) => (
            <li key={item} className="flex gap-3">
              <span className="grid size-8 shrink-0 place-items-center rounded-full bg-destructive/[0.12] text-destructive" aria-hidden="true">
                <X className="size-4" strokeWidth={2.6} />
              </span>
              <p className="pt-1 text-[15px] leading-relaxed text-secondary-foreground">{item}</p>
            </li>
          ))}
        </ul>
      </section>
      {!offline && <SkillMuscles skill={skill} />}
    </div>
  )
}

// Passos que levam até a skill: exercícios do catálogo (abrem o exercício; "Adicionar ao meu treino") e, quando
// não há exercício no catálogo, o passo por escrito.
function Progressions({ skill, own, onAdd }) {
  const catalog = useCatalog()
  const exercises = skill.progressions.filter((step) => step.exercise)
  const texts = skill.progressions.filter((step) => step.text)
  return (
    <div className="grid grid-cols-1 gap-3">
      <p className="px-1 text-[15px] text-muted-foreground">O que treinar para chegar lá, do mais fácil para o mais difícil.</p>
      {exercises.length > 0 && catalog.isPending && <LoadingLine>Abrindo os exercícios</LoadingLine>}
      {catalog.data &&
        exercises.map((step) => {
          const exercise = catalog.data.byId.get(step.exercise)
          if (!exercise) return null
          return (
            <section key={step.exercise} aria-label={exercise.name} className="jf-surface overflow-hidden rounded-3xl">
              <Link
                to={`/treino/exercicio/${exercise.id}?skill=${skill.id}`}
                className="flex min-h-[5.25rem] items-center gap-3 py-3 pl-3 pr-3 transition-colors duration-150 ease-out hover:bg-secondary/40 focus-visible:-outline-offset-2"
              >
                <MuscleThumb view={exercise.view} focus={exercise.focus} primary={exercise.primary} secondary={exercise.secondary} size={56} />
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold leading-snug [overflow-wrap:anywhere]">{exercise.name}</span>
                  <span className="mt-0.5 block text-[13px] text-muted-foreground">
                    {exercise.group} · {exercise.equipment}
                  </span>
                </span>
                <ChevronRight className="size-5 shrink-0 text-muted-foreground" aria-hidden="true" />
              </Link>
              {own && (
                <div className="px-3 pb-3">
                  <Button variant="secondary" className="w-full" onClick={() => onAdd(exercise)}>
                    <Plus />
                    Adicionar ao meu treino
                  </Button>
                </div>
              )}
            </section>
          )
        })}
      {catalog.isError && exercises.length > 0 && <ErrorBlock message={errorMessage(catalog.error)} onRetry={() => catalog.refetch()} />}
      {texts.length > 0 && (
        <section aria-label="Outros passos" className="jf-surface rounded-3xl p-5">
          <h2 className="text-[15px] font-semibold">{exercises.length ? 'Também ajuda' : 'Passos'}</h2>
          <ul className="mt-3 space-y-2.5">
            {texts.map((step) => (
              <li key={step.text} className="flex gap-3 text-[15px] leading-relaxed text-secondary-foreground">
                <span className="mt-[0.6rem] size-1.5 shrink-0 rounded-full bg-primary" aria-hidden="true" />
                {step.text}
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}

function AttemptRow({ skill, attempt, today, onDelete }) {
  const [confirm, setConfirm] = useState(false)
  const meets = meetsCriterion(skill, attempt)
  return (
    <li className="px-5 py-3">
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

function History({ skill, view, today, own, onRegister, onDelete, onUndo }) {
  const entry = view.progress.skills[skill.id]
  const attempts = entry?.attempts ?? []
  const state = view.states.get(skill.id)
  if (!attempts.length) {
    return (
      <div className="jf-surface rounded-3xl p-6">
        <p className="text-lg font-semibold">Nenhuma tentativa ainda</p>
        <p className="mt-1 text-muted-foreground">{own ? 'Cada tentativa fica aqui, com a data, para ver a evolução até o critério.' : 'As tentativas aparecem aqui quando forem registradas.'}</p>
        {own && (
          <Button className="mt-5" onClick={() => onRegister()}>
            <Plus />
            Registrar a primeira
          </Button>
        )}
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
    <div className="grid grid-cols-1 gap-3">
      {comparable.length > 0 && <section aria-label="Evolução até o critério" className="jf-surface flex items-end justify-between gap-3 rounded-3xl py-4 pl-5 pr-4">
        <div className="min-w-0">
          <p className="flex items-baseline gap-1.5">
            <span className="jf-num text-[2.75rem] leading-[0.85]">{Math.round(entryScore(skill, entry) * 100)}</span>
            <span className="text-lg text-muted-foreground">%</span>
          </p>
          <p className="mt-2 text-[13px] text-muted-foreground">
            do critério · {comparable.length} {comparable.length === 1 ? 'tentativa' : 'tentativas'} {band ? `com elástico ${band}` : 'sem elástico'}
          </p>
        </div>
        <Sparkline values={values} width={120} height={44} label={`Evolução das últimas ${values.length} datas, em % do critério`} />
      </section>}
      <ul aria-label="Tentativas" className="jf-surface divide-y divide-border/70 rounded-3xl">
        {ordered.map(({ attempt, index }) => (
          <AttemptRow key={`${attempt.date}-${index}`} skill={skill} attempt={attempt} today={today} onDelete={own ? () => onDelete(index) : null} />
        ))}
      </ul>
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
function Path({ skill, view, linkFor }) {
  const before = skill.prereqs.map((id) => view.catalog.byId.get(id)).filter(Boolean)
  const after = (view.catalog.children.get(skill.id) ?? []).map((id) => view.catalog.byId.get(id)).filter(Boolean)
  if (!before.length && !after.length) return null
  const list = (title, items) =>
    items.length > 0 && (
      <section aria-label={title}>
        <h2 className="mb-2 px-1 text-[15px] font-semibold text-secondary-foreground">{title}</h2>
        <ul className="jf-surface divide-y divide-border/70 overflow-hidden rounded-3xl">
          {items.map((item) => {
            const state = view.states?.get(item.id)
            return (
              <li key={item.id}>
                <Link to={linkFor(item)} className="flex min-h-16 items-center gap-3 px-4 py-2.5 transition-colors duration-150 ease-out hover:bg-secondary/40 focus-visible:-outline-offset-2">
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
    <div className="mt-8 grid grid-cols-1 gap-6">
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
  const [params, setParams] = useSearchParams()
  const tabs = view.progress ? TABS : TABS.filter((item) => item.id !== 'historico')
  const tab = tabs.some((item) => item.id === params.get('aba')) ? params.get('aba') : 'como'
  const reading = readSkillSummary(skill, view.progress ?? null, {
    state: view.states?.get(skill.id),
    catalog: view.catalog,
    coachSince: view.context?.coachSince ?? null,
    coachName,
    own,
  })
  return (
    <>
      <SkillOverview
        skill={skill}
        view={view}
        reading={reading}
        own={own}
        uid={uid}
        isPlacementStart={isPlacementStart}
        onRegister={onRegister}
        onTechnique={onTechnique}
        makeStory={makeStory}
        linkFor={linkFor}
      />
      <JoaoExperience text={skill.joaoRef} />
      <PillTabs
        tabs={tabs}
        value={tab}
        onChange={(id) => {
          const next = new URLSearchParams(params)
          if (id === 'como') next.delete('aba')
          else next.set('aba', id)
          setParams(next, { replace: true, preventScrollReset: true })
        }}
        label="Detalhes da skill"
        idPrefix="skill"
        className="mt-6"
        fill
      />
      <TabPanel idPrefix="skill" id={tab} className="mt-4">
        {tab === 'como' && <HowTo skill={skill} />}
        {tab === 'progressoes' && <Progressions skill={skill} own={own} onAdd={onAdd} />}
        {tab === 'historico' && <History skill={skill} view={view} today={today} own={own} onRegister={onRegister} onDelete={onDelete} onUndo={onUndo} />}
      </TabPanel>
      <Path skill={skill} view={view} linkFor={linkFor} />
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
  return alunoId ? <CoachSkillPage skillId={skillId} alunoId={alunoId} /> : <OwnSkillPage key={skillId} skillId={skillId} />
}
