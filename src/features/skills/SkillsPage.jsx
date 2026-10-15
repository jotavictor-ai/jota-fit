import { useEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router'
import { ChevronRight } from 'lucide-react'
import { ErrorBlock, LoadingLine } from '@/components/Feedback'
import { PageHeader } from '@/components/PageHeader'
import { ProgressRing } from '@/components/ProgressRing'
import { errorMessage } from '@/lib/errors'
import { entryScore, formatTarget } from '@/lib/skills/model'
import { cn } from '@/lib/utils'
import { nextLabelFor, trackColor } from './labels'
import { Pictogram } from './Pictogram'
import { useOwnSkills } from './queries'
import { SkillNode } from './SkillNode'
import { MiniTrail, Trail } from './Trail'

const ALL = 'todas'

// Nível, XP até o próximo e a próxima skill recomendada (um toque abre a skill).
export function LevelCard({ view, coachName, linkFor = (skill) => `/skills/${skill.id}`, className }) {
  const { summary, next } = view
  const nextLabel = nextLabelFor(view)
  return (
    <section aria-label="Seu nível" className={cn('jf-surface rounded-3xl p-3', className)}>
      <div className="flex items-center gap-3.5 px-1.5 pt-1.5">
        <ProgressRing value={summary.ratio} size={52} stroke={4.5} label={`Nível ${summary.level}: ${summary.inLevel} de ${summary.needed} XP para o próximo`}>
          <span className="jf-num text-[1.375rem] leading-none">{summary.level}</span>
        </ProgressRing>
        <div className="min-w-0 flex-1">
          <p className="jf-display text-[1.625rem] leading-none">Nível {summary.level}</p>
          <p className="mt-1 text-[13px] leading-snug text-muted-foreground">
            <span className="jf-num text-[15px] text-foreground">{summary.inLevel}</span> de {summary.needed} XP para o {summary.level + 1}
          </p>
          {summary.pendingXp > 0 && (
            <p className="text-[13px] leading-snug text-primary">
              +{summary.pendingXp} XP quando {coachName || 'o personal'} validar
            </p>
          )}
        </div>
        <p className="shrink-0 pr-1 text-right">
          <span className="jf-num block text-[1.625rem] leading-none">
            {summary.conquered + summary.pending}
            <span className="text-[1.0625rem] text-muted-foreground">/{summary.total}</span>
          </span>
          <span className="mt-1 block text-[12px] text-muted-foreground">skills</span>
        </p>
      </div>
      {next && (
        <Link
          to={linkFor(next)}
          aria-label={`${nextLabel}: ${next.name}, ${formatTarget(next)}`}
          className="jf-press mt-3 flex items-center gap-3 rounded-2xl bg-secondary/70 py-2.5 pl-2.5 pr-2 hover:bg-secondary focus-visible:outline-offset-2"
        >
          <SkillNode skill={next} state={view.states.get(next.id)} score={entryScore(next, view.progress.skills[next.id])} size={48} />
          <span className="min-w-0 flex-1">
            <span className="line-clamp-2 font-semibold leading-snug">{next.name}</span>
            <span className="mt-1 flex items-center gap-2">
              <span className="jf-num text-[15px] leading-none text-secondary-foreground">{formatTarget(next)}</span>
              <span className="inline-flex h-6 items-center rounded-full bg-primary px-2.5 text-[12px] font-bold leading-none text-primary-foreground">{nextLabel}</span>
            </span>
          </span>
          <ChevronRight className="size-5 shrink-0 text-muted-foreground" aria-hidden="true" />
        </Link>
      )}
    </section>
  )
}

// Pílulas das trilhas (Todas + uma por trilha, com o pictograma), fixas no topo ao rolar o mapa.
export function TrackTabs({ tracks, value, onChange, label = 'Trilhas', className }) {
  const refs = useRef({})
  const strip = useRef(null)
  const options = [{ id: ALL, short: 'Todas' }, ...tracks]

  // A pílula escolhida fica no meio da faixa (trocar de trilha pelo card de "Todas" também), sem rolar a página.
  useEffect(() => {
    const pill = refs.current[value]
    const container = strip.current
    if (!pill || !container) return
    container.scrollTo({ left: Math.max(0, pill.offsetLeft - (container.clientWidth - pill.clientWidth) / 2) })
  }, [value])

  function move(index) {
    const next = options[(index + options.length) % options.length]
    refs.current[next.id]?.focus()
    onChange(next.id)
  }

  return (
    <div
      ref={strip}
      role="tablist"
      aria-label={label}
      className={cn(
        'jf-scroll-x sticky top-[calc(4rem+env(safe-area-inset-top,0px))] z-20 -mx-5 flex gap-2 overflow-x-auto bg-background/90 px-5 py-2.5 backdrop-blur-md md:flex-wrap md:overflow-x-visible',
        className,
      )}
    >
      {options.map((option, index) => {
        const selected = option.id === value
        return (
          <button
            key={option.id}
            ref={(node) => {
              refs.current[option.id] = node
            }}
            type="button"
            role="tab"
            aria-selected={selected}
            tabIndex={selected ? 0 : -1}
            onClick={() => onChange(option.id)}
            onKeyDown={(event) => {
              if (event.key === 'ArrowRight') move(index + 1)
              else if (event.key === 'ArrowLeft') move(index - 1)
              else return
              event.preventDefault()
            }}
            className={cn(
              'jf-press flex h-11 shrink-0 items-center gap-2 rounded-full text-[15px] font-semibold',
              option.icon ? 'pl-3 pr-4' : 'px-5',
              selected ? 'bg-primary text-primary-foreground' : 'bg-secondary text-secondary-foreground hover:bg-secondary/70',
            )}
          >
            {option.icon && <Pictogram icon={option.icon} className="size-5" />}
            {option.short}
          </button>
        )
      })}
    </div>
  )
}

function TrackTile({ track, size = 48 }) {
  return (
    <span
      aria-hidden="true"
      className="grid shrink-0 place-items-center rounded-2xl"
      style={{ width: size, height: size, color: trackColor(track), backgroundColor: trackColor(track, 0.12), boxShadow: `inset 0 0 0 1px ${trackColor(track, 0.2)}` }}
    >
      <Pictogram icon={track.icon} style={{ width: size * 0.6, height: size * 0.6 }} className="size-auto" />
    </span>
  )
}

function trackCount(view, track) {
  const skills = view.catalog.byTrack.get(track.id) ?? []
  const done = skills.filter((skill) => ['conquistada', 'aguardando'].includes(view.states.get(skill.id))).length
  return { done, total: skills.length }
}

export function TrackHeader({ view, track }) {
  const { done, total } = trackCount(view, track)
  return (
    <header className="mb-3 mt-5 flex items-center gap-3">
      <TrackTile track={track} />
      <div className="min-w-0 flex-1">
        <h2 className="jf-display text-[1.875rem] leading-none">{track.name}</h2>
        <p className="mt-1 text-[14px] leading-snug text-muted-foreground">{track.description}</p>
      </div>
      <p className="shrink-0 self-start pt-1 text-right">
        <span className="jf-num text-[1.375rem] leading-none text-foreground">{done}</span>
        <span className="jf-num text-[1rem] text-muted-foreground">/{total}</span>
        <span className="sr-only"> skills conquistadas</span>
      </p>
    </header>
  )
}

// Visão "Todas": a árvore inteira, uma faixa por trilha com a trilha em miniatura. Toque abre a trilha.
export function Overview({ view, onSelect }) {
  return (
    <ul className="mt-5 grid grid-cols-1 gap-3" aria-label="Todas as trilhas">
      {view.catalog.tracks.map((track) => {
        const skills = view.catalog.byTrack.get(track.id) ?? []
        const { done, total } = trackCount(view, track)
        return (
          <li key={track.id}>
            <button
              type="button"
              onClick={() => onSelect(track.id)}
              aria-label={`${track.name}: ${done} de ${total} skills conquistadas. Abrir a trilha`}
              className="jf-surface jf-press block w-full rounded-3xl p-4 text-left hover:bg-card-raised focus-visible:outline-offset-2"
            >
              <span className="flex items-center gap-3">
                <TrackTile track={track} size={44} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[17px] font-semibold leading-snug">{track.name}</span>
                  <span className="line-clamp-2 text-[13px] leading-snug text-muted-foreground">{track.description}</span>
                </span>
                <span className="shrink-0 text-right">
                  <span className="jf-num text-[1.25rem] leading-none text-foreground">{done}</span>
                  <span className="jf-num text-[0.9375rem] text-muted-foreground">/{total}</span>
                </span>
              </span>
              <MiniTrail skills={skills} states={view.states} nextId={view.next?.id} className="mt-4 px-1" />
            </button>
          </li>
        )
      })}
    </ul>
  )
}

// /skills: o mapa de fases da calistenia. Nível e próxima skill no topo, as trilhas em pílulas fixas e o
// caminho da trilha escolhida (ou a árvore inteira em "Todas"). A trilha fica no endereço (?trilha=).
export function SkillsPage() {
  const own = useOwnSkills()
  const location = useLocation()
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  // Volta da conquista ("Ver no mapa"): a conquistada assenta e as desbloqueadas acendem, uma vez (trocar de
  // trilha encerra o destaque).
  const [highlight, setHighlight] = useState(() => location.state?.highlight ?? null)

  useEffect(() => {
    if (location.state?.highlight) navigate(`${location.pathname}${location.search}`, { replace: true, state: null })
  }, [location.state, location.pathname, location.search, navigate])

  useEffect(() => {
    if (!highlight || !own.view) return
    const node = document.getElementById(`skill-${highlight.conquered}`)
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    node?.scrollIntoView({ block: 'center', behavior: reduced ? 'auto' : 'smooth' })
  }, [highlight, own.view])

  const { view } = own
  let body
  if (own.error) body = <ErrorBlock message={errorMessage(own.error)} onRetry={own.refetch} />
  else if (!view) body = <LoadingLine>Abrindo o mapa</LoadingLine>
  else {
    const asked = params.get('trilha')
    const trackId = asked === ALL || view.catalog.trackById.has(asked) ? asked : (view.next?.track ?? view.catalog.tracks[0].id)
    const track = view.catalog.trackById.get(trackId)
    const coachName = view.context.coachName
    // A trilha escolhida fica no endereço: sem ela, vale a da próxima recomendada (que muda com as conquistas).
    const select = (id) => {
      setHighlight(null)
      setParams({ trilha: id }, { replace: true, preventScrollReset: true })
      if (id !== ALL && trackId === ALL) window.scrollTo({ top: 0 })
    }
    body = (
      <>
        <LevelCard view={view} coachName={coachName} />
        <TrackTabs tracks={view.catalog.tracks} value={trackId} onChange={select} className="mt-4" />
        {trackId === ALL ? (
          <Overview view={view} onSelect={select} />
        ) : (
          <>
            <TrackHeader view={view} track={track} />
            <Trail
              view={view}
              track={track}
              coachName={coachName}
              highlight={highlight}
              nextLabel={nextLabelFor(view)}
              linkFor={(skill) => `/skills/${skill.id}`}
            />
          </>
        )}
      </>
    )
  }

  // Quem ainda não começou lê como funciona; depois, o mapa sobe.
  const fresh = view && Object.keys(view.progress.skills).length === 0
  return (
    <>
      <PageHeader title="Skills" subtitle={fresh ? 'Cada skill tem um critério. Bateu, ela fica dourada e libera a próxima.' : null} />
      {body}
    </>
  )
}
