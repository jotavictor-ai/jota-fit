import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react'
import { useBeforeUnload, useBlocker, useLocation, useNavigate, useSearchParams } from 'react-router'
import { useQueryClient } from '@tanstack/react-query'
import { ArrowDown, ArrowRightLeft, ArrowUp, Check, ChevronLeft, ChevronRight, Copy, Plus, Trash2 } from 'lucide-react'
import { BackLink } from '@/components/BackLink'
import { MuscleThumb } from '@/components/BodyMap'
import { ConfirmAction } from '@/components/ConfirmAction'
import { CtaBar } from '@/components/CtaBar'
import { Notice } from '@/components/Notice'
import { Sheet } from '@/components/Sheet'
import { Spinner } from '@/components/StatusScreen'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useSkillsCatalog } from '@/features/skills/queries'
import { errorMessage } from '@/lib/errors'
import { MAP_GROUPS, tracksForGroup } from '@/lib/skills/groups'
import { openingTrack } from '@/lib/skills/ladder'
import { blockMeta } from '@/lib/program/blocks'
import {
  DAY_SPLITS,
  LIMITS,
  addDay,
  createItem,
  duplicateDay,
  groupPosition,
  groupSize,
  isJoinedWithNext,
  joinWithNext,
  moveDay,
  moveItem,
  programProblem,
  removeDay,
  removeItem,
  sameProgram,
  splitFromNext,
  updateDay,
  updateItem,
} from '@/lib/program/model'
import { saveProgram } from '@/lib/program/programs'
import { settleWrite } from '@/lib/writes'
import { cn } from '@/lib/utils'
import { GroupBadge, Scheme } from './display'
import { ItemSheet } from './ItemSheet'
import { LibraryView } from './LibraryView'
import { trainingKeys } from './queries'

const PlanPickerSheet = lazy(() => import('./PlanPicker').then((module) => ({ default: module.PlanPickerSheet })))

const STATUS_TEXT = {
  dirty: 'Alterações não salvas',
  saving: 'Salvando…',
  saved: 'Salvo',
  queued: 'Salvo neste aparelho. Sobe quando a internet voltar.',
  clean: 'Nada para salvar',
}

function DayTabs({ days, index, onSelect, onAdd }) {
  return (
    <div className="jf-scroll-x -mx-5 flex gap-2 overflow-x-auto px-5 pb-1" role="group" aria-label="Dias do programa">
      {days.map((day, i) => (
        <button
          key={day.id}
          type="button"
          aria-pressed={i === index}
          aria-label={`${day.name || 'Sem nome'}, ${day.items.length} ${day.items.length === 1 ? 'exercício' : 'exercícios'}`}
          onClick={() => onSelect(i)}
          className={cn(
            'jf-press flex h-11 shrink-0 items-center gap-2 rounded-full px-4 text-[15px] font-semibold',
            i === index ? 'bg-primary text-primary-foreground' : 'bg-secondary text-secondary-foreground hover:bg-secondary/70',
          )}
        >
          {day.name || 'Sem nome'}
          <span className={cn('jf-num text-sm', i === index ? 'text-primary-foreground/70' : 'text-muted-foreground')}>{day.items.length}</span>
        </button>
      ))}
      <button
        type="button"
        onClick={onAdd}
        disabled={days.length >= LIMITS.days}
        className="jf-press flex h-11 shrink-0 items-center gap-1.5 rounded-full px-4 text-[15px] font-semibold text-primary shadow-[inset_0_0_0_1px_hsl(var(--primary)/0.4)] disabled:opacity-40"
      >
        <Plus className="size-4" aria-hidden="true" />
        Dia
      </button>
    </div>
  )
}

const selectClass = 'mt-2 h-11 w-full rounded-xl border border-input bg-background px-3 text-base'

function DayLadderFields({ day, onChange }) {
  const catalog = useSkillsCatalog({ enabled: Boolean(day.split) })
  const tracks = catalog.data?.tracks ?? []
  const legs = day.split === 'legs'
  const options = tracksForGroup(tracks, day.split)
  const track = openingTrack(tracks, day.split, day.ladderTrack || options[0]?.id)
  const linked = Boolean(day.ladderTrack && track)
  return (
    <div className="mt-4 border-t border-border pt-4">
      <label htmlFor="dia-grupo" className="block text-sm font-medium text-secondary-foreground">Grupo do dia <span className="font-normal text-muted-foreground">(opcional)</span></label>
      <select id="dia-grupo" className={selectClass} value={day.split ?? ''} onChange={(event) => onChange({ split: event.target.value, ladderTrack: null })}>
        <option value="">Sem grupo</option>
        {MAP_GROUPS.filter(({ id }) => DAY_SPLITS.includes(id)).map(({ id, label }) => <option key={id} value={id}>{label}</option>)}
      </select>
      {day.split && (
        <div className="mt-3">
          {catalog.isError ? (
            <p role="alert" className="text-sm">As trilhas não carregaram. <button type="button" className="min-h-11 font-semibold text-primary" onClick={() => catalog.refetch()}>Tentar de novo</button></p>
          ) : (
            <Button type="button" variant="secondary" disabled={!track} aria-pressed={linked}
              className={cn('w-full justify-start', linked && 'text-primary')} onClick={() => onChange({ ladderTrack: linked ? null : track.id })}>
              {linked ? <Check /> : <Plus />} Começar pelo degrau
            </Button>
          )}
          {legs && linked && (
            <label className="mt-3 block text-sm font-medium">Trilha de pernas
              <select className={selectClass} value={track.id} onChange={(event) => onChange({ ladderTrack: event.target.value })}>
                {options.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
              </select>
            </label>
          )}
          {linked && <p className="mt-2 text-sm text-secondary-foreground">O primeiro exercício acompanha seu degrau em {track.name}.</p>}
          {day.split === 'push' && <p className="mt-2 text-sm text-muted-foreground">O core entra no fim deste treino.</p>}
          {day.split === 'pull' && <p className="mt-2 text-sm text-muted-foreground">A barra fixa fica no treino e o core entra no fim.</p>}
        </div>
      )}
    </div>
  )
}

function EditorRow({ items, index, onOpen, onMove }) {
  const item = items[index]
  const position = groupPosition(items, index)
  return (
    <li className="relative flex items-center gap-1 pr-2">
      {position && (
        <span
          aria-hidden="true"
          className={cn(
            'absolute left-[7px] w-[3px] rounded-full bg-primary',
            position === 'start' && 'bottom-0 top-1/2',
            position === 'middle' && 'inset-y-0',
            position === 'end' && 'bottom-1/2 top-0',
          )}
        />
      )}
      <button
        type="button"
        onClick={onOpen}
        className="flex min-h-[5.25rem] min-w-0 flex-1 items-center gap-3 py-3 pl-4 text-left focus-visible:-outline-offset-2"
      >
        <MuscleThumb view={item.ex.view} focus={item.ex.focus} primary={item.ex.primary} secondary={item.ex.secondary} size={52} />
        <span className="min-w-0 flex-1">
          <span className="line-clamp-2 font-semibold leading-snug">{item.ex.name}</span>
          <span className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] text-muted-foreground">
            <Scheme item={item} />
            {item.restSec > 0 && <span>· {item.restSec} s</span>}
            {item.block && <span className="text-primary">{blockMeta(item.block)?.label}</span>}
            {position === 'start' && <GroupBadge size={groupSize(items, index)} />}
          </span>
        </span>
      </button>
      <div className="flex shrink-0 flex-col">
        <button
          type="button"
          aria-label={`Subir ${item.ex.name}`}
          disabled={index === 0}
          onClick={() => onMove(-1)}
          className="grid size-11 place-items-center rounded-xl text-muted-foreground hover:text-foreground disabled:opacity-30"
        >
          <ArrowUp className="size-[18px]" aria-hidden="true" />
        </button>
        <button
          type="button"
          aria-label={`Descer ${item.ex.name}`}
          disabled={index === items.length - 1}
          onClick={() => onMove(1)}
          className="grid size-11 place-items-center rounded-xl text-muted-foreground hover:text-foreground disabled:opacity-30"
        >
          <ArrowDown className="size-[18px]" aria-hidden="true" />
        </button>
      </div>
    </li>
  )
}

// Editor: rascunho local; "Salvar" grava o documento inteiro. Abrir a biblioteca empilha ?adicionar=<dia>
// no histórico: o voltar do celular fecha o seletor sem sair do editor. `start`: o rascunho já com o exercício
// de "Adicionar ao meu treino" ({ days, dayId, text }), ainda não salvo.
export function ProgramEditor({ ownerUid, programId, isNew, initial, alternate = false, readyToSave = false, start = null, author, title, subtitle, back }) {
  const navigate = useNavigate()
  const location = useLocation()
  const [params, setParams] = useSearchParams()
  const queryClient = useQueryClient()
  const [draft, setDraft] = useState(() => (start ? { ...initial, days: start.days } : initial))
  const [baseline, setBaseline] = useState(isNew ? null : initial)
  const [saving, setSaving] = useState(null) // rascunho que está sendo gravado
  const [dayIndex, setDayIndex] = useState(() => {
    const days = start?.days ?? initial.days
    return Math.max(0, days.findIndex((day) => day.id === (start?.dayId ?? params.get('dia'))))
  })
  const [included, setIncluded] = useState(() => start?.text ?? null)
  const [editing, setEditing] = useState(null) // índice do item aberto na folha
  // "Salvo" sobrevive à troca de /treino/novo para /treino/editar/:id depois da primeira gravação.
  const [status, setStatus] = useState(() => location.state?.saved ?? null) // saved | queued
  const [error, setError] = useState(null)
  const [flash, setFlash] = useState(null) // retorno do seletor
  const [plansOpen, setPlansOpen] = useState(false)
  const dirtyRef = useRef(false)
  const allowLeaveRef = useRef(false)
  const mountedRef = useRef(true)
  // A próxima gravação cria o documento (programa novo, ou criação recusada pelo servidor).
  const createRef = useRef(isNew)

  // Gravando, a referência é o que foi para a gravação: digitar no meio continua "não salvo".
  // Programa novo que ninguém tocou não pede confirmação para sair.
  // Problema de validação (ex.: link de vídeo inválido) também conta: o "Salvar" mostra o motivo.
  const reference = saving ?? baseline
  const pristine = isNew && reference == null && sameProgram(draft, initial)
  const changed = reference == null ? !pristine : !sameProgram(draft, reference)
  const dirty = changed || (!pristine && programProblem(draft) != null)
  const day = draft.days[Math.min(dayIndex, draft.days.length - 1)]
  const addingTo = params.get('adicionar')
  const pickerDay = addingTo ? draft.days.find((item) => item.id === addingTo) : null

  useEffect(() => {
    dirtyRef.current = dirty
  }, [dirty])

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
    }
  }, [])

  // O ?incluir= já entrou no rascunho: sai do endereço (recarregar não inclui de novo).
  useEffect(() => {
    if (!params.has('incluir')) return
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev)
        next.delete('incluir')
        return next
      },
      { replace: true },
    )
  }, [params, setParams])

  // Sair (outra tela) com alteração pendente pede confirmação; mudar só a busca (?adicionar) não.
  const blocker = useBlocker(({ currentLocation, nextLocation }) => {
    if (allowLeaveRef.current) {
      allowLeaveRef.current = false
      return false
    }
    return dirtyRef.current && currentLocation.pathname !== nextLocation.pathname
  })
  useBeforeUnload((event) => {
    if (dirtyRef.current) event.preventDefault()
  })

  const picked = useMemo(() => {
    const counts = new Map()
    for (const item of pickerDay?.items ?? []) counts.set(item.exerciseId, (counts.get(item.exerciseId) ?? 0) + 1)
    return counts
  }, [pickerDay])

  function change(updater) {
    setDraft((prev) => updater(prev))
    setError(null)
  }

  function changeDay(index, patch) {
    change((prev) => ({ ...prev, days: updateDay(prev.days, index, patch) }))
  }

  function changeItems(index, updater) {
    change((prev) => ({ ...prev, days: updateDay(prev.days, index, { items: updater(prev.days[index].items) }) }))
  }

  const currentIndex = draft.days.indexOf(day)

  function openPicker() {
    setFlash(null)
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev)
        next.set('adicionar', day.id)
        return next
      },
      { replace: false },
    )
  }

  function closePicker() {
    if (location.key !== 'default') navigate(-1)
    else
      setParams(
        (prev) => {
          const next = new URLSearchParams(prev)
          next.delete('adicionar')
          return next
        },
        { replace: true },
      )
  }

  function pick(exercise) {
    const target = draft.days.findIndex((item) => item.id === addingTo)
    if (target < 0) return
    const count = draft.days[target].items.length
    if (count >= LIMITS.items) {
      setFlash({ text: `Limite de ${LIMITS.items} exercícios por dia.`, tone: 'error' })
      return
    }
    changeItems(target, (items) => [...items, createItem(exercise)])
    setFlash({ text: exercise.name, added: true })
  }

  async function save() {
    if (saving) return
    const problem = programProblem(draft)
    if (problem) {
      setError(problem)
      return
    }
    const snapshot = draft
    const creating = createRef.current
    setSaving(snapshot)
    setError(null)
    try {
      const { clean, commit } = saveProgram({ ownerUid, programId, program: snapshot, isNew: creating, author })
      createRef.current = false
      const result = await settleWrite(commit, {
        // Recusado depois de já estar "salvo neste aparelho": volta a ser alteração não salva, com o motivo.
        onLateError: (err) => {
          if (creating) createRef.current = true
          setBaseline(null)
          setStatus(null)
          setError(errorMessage(err))
          queryClient.invalidateQueries({ queryKey: alternate ? trainingKeys.alternates(ownerUid) : trainingKeys.active(ownerUid) })
          if (!creating) queryClient.invalidateQueries({ queryKey: trainingKeys.program(ownerUid, programId) })
        },
      })
      // O programa salvo vai direto para o cache (a tela de edição abre sem reler); o ativo relê.
      const key = trainingKeys.program(ownerUid, programId)
      if (creating) {
        queryClient.setQueryData(key, { id: programId, ...clean, createdBy: author.uid, createdByName: author.name })
      } else {
        queryClient.setQueryData(key, (old) => (old ? { ...old, ...clean } : old))
      }
      queryClient.invalidateQueries({ queryKey: alternate ? trainingKeys.alternates(ownerUid) : trainingKeys.active(ownerUid) })
      const saved = { name: clean.name, goal: clean.goal ?? '', ...(clean.plan && { plan: clean.plan }), days: clean.days }
      setBaseline(saved)
      // Quem editou durante a gravação mantém o que digitou.
      setDraft((current) => (current === snapshot ? saved : current))
      setStatus(result)
      if (isNew && mountedRef.current) {
        allowLeaveRef.current = true
        const query = new URLSearchParams(params)
        query.delete('adicionar')
        query.delete('alternativo')
        query.delete('modelo')
        if (day) query.set('dia', day.id)
        navigate(`/treino/editar/${programId}?${query}`, { replace: true, state: { saved: result } })
      }
    } catch (err) {
      if (creating) createRef.current = true
      setError(errorMessage(err))
    } finally {
      setSaving(null)
    }
  }

  // Confirmação de saída: vale também com a biblioteca aberta (tocar no logo, no avatar...).
  const leaveSheet = (
    <Sheet
      open={blocker.state === 'blocked'}
      onClose={() => blocker.reset?.()}
      title="Sair sem salvar?"
      subtitle="As alterações deste programa ficam só aqui e se perdem."
    >
      <div className="grid gap-2 pt-2">
        <Button size="lg" onClick={() => blocker.reset?.()}>
          Continuar editando
        </Button>
        <Button size="lg" variant="danger" onClick={() => blocker.proceed?.()}>
          Sair sem salvar
        </Button>
      </div>
    </Sheet>
  )

  // ---------- seletor (biblioteca) ----------
  if (pickerDay) {
    const count = pickerDay.items.length
    return (
      <>
        <header className="mb-4 mt-4">
          <h1 className="jf-display text-[2.25rem] leading-[0.95]">Adicionar ao {pickerDay.name}</h1>
          <p className="mt-1.5 text-sm text-muted-foreground">
            Toque no exercício para adicionar. {count} {count === 1 ? 'exercício' : 'exercícios'} no dia.
          </p>
        </header>
        <LibraryView mode="picker" picked={picked} onPick={pick} onCreated={pick} autoFocus />
        <CtaBar>
          <div className="jf-surface-3 flex items-center gap-3 rounded-2xl p-2 pl-4">
            <p
              role="status"
              className={cn('flex min-w-0 flex-1 items-center gap-2 text-sm', flash?.tone === 'error' ? 'text-destructive' : 'text-foreground')}
            >
              {flash?.added && <Check className="size-4 shrink-0 text-primary" strokeWidth={3} aria-hidden="true" />}
              {flash?.added && <span className="sr-only">Adicionado:</span>}
              <span className="truncate">{flash?.text ?? <span className="text-muted-foreground">Nada adicionado ainda</span>}</span>
            </p>
            <Button onClick={closePicker} className="shrink-0">
              Pronto
            </Button>
          </div>
        </CtaBar>
        {leaveSheet}
      </>
    )
  }

  // ---------- editor ----------
  const items = day?.items ?? []
  const statusKey = saving ? 'saving' : dirty ? 'dirty' : (status ?? 'clean')

  return (
    <>
      <BackLink to={back.to}>{back.label}</BackLink>
      <header className="mb-6 mt-3">
        <h1 className="jf-display text-[2.75rem] leading-[0.95]">{title}</h1>
        {subtitle && <p className="mt-2 text-muted-foreground">{subtitle}</p>}
        {!alternate && ownerUid === author.uid && (
          <Button variant="secondary" size="sm" className="mt-3" onClick={() => setPlansOpen(true)}>
            <ArrowRightLeft />
            {isNew ? 'Escolher plano pronto' : 'Trocar por plano pronto'}
          </Button>
        )}
      </header>
      {included && <Notice onClose={() => setIncluded(null)}>{included}</Notice>}

      <div className="jf-surface grid gap-4 rounded-3xl p-5">
        <div>
          <label htmlFor="programa-nome" className="block text-sm font-medium text-secondary-foreground">
            Nome do programa
          </label>
          <Input
            id="programa-nome"
            className="mt-2"
            maxLength={LIMITS.programName}
            autoCapitalize="sentences"
            placeholder="Ex.: Hipertrofia, bloco 1"
            value={draft.name}
            onChange={(event) => change((prev) => ({ ...prev, name: event.target.value }))}
          />
        </div>
        <div>
          <label htmlFor="programa-objetivo" className="block text-sm font-medium text-secondary-foreground">
            Objetivo <span className="font-normal text-muted-foreground">(opcional)</span>
          </label>
          <Input
            id="programa-objetivo"
            className="mt-2"
            maxLength={LIMITS.goal}
            autoCapitalize="sentences"
            placeholder="Ex.: ganhar massa nas pernas"
            value={draft.goal ?? ''}
            onChange={(event) => change((prev) => ({ ...prev, goal: event.target.value }))}
          />
        </div>
      </div>

      <section aria-labelledby="dias-titulo" className="mt-8">
        <h2 id="dias-titulo" className="jf-display mb-3 text-[1.75rem]">
          Dias
        </h2>
        <DayTabs
          days={draft.days}
          index={currentIndex}
          onSelect={setDayIndex}
          onAdd={() => {
            change((prev) => ({ ...prev, days: addDay(prev.days) }))
            setDayIndex(draft.days.length)
          }}
        />

        {!day ? (
          <div className="jf-surface mt-4 rounded-3xl p-6">
            <p className="text-lg font-semibold">Nenhum dia ainda</p>
            <p className="mt-1 text-muted-foreground">Toque em “Dia” para criar o Treino A.</p>
          </div>
        ) : (
          <div id="dia-painel" role="region" aria-label={`Editando ${day.name || 'dia sem nome'}`} className="mt-4">
            <div className="jf-surface rounded-3xl p-5">
              <div className="grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] gap-3">
                <div>
                  <label htmlFor="dia-nome" className="block text-sm font-medium text-secondary-foreground">
                    Nome do dia
                  </label>
                  <Input
                    id="dia-nome"
                    className="mt-2"
                    maxLength={LIMITS.dayName}
                    value={day.name}
                    onChange={(event) => changeDay(currentIndex, { name: event.target.value })}
                  />
                </div>
                <div>
                  <label htmlFor="dia-foco" className="block text-sm font-medium text-secondary-foreground">
                    Foco
                  </label>
                  <Input
                    id="dia-foco"
                    className="mt-2"
                    maxLength={LIMITS.focus}
                    autoCapitalize="sentences"
                    placeholder="Ex.: Peito e tríceps"
                    value={day.focus}
                    onChange={(event) => changeDay(currentIndex, { focus: event.target.value })}
                  />
                </div>
              </div>
              <DayLadderFields day={day} onChange={(patch) => changeDay(currentIndex, patch)} />
              <div className="-mx-2 mt-3 flex flex-wrap items-center">
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label="Mover dia para a esquerda"
                  disabled={currentIndex === 0}
                  onClick={() => {
                    change((prev) => ({ ...prev, days: moveDay(prev.days, currentIndex, -1) }))
                    setDayIndex(currentIndex - 1)
                  }}
                >
                  <ChevronLeft />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label="Mover dia para a direita"
                  disabled={currentIndex === draft.days.length - 1}
                  onClick={() => {
                    change((prev) => ({ ...prev, days: moveDay(prev.days, currentIndex, 1) }))
                    setDayIndex(currentIndex + 1)
                  }}
                >
                  <ChevronRight />
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  className="px-3"
                  disabled={draft.days.length >= LIMITS.days}
                  onClick={() => {
                    change((prev) => ({ ...prev, days: duplicateDay(prev.days, currentIndex) }))
                    setDayIndex(currentIndex + 1)
                  }}
                >
                  <Copy />
                  Duplicar
                </Button>
                <span className="flex-1" />
                <ConfirmAction
                  key={day.id}
                  size="sm"
                  className="px-3 shadow-none hover:bg-destructive/10"
                  panelClassName="mx-2 mt-2 basis-full"
                  icon={Trash2}
                  label="Excluir"
                  message={`Excluir o ${day.name || 'dia'}${items.length ? ` e os ${items.length} exercícios dele` : ''}?`}
                  confirmLabel="Excluir dia"
                  onConfirm={() => {
                    change((prev) => ({ ...prev, days: removeDay(prev.days, currentIndex) }))
                    setDayIndex(Math.max(0, currentIndex - 1))
                  }}
                />
              </div>
            </div>

            {items.length > 0 && (
              <ol aria-label={`Exercícios do ${day.name}`} className="jf-surface mt-3 divide-y divide-border/70 overflow-hidden rounded-3xl">
                {items.map((item, index) => (
                  <EditorRow
                    key={item.id}
                    items={items}
                    index={index}
                    onOpen={() => setEditing(index)}
                    onMove={(direction) => changeItems(currentIndex, (list) => moveItem(list, index, direction).items)}
                  />
                ))}
              </ol>
            )}

            <Button size="lg" variant={items.length ? 'secondary' : 'default'} className="mt-3 w-full" onClick={openPicker}>
              <Plus />
              Adicionar exercício
            </Button>
          </div>
        )}
      </section>

      <CtaBar>
        <div className="jf-surface-3 flex items-center gap-3 rounded-2xl p-2 pl-4">
          <p role="status" className={cn('min-w-0 flex-1 text-sm', statusKey === 'dirty' ? 'text-primary' : 'text-muted-foreground')}>
            {error ? <span className="text-destructive">{error}</span> : STATUS_TEXT[statusKey]}
          </p>
          <Button onClick={save} disabled={Boolean(saving) || (!dirty && !error && !(readyToSave && isNew && baseline === null))} className="shrink-0">
            {saving && <Spinner className="size-[18px] text-primary-foreground" />}
            Salvar
          </Button>
        </div>
      </CtaBar>

      <ItemSheet
        open={editing != null}
        items={items}
        index={editing}
        dayName={day?.name ?? ''}
        onClose={() => setEditing(null)}
        onUpdate={(patch) => changeItems(currentIndex, (list) => updateItem(list, editing, patch))}
        onMove={(direction) => {
          const moved = moveItem(items, editing, direction)
          changeItems(currentIndex, () => moved.items)
          setEditing(moved.index)
        }}
        onToggleJoin={() =>
          changeItems(currentIndex, (list) => (isJoinedWithNext(list, editing) ? splitFromNext(list, editing) : joinWithNext(list, editing)))
        }
        onRemove={() => {
          changeItems(currentIndex, (list) => removeItem(list, editing))
          setEditing(null)
        }}
      />

      {leaveSheet}

      {plansOpen && (
        <Suspense fallback={null}>
          <PlanPickerSheet
            open={plansOpen}
            onClose={() => setPlansOpen(false)}
            uid={ownerUid}
            author={author}
            currentPlanId={draft.plan ?? null}
            onApplied={() => {
              allowLeaveRef.current = true
              navigate('/treino', { replace: true })
            }}
          />
        </Suspense>
      )}
    </>
  )
}
