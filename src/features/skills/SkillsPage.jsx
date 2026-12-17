import { useEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { ErrorBlock, LoadingLine } from '@/components/Feedback'
import { PageHeader } from '@/components/PageHeader'
import { PillTabs, TabPanel } from '@/components/PillTabs'
import { SkillLevel } from './SkillLevel'
import { errorMessage } from '@/lib/errors'
import { useOwnExplorerPlacement } from '@/lib/explorer/queries'
import { MAP_GROUPS, tracksForGroup } from '@/lib/skills/groups'
import { entryScore, formatTarget, recommendNext } from '@/lib/skills/model'
import { cn } from '@/lib/utils'
import { nextLabelFor, trackColor } from './labels'
import { MapBosses } from './MapBosses'
import { Pictogram } from './Pictogram'
import { useOwnSkills, useSkillProgress, useSkillsCatalog } from './queries'
import { SkillNode } from './SkillNode'
import { MiniTrail, Trail } from './Trail'

const ALL = 'todas'

// Nível, XP até o próximo e a próxima skill recomendada (um toque abre a skill).
export function LevelCard({ view, coachName, linkFor = (skill) => `/skills/${skill.id}`, nextLabel = nextLabelFor(view), className }) {
  const { summary, next } = view
  return (
    <section aria-label="Nível de skills" className={cn('jf-surface rounded-3xl p-3', className)}>
      <SkillLevel summary={summary} coachName={coachName} className="px-2 pb-1 pt-2" />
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
  const done = view.states ? skills.filter((skill) => ['conquistada', 'aguardando'].includes(view.states.get(skill.id))).length : null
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
        <span className="jf-num text-[1.375rem] leading-none text-foreground">{done ?? total}</span>
        {done == null ? ' skills' : <><span className="jf-num text-[1rem] text-muted-foreground">/{total}</span><span className="sr-only"> skills conquistadas</span></>}
      </p>
    </header>
  )
}

// Visão "Todas": a árvore inteira, uma faixa por trilha com a trilha em miniatura. Toque abre a trilha.
export function Overview({ view, onSelect, tracks = view.catalog.tracks, label = 'Todas as trilhas', startByTrack = null }) {
  return (
    <ul className="mt-3 grid min-w-0 grid-cols-1 gap-3" aria-label={label}>
      {tracks.map((track) => {
        const skills = view.catalog.byTrack.get(track.id) ?? []
        const { done, total } = trackCount(view, track)
        const startId = startByTrack?.[track.id]
        const startSkill = startId ? view.catalog.byId.get(startId) : null
        return (
          <li key={track.id}>
            <button
              type="button"
              onClick={() => onSelect(track.id)}
              aria-label={`${track.name}: ${done == null ? `${total} skills` : `${done} de ${total} skills conquistadas`}${startSkill ? `. Seu degrau pelo teste: ${startSkill.name}` : ''}. Abrir a trilha`}
              className="jf-surface jf-press block w-full rounded-3xl p-4 text-left hover:bg-card-raised focus-visible:outline-offset-2"
            >
              <span className="flex items-center gap-3">
                <TrackTile track={track} size={44} />
                <span className="min-w-0 flex-1">
                  <span className="block text-[17px] font-semibold leading-snug">{track.name}</span>
                  <span className="line-clamp-2 text-[13px] leading-snug text-muted-foreground">{track.description}</span>
                </span>
                <span className="shrink-0 text-right">
                  <span className="jf-num text-[1.25rem] leading-none text-foreground">{done ?? total}</span>
                  <span className="jf-num text-[0.9375rem] text-muted-foreground">{done == null ? ' skills' : `/${total}`}</span>
                </span>
                <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
              </span>
              {startSkill && (
                <span className="mt-2.5 inline-flex max-w-full items-center gap-1.5 rounded-full bg-primary/[0.14] px-2.5 py-1 text-xs font-semibold text-primary">
                  <span className="shrink-0">Seu degrau pelo teste</span>
                  <span aria-hidden="true" className="opacity-60">·</span>
                  <span className="truncate font-medium">{startSkill.name}</span>
                </span>
              )}
              <MiniTrail skills={skills} states={view.states} nextId={view.next?.id} className="mt-4 px-1" />
            </button>
          </li>
        )
      })}
    </ul>
  )
}

// Grupo e trilha ficam no endereço, inclusive nos links antigos que trazem só ?trilha=.
export function OpeningQueries({ uid }) {
  useSkillsCatalog()
  useSkillProgress(uid)
  return null
}

export function SkillsPage() {
  const own = useOwnSkills()
  const placement = useOwnExplorerPlacement()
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

  const view = own.view ?? (own.offlineCatalog && { catalog: own.offlineCatalog })
  let body
  if (own.error && !view) body = <ErrorBlock message={errorMessage(own.error)} onRetry={own.refetch} />
  else if (!view) body = <LoadingLine>Abrindo o mapa</LoadingLine>
  else {
    const asked = params.get('trilha')
    const track = view.catalog.trackById.get(asked)
    const allowedGroups = track ? MAP_GROUPS.filter(({ id }) => tracksForGroup([track], id).length) : MAP_GROUPS
    const group = allowedGroups.find(({ id }) => id === params.get('grupo')) ?? allowedGroups[0]
    const all = asked === ALL
    const tracks = all ? view.catalog.tracks : tracksForGroup(view.catalog.tracks, group.id)
    const next = view.states && recommendNext({ ...view.catalog, tracks }, view.states, view.progress?.start)
    const groupView = { ...view, next }
    const nextLabel = 'Treine agora'
    const coachName = view.context?.coachName
    const select = (groupId, trailId) => {
      setHighlight(null)
      setParams({ grupo: groupId, ...(trailId && { trilha: trailId }) }, { replace: true, preventScrollReset: true })
      window.scrollTo({ top: 0 })
    }
    body = (
      <>
        <PillTabs tabs={MAP_GROUPS} value={group.id} onChange={(id) => select(id)} label="Grupos do mapa" idPrefix="grupo" fill
          className="sticky top-[calc(4rem+env(safe-area-inset-top,0px))] z-20 flex-wrap bg-background py-2 max-sm:[&>button]:px-2 max-sm:[&>button]:text-sm" />
        <TabPanel idPrefix="grupo" id={group.id} className="mt-2">
          {track ? (
            <>
              <button type="button" className="jf-press flex min-h-11 items-center gap-1 text-sm font-semibold text-primary" onClick={() => select(group.id)}>
                <ChevronLeft className="size-4" aria-hidden="true" /> Trilhas de {group.label}
              </button>
              <TrackHeader view={view} track={track} />
              <Trail view={groupView} track={track} coachName={coachName} highlight={highlight} nextLabel={nextLabel} placementStarts={placement.startIds} linkFor={(skill) => `/skills/${skill.id}`} />
            </>
          ) : (
            <>
              {own.view && <LevelCard view={groupView} nextLabel={nextLabel} coachName={coachName} />}
              {own.view && <MapBosses view={view} tracks={tracks} />}
              <h2 className="jf-display mt-5 text-[1.75rem]">{all ? 'Todas as trilhas' : `Trilhas de ${group.label}`}</h2>
              <Overview view={groupView} tracks={tracks} label={all ? 'Todas as trilhas' : `Trilhas de ${group.label}`} startByTrack={placement.startByTrack} onSelect={(id) => select(group.id, id)} />
            </>
          )}
        </TabPanel>
      </>
    )
  }

  // Quem ainda não começou lê como funciona; depois, o mapa sobe.
  const fresh = own.view && Object.keys(own.view.progress.skills).length === 0
  return (
    <>
      <PageHeader title="Skills" subtitle={fresh ? 'Escolha um grupo para ver o que treinar primeiro.' : null} />
      {own.offlineCatalog && <p className="mb-3 text-sm text-muted-foreground">Seu progresso aparece quando a internet voltar.</p>}
      {body}
    </>
  )
}
