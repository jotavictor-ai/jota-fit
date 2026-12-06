import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { useWindowVirtualizer } from '@tanstack/react-virtual'
import { ArrowRightLeft, Check, ChevronLeft, ChevronRight, Plus, Search, X } from 'lucide-react'
import { BodyCrop, MuscleThumb } from '@/components/BodyMap'
import { Chip } from '@/components/Chip'
import { ErrorBlock, LoadingLine } from '@/components/Feedback'
import { Button } from '@/components/ui/button'
import { EQUIPMENT, GROUPS } from '@/lib/catalog/muscles'
import { countByGroup, searchIndex } from '@/lib/catalog/search'
import { errorMessage } from '@/lib/errors'
import { CreateExerciseSheet } from './CreateExerciseSheet'
import { useLibrary } from './queries'

const ROW_HEIGHT = 80
const NUMBER = new Intl.NumberFormat('pt-BR')

// Navegar: estado na URL (voltar do exercício devolve a busca e o grupo). Seletor: estado local.
function useUrlFilters() {
  const [params, setParams] = useSearchParams()
  const set = useCallback(
    (patch, { push = false } = {}) => {
      setParams(
        (prev) => {
          const next = new URLSearchParams(prev)
          for (const [key, value] of Object.entries(patch)) {
            if (value == null || value === '' || (Array.isArray(value) && value.length === 0)) next.delete(key)
            else next.set(key, Array.isArray(value) ? value.join(',') : value)
          }
          return next
        },
        { replace: !push },
      )
    },
    [setParams],
  )
  return {
    q: params.get('q') ?? '',
    grupo: params.get('grupo'),
    local: params.get('local'),
    equip: params.get('equip')?.split(',').filter(Boolean) ?? [],
    set,
  }
}

// No seletor a busca não navega: lista nova começa do topo (no modo navegar quem faz isso é o roteador).
// `initial`: filtro de partida (ex.: trocar exercício abre já no mesmo grupo).
function useLocalFilters(initial) {
  const [state, setState] = useState(() => ({ q: '', grupo: null, local: null, equip: [], ...initial }))
  const set = useCallback((patch) => {
    setState((prev) => ({ ...prev, ...patch }))
    window.scrollTo({ top: 0 })
  }, [])
  return { ...state, set }
}

// Distância do topo da página até a lista (a lista virtual rola com a janela).
function useDocumentTop() {
  const [top, setTop] = useState(0)
  const node = useRef(null)
  const ref = useCallback((element) => {
    node.current = element
    if (element) setTop(element.getBoundingClientRect().top + window.scrollY)
  }, [])
  useEffect(() => {
    function measure() {
      if (node.current) setTop(node.current.getBoundingClientRect().top + window.scrollY)
    }
    window.addEventListener('resize', measure)
    return () => window.removeEventListener('resize', measure)
  }, [])
  return [ref, top]
}

function SearchField({ value, onChange, autoFocus }) {
  const input = useRef(null)
  return (
    <div className="relative">
      <Search className="pointer-events-none absolute left-4 top-1/2 size-5 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
      <label htmlFor="busca-exercicio" className="sr-only">
        Buscar exercício
      </label>
      <input
        ref={input}
        id="busca-exercicio"
        type="search"
        enterKeyHint="search"
        autoComplete="off"
        autoCorrect="off"
        spellCheck={false}
        autoFocus={autoFocus}
        placeholder="Supino, puxada, stiff, leg..."
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="h-12 w-full rounded-2xl bg-card pl-12 pr-12 text-base text-foreground shadow-[inset_0_0_0_1px_hsl(var(--input))] transition-shadow duration-150 ease-out placeholder:text-muted-foreground focus-visible:shadow-[inset_0_0_0_1px_hsl(var(--primary))] focus-visible:outline-none [&::-webkit-search-cancel-button]:hidden"
      />
      {value && (
        <button
          type="button"
          aria-label="Limpar busca"
          onClick={() => {
            onChange('')
            input.current?.focus()
          }}
          className="absolute right-0.5 top-1/2 grid size-11 -translate-y-1/2 place-items-center rounded-xl text-muted-foreground hover:text-foreground"
        >
          <X className="size-5" aria-hidden="true" />
        </button>
      )}
    </div>
  )
}

function FilterChips({ filters }) {
  const toggleEquipment = (name) =>
    filters.set({ equip: filters.equip.includes(name) ? filters.equip.filter((item) => item !== name) : [...filters.equip, name] })
  return (
    <div role="group" aria-label="Filtros" className="jf-scroll-x -mx-5 flex gap-2 overflow-x-auto px-5">
      {[
        ['casa', 'Casa'],
        ['academia', 'Academia'],
      ].map(([value, label]) => (
        <Chip key={value} pressed={filters.local === value} onClick={() => filters.set({ local: filters.local === value ? null : value })}>
          {label}
        </Chip>
      ))}
      <span aria-hidden="true" className="mx-1 my-2.5 w-px shrink-0 bg-border" />
      {EQUIPMENT.map((name) => (
        <Chip key={name} pressed={filters.equip.includes(name)} onClick={() => toggleEquipment(name)}>
          {name}
        </Chip>
      ))}
    </div>
  )
}

function GroupGrid({ counts, onSelect }) {
  return (
    <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
      {GROUPS.map((group) => {
        const count = counts[group.name] ?? 0
        return (
          <li key={group.name}>
            <button
              type="button"
              disabled={count === 0}
              onClick={() => onSelect(group.name)}
              className="jf-surface jf-press flex h-full w-full flex-col rounded-[1.625rem] p-2 text-left hover:bg-card-raised disabled:opacity-45"
            >
              <BodyCrop
                view={group.view}
                focus={group.focus}
                primary={group.muscles}
                secondary={group.soft}
                width="100%"
                height={104}
                className="w-full rounded-[1.125rem] bg-[hsl(240_5%_12%)]"
              />
              <span className="jf-display mt-3 px-2 text-[1.5rem] leading-none">{group.name}</span>
              <span className="mb-1.5 mt-1.5 px-2 text-sm text-muted-foreground">
                <span className="jf-num text-base text-foreground">{NUMBER.format(count)}</span> {count === 1 ? 'exercício' : 'exercícios'}
              </span>
            </button>
          </li>
        )
      })}
    </ul>
  )
}

function Row({ item, mode, pickedCount, onPick, pickVerb }) {
  const body = (
    <>
      <MuscleThumb view={item.view} focus={item.focus} primary={item.primary} secondary={item.secondary} size={56} />
      <span className="min-w-0 flex-1">
        <span className="line-clamp-2 font-semibold leading-snug">{item.name}</span>
        <span className="mt-1 block truncate text-[13px] text-muted-foreground">
          {item.custom ? 'Seu exercício · ' : ''}
          {item.group} · {item.equipment}
        </span>
      </span>
    </>
  )
  const className =
    'flex h-full w-full items-center gap-3 rounded-2xl px-3 text-left transition-colors duration-150 ease-out hover:bg-secondary/50 focus-visible:-outline-offset-2'

  if (mode === 'picker') {
    return (
      <button
        type="button"
        onClick={() => onPick(item)}
        className={className}
        aria-label={`${pickVerb} ${item.name}${pickedCount ? `, já está ${pickedCount === 1 ? '1 vez' : `${pickedCount} vezes`} no dia` : ''}`}
      >
        {body}
        {pickedCount ? (
          <span className="jf-num flex h-9 min-w-9 shrink-0 items-center justify-center gap-1 rounded-full bg-primary px-2 text-base text-primary-foreground">
            <Check className="size-4" strokeWidth={3} aria-hidden="true" />
            {pickedCount > 1 && pickedCount}
          </span>
        ) : (
          <span className="grid size-9 shrink-0 place-items-center rounded-full bg-secondary text-foreground">
            {pickVerb === 'Adicionar' ? <Plus className="size-5" aria-hidden="true" /> : <ArrowRightLeft className="size-[18px]" aria-hidden="true" />}
          </span>
        )}
      </button>
    )
  }

  return (
    <Link to={`/treino/exercicio/${encodeURIComponent(item.id)}`} className={className}>
      {body}
      <ChevronRight className="size-5 shrink-0 text-muted-foreground" aria-hidden="true" />
    </Link>
  )
}

function Results({ items, mode, picked, onPick, pickVerb }) {
  const [listRef, top] = useDocumentTop()
  const virtualizer = useWindowVirtualizer({
    count: items.length,
    estimateSize: () => ROW_HEIGHT,
    overscan: 8,
    scrollMargin: top,
  })

  return (
    <div ref={listRef}>
      <ul className="jf-surface relative rounded-3xl" style={{ height: virtualizer.getTotalSize() + 12 }}>
        {virtualizer.getVirtualItems().map((row) => {
          const item = items[row.index]
          return (
            <li
              key={item.id}
              aria-setsize={items.length}
              aria-posinset={row.index + 1}
              className="absolute inset-x-1.5 top-1.5"
              style={{ height: row.size, transform: `translateY(${row.start - top}px)` }}
            >
              <Row item={item} mode={mode} pickedCount={picked?.get(item.id) ?? 0} onPick={onPick} pickVerb={pickVerb} />
            </li>
          )
        })}
      </ul>
    </div>
  )
}

// Biblioteca: busca, filtros, grade de grupos e lista. `mode="picker"`: tocar escolhe (editor, sessão).
export function LibraryView({ mode = 'browse', picked, onPick, onCreated, autoFocus = false, initialFilters, pickVerb = 'Adicionar' }) {
  const urlFilters = useUrlFilters()
  const localFilters = useLocalFilters(initialFilters)
  const filters = mode === 'picker' ? localFilters : urlFilters
  const library = useLibrary()
  const [creating, setCreating] = useState(null) // nome sugerido ao criar

  const filterArgs = useMemo(() => ({ place: filters.local, equipment: filters.equip }), [filters.local, filters.equip])
  const results = useMemo(() => {
    if (!library.data) return []
    if (!filters.q && !filters.grupo) return null // mostra a grade
    return searchIndex(library.data.index, filters.q, { ...filterArgs, group: filters.grupo })
  }, [library.data, filters.q, filters.grupo, filterArgs])
  const counts = useMemo(
    () => (library.data ? countByGroup(searchIndex(library.data.index, '', filterArgs)) : {}),
    [library.data, filterArgs],
  )

  let body
  if (library.isPending) body = <LoadingLine>Abrindo a biblioteca</LoadingLine>
  else if (library.isError && !library.data) body = <ErrorBlock message={errorMessage(library.error)} onRetry={() => library.refetch()} />
  else if (results === null) {
    body = (
      <>
        <GroupGrid counts={counts} onSelect={(grupo) => filters.set({ grupo }, { push: true })} />
        <div className="mt-6 flex justify-center">
          <Button variant="ghost" onClick={() => setCreating('')}>
            <Plus />
            Criar exercício próprio
          </Button>
        </div>
      </>
    )
  } else {
    const label = filters.q
      ? `${NUMBER.format(results.length)} ${results.length === 1 ? 'resultado' : 'resultados'}${filters.grupo ? ` em ${filters.grupo}` : ''}`
      : `${NUMBER.format(results.length)} ${results.length === 1 ? 'exercício' : 'exercícios'}`
    body = (
      <>
        <div className="mb-3 flex min-h-11 items-center justify-between gap-2">
          {filters.grupo ? (
            <Button variant="ghost" size="sm" className="-ml-3" onClick={() => filters.set({ grupo: null })}>
              <ChevronLeft />
              {filters.grupo}
            </Button>
          ) : (
            <span />
          )}
          <p aria-live="polite" className="text-sm text-muted-foreground">
            {label}
          </p>
        </div>
        {results.length > 0 ? (
          <Results items={results} mode={mode} picked={picked} onPick={onPick} pickVerb={pickVerb} />
        ) : (
          <div className="jf-surface rounded-3xl p-6">
            <p className="text-lg font-semibold">Nada com “{filters.q}”</p>
            <p className="mt-1 text-muted-foreground">Tente outro nome ou o apelido da academia. Se não existir, crie o seu.</p>
          </div>
        )}
        {filters.q && (
          <div className="mt-4 flex justify-center">
            <Button variant="ghost" onClick={() => setCreating(filters.q)}>
              <Plus />
              Criar “{filters.q.trim().slice(0, 40)}”
            </Button>
          </div>
        )}
      </>
    )
  }

  return (
    <>
      <div className="sticky top-[calc(4rem+env(safe-area-inset-top,0px))] z-20 -mx-5 bg-background/95 px-5 pb-3 pt-2 backdrop-blur-md">
        <SearchField value={filters.q} onChange={(q) => filters.set({ q })} autoFocus={autoFocus} />
        <div className="mt-3">
          <FilterChips filters={filters} />
        </div>
      </div>
      {library.isError && library.data && (
        <div role="status" className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-secondary/60 px-4 py-2 text-sm text-secondary-foreground">
          <span>{library.ownError ? 'Não consegui atualizar seus exercícios. Exibindo os já carregados.' : 'Não consegui atualizar a biblioteca. Exibindo os exercícios já carregados.'}</span>
          <Button variant="ghost" size="sm" onClick={() => library.refetch()}>Tentar de novo</Button>
        </div>
      )}
      <div className="mt-3">{body}</div>
      {creating !== null && (
        <CreateExerciseSheet
          initialName={creating}
          initialGroup={filters.grupo}
          onClose={() => setCreating(null)}
          onCreated={(exercise) => {
            setCreating(null)
            onCreated?.(exercise)
          }}
        />
      )}
    </>
  )
}
