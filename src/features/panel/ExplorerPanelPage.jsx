import { useMemo, useState } from 'react'
import { RefreshCw } from 'lucide-react'
import { BackLink } from '@/components/BackLink'
import { ErrorBlock, LoadingLine } from '@/components/Feedback'
import { PageHeader } from '@/components/PageHeader'
import { Segmented } from '@/components/Segmented'
import { Button } from '@/components/ui/button'
import { useSkillsCatalog } from '@/features/skills/queries'
import { errorMessage } from '@/lib/errors'
import {
  PANEL_PERIODS,
  aggregateExplorerStats,
  formatInt,
  formatPct,
  formatRangeCaption,
  fortalezaToday,
  periodRange,
} from '@/lib/explorer/stats'
import { cn, plural } from '@/lib/utils'
import { ActivityChart } from './ActivityChart'
import { useExplorerStats } from './queries'

const VISIBLE_PAGES = 8

function MetricTile({ value, label, tone = 'default' }) {
  const color = tone === 'gold'
    ? 'text-primary'
    : tone === 'accent'
      ? 'text-accent'
      : 'text-foreground'
  return (
    <div className="flex min-w-0 flex-col-reverse">
      <dt className="mt-1.5 text-[13px] leading-tight text-muted-foreground">{label}</dt>
      <dd>
        <span className={cn('jf-num text-[2.25rem] leading-none', color)}>
          {formatInt(value)}
        </span>
      </dd>
    </div>
  )
}

function RateTile({ value, label, detail }) {
  return (
    <div className="min-w-0">
      <dt className="text-[13px] text-muted-foreground">{label}</dt>
      <dd className="mt-1 flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
        <span className="jf-num text-[1.75rem] leading-none text-foreground">{value}</span>
        <span className="jf-tabular text-[12px] text-muted-foreground">{detail}</span>
      </dd>
    </div>
  )
}

function PanelEmpty({ rangeCaption, periodId, onChangePeriod, onRefresh, refreshing }) {
  const nextPeriod = periodId === '7d' ? { id: '30d', label: 'Ver 30 dias' }
    : periodId === '30d' ? { id: '8w', label: 'Ver 8 semanas' }
      : null

  return (
    <section className="jf-surface mt-5 rounded-3xl p-5 sm:p-6">
      <div className="flex items-center justify-between gap-4">
        <h2 className="jf-display min-w-0 text-[1.85rem] leading-[1.05]">Sem acessos neste período</h2>
        <svg
          viewBox="0 0 100 70"
          width="100"
          height="70"
          aria-hidden="true"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
          className="h-auto w-[4.5rem] shrink-0 text-muted-foreground/80 sm:w-24"
        >
          <path d="M14 58h72" />
          <rect x="20" y="42" width="11" height="16" rx="2.5" fill="hsl(var(--card-raised))" />
          <rect x="37" y="33" width="11" height="25" rx="2.5" fill="hsl(var(--card-raised))" />
          <rect x="54" y="25" width="11" height="33" rx="2.5" fill="hsl(var(--card-raised))" />
          <rect x="71" y="16" width="11" height="42" rx="2.5" fill="hsl(var(--card-raised))" stroke="hsl(var(--primary))" />
          <circle cx="76.5" cy="9.5" r="3" fill="hsl(var(--accent))" stroke="none" />
        </svg>
      </div>
      <p className="mt-2.5 max-w-[54ch] text-[15px] leading-relaxed text-muted-foreground">
        Nenhuma visita, clique, teste ou conta nova registrada de {rangeCaption}. Quando chegarem acessos nas páginas públicas da calistenia, os números aparecem aqui.
      </p>
      <div className="mt-5 flex flex-wrap items-center gap-2.5">
        {nextPeriod && (
          <Button variant="secondary" size="sm" onClick={() => onChangePeriod(nextPeriod.id)}>
            {nextPeriod.label}
          </Button>
        )}
        <Button variant="ghost" size="sm" onClick={onRefresh} disabled={refreshing}>
          <RefreshCw className={cn('size-4', refreshing && 'jf-spin')} aria-hidden="true" />
          Atualizar
        </Button>
      </div>
    </section>
  )
}

function OriginsSection({ origins, totalVisits }) {
  const maxVisits = Math.max(1, ...origins.map((item) => item.visita))

  return (
    <section aria-labelledby="origens-titulo" className="jf-surface rounded-3xl p-5">
      <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="origens-titulo" className="text-[15px] font-semibold">
          Por origem
        </h2>
        <span className="jf-tabular text-[13px] text-muted-foreground">
          {plural(origins.length, 'origem ativa', 'origens ativas')}
        </span>
      </div>

      <ul className="divide-y divide-border/70">
        {origins.map((origin) => {
          const barScale = origin.visita > 0 ? Math.max(0.04, origin.visita / maxVisits) : 0
          return (
            <li key={origin.key} className="py-3.5 first:pt-0 last:pb-0">
              <div className="flex items-baseline justify-between gap-3">
                <div className="flex min-w-0 flex-wrap items-center gap-2">
                  <span className="font-semibold leading-snug text-foreground">{origin.label}</span>
                  {origin.subtitle && (
                    <span className="rounded-full bg-secondary px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
                      {origin.subtitle}
                    </span>
                  )}
                </div>
                <div className="jf-tabular flex shrink-0 items-baseline gap-2">
                  <span className="jf-num text-[1.35rem] leading-none text-foreground">
                    {formatInt(origin.visita)}
                  </span>
                  {totalVisits > 0 && (
                    <span className="text-[12px] text-muted-foreground">{formatPct(origin.share)}</span>
                  )}
                </div>
              </div>

              <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-secondary/80" aria-hidden="true">
                <div
                  className="h-full origin-left rounded-full bg-primary"
                  style={{ transform: `scaleX(${barScale})` }}
                />
              </div>

              <p className="jf-tabular mt-2 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[13px] text-muted-foreground">
                <span className={origin.clique > 0 ? 'text-foreground/85' : 'text-muted-foreground/65'}>
                  {plural(origin.clique, 'clique', 'cliques')}
                </span>
                <span aria-hidden="true" className="text-muted-foreground/50">·</span>
                <span className={origin.teste > 0 ? 'text-foreground/85' : 'text-muted-foreground/65'}>
                  {plural(origin.teste, 'teste', 'testes')}
                </span>
                <span aria-hidden="true" className="text-muted-foreground/50">·</span>
                <span className={origin.conta > 0 ? 'font-medium text-accent' : 'text-muted-foreground/65'}>
                  {plural(origin.conta, 'conta nova', 'contas novas')}
                </span>
              </p>
            </li>
          )
        })}
      </ul>
    </section>
  )
}

function PagesSection({ pages }) {
  const [expanded, setExpanded] = useState(false)
  const shown = expanded ? pages : pages.slice(0, VISIBLE_PAGES)

  return (
    <section aria-labelledby="paginas-titulo" className="jf-surface rounded-3xl p-5">
      <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="paginas-titulo" className="text-[15px] font-semibold">
          Por página
        </h2>
        <span className="jf-tabular text-[13px] text-muted-foreground">
          {plural(pages.length, 'página', 'páginas')}
        </span>
      </div>

      <ul className="divide-y divide-border/70">
        {shown.map((page) => (
          <li key={page.pageKey} className="py-3.5 first:pt-0 last:pb-0">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="font-semibold leading-snug text-foreground [overflow-wrap:anywhere]">{page.label}</p>
                <p className="mt-0.5 text-[12px] text-muted-foreground">{page.kind}</p>
              </div>
              <div className="shrink-0 text-right">
                <span className="jf-num block text-[1.35rem] leading-none text-foreground">
                  {formatInt(page.visita)}
                </span>
                <span className="text-[11px] text-muted-foreground">
                  {page.visita === 1 ? 'visita' : 'visitas'}
                </span>
              </div>
            </div>

            <p className="jf-tabular mt-2 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[13px] text-muted-foreground">
              <span className={page.clique > 0 ? 'text-foreground/85' : 'text-muted-foreground/65'}>
                {plural(page.clique, 'clique', 'cliques')}
              </span>
              <span aria-hidden="true" className="text-muted-foreground/50">·</span>
              <span className={page.teste > 0 ? 'text-foreground/85' : 'text-muted-foreground/65'}>
                {plural(page.teste, 'teste', 'testes')}
              </span>
              {page.conta > 0 && (
                <>
                  <span aria-hidden="true" className="text-muted-foreground/50">·</span>
                  <span className="font-medium text-accent">
                    {plural(page.conta, 'conta nova', 'contas novas')}
                  </span>
                </>
              )}
            </p>
          </li>
        ))}
      </ul>

      {pages.length > VISIBLE_PAGES && (
        <Button
          variant="ghost"
          size="sm"
          className="-ml-2 mt-3"
          onClick={() => setExpanded((current) => !current)}
          aria-expanded={expanded}
        >
          {expanded ? 'Mostrar menos' : `Ver todas as ${pages.length} páginas`}
        </Button>
      )}
    </section>
  )
}

export default function ExplorerPanelPage() {
  const [periodId, setPeriodId] = useState('7d')
  const today = fortalezaToday()
  const range = useMemo(() => periodRange(periodId, today), [periodId, today])
  const statsQuery = useExplorerStats(range.start)
  const catalogQuery = useSkillsCatalog()

  const view = useMemo(
    () => aggregateExplorerStats(statsQuery.data ?? [], { periodId, today, catalog: catalogQuery.data ?? null }),
    [statsQuery.data, periodId, today, catalogQuery.data],
  )

  const rangeCaption = formatRangeCaption(range.start, range.end)
  const chartTitle = range.mode === 'week' ? 'Visitas por semana' : 'Visitas por dia'

  return (
    <div className="overflow-x-clip">
      <div className="flex items-center justify-between gap-2">
        <BackLink to="/perfil">Perfil</BackLink>
        <Button
          variant="ghost"
          size="sm"
          className="mt-2"
          onClick={() => statsQuery.refetch()}
          disabled={statsQuery.isFetching}
          aria-label="Atualizar contagem do painel"
        >
          <RefreshCw className={cn('size-4', statsQuery.isFetching && 'jf-spin')} aria-hidden="true" />
          Atualizar
        </Button>
      </div>

      <PageHeader
        title="Mapa da calistenia"
        subtitle={`${rangeCaption} · contagem anônima`}
      />

      <Segmented
        label="Período do painel"
        options={PANEL_PERIODS}
        value={periodId}
        onChange={setPeriodId}
      />

      {statsQuery.isError ? (
        <div className="jf-surface mt-5 rounded-3xl p-5">
          <ErrorBlock message={errorMessage(statsQuery.error)} onRetry={() => statsQuery.refetch()} />
        </div>
      ) : statsQuery.isPending ? (
        <div className="mt-5">
          <LoadingLine>Carregando contagem do mapa</LoadingLine>
        </div>
      ) : !view.hasData ? (
        <PanelEmpty
          rangeCaption={rangeCaption}
          periodId={periodId}
          onChangePeriod={setPeriodId}
          onRefresh={() => statsQuery.refetch()}
          refreshing={statsQuery.isFetching}
        />
      ) : (
        <div className="mt-5 space-y-4">
          <section aria-label="Números do período" className="jf-surface rounded-3xl p-5">
            <dl className="grid grid-cols-2 gap-x-4 gap-y-5 sm:grid-cols-4">
              <MetricTile value={view.totals.visita} label={view.totals.visita === 1 ? 'visita' : 'visitas'} tone="gold" />
              <MetricTile value={view.totals.clique} label={view.totals.clique === 1 ? 'clique no botão' : 'cliques no botão'} />
              <MetricTile value={view.totals.teste} label={view.totals.teste === 1 ? 'teste feito' : 'testes feitos'} />
              <MetricTile
                value={view.totals.conta}
                label={view.totals.conta === 1 ? 'conta nova' : 'contas novas'}
                tone={view.totals.conta > 0 ? 'accent' : 'default'}
              />
            </dl>

            <dl className="mt-5 grid grid-cols-2 gap-4 border-t border-border/70 pt-4">
              <RateTile
                value={formatPct(view.rates.cliquePorVisita)}
                label="Clique / visita"
                detail={view.totals.visita > 0 ? `${formatInt(view.totals.clique)} de ${formatInt(view.totals.visita)}` : 'sem visitas'}
              />
              <RateTile
                value={formatPct(view.rates.contaPorClique)}
                label="Conta / clique"
                detail={view.totals.clique > 0 ? `${formatInt(view.totals.conta)} de ${formatInt(view.totals.clique)}` : 'sem cliques'}
              />
            </dl>
          </section>

          <section aria-labelledby="grafico-titulo" className="jf-surface rounded-3xl p-5">
            <h2 id="grafico-titulo" className="mb-3 text-[15px] font-semibold">
              {chartTitle}
            </h2>
            <ActivityChart
              key={`${periodId}-${range.start}`}
              series={view.series}
              mode={range.mode}
              peak={view.peak}
              totalContas={view.totals.conta}
            />
          </section>

          <OriginsSection origins={view.origins} totalVisits={view.totals.visita} />

          <PagesSection key={`${periodId}-pages`} pages={view.pages} />

          <p className="px-1 text-[13px] text-muted-foreground">
            Leitura somente dos contadores anônimos. Nenhum dado pessoal de quem visitou entra neste painel.
          </p>
        </div>
      )}
    </div>
  )
}
