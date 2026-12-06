import { Link } from 'react-router'
import { ChevronRight, Trophy } from 'lucide-react'
import { EmptyState } from '@/components/EmptyState'
import { BackLink } from '@/components/BackLink'
import { PageHeader } from '@/components/PageHeader'
import { ErrorBlock, LoadingLine } from '@/components/Feedback'
import { Spinner } from '@/components/StatusScreen'
import { Button } from '@/components/ui/button'
import { useAuth } from '@/features/auth/AuthProvider'
import { errorMessage } from '@/lib/errors'
import { formatMonth, formatWeekday, monthKey } from '@/lib/training/dates'
import { formatDuration, formatVolume } from '@/lib/training/format'
import { plural } from '@/lib/utils'
import { useSessionHistory } from './queries'

function byMonth(sessions) {
  const groups = []
  for (const session of sessions) {
    const month = monthKey(session.date)
    const last = groups.at(-1)
    if (last?.month === month) last.sessions.push(session)
    else groups.push({ month, sessions: [session] })
  }
  return groups
}

// Sem carga (calistenia, tempo), o volume seria "0 kg": vale o número de séries.
function SessionRow({ session }) {
  const prs = session.prs?.length ?? 0
  const volume = session.totals?.volumeKg ?? 0
  const sets = session.totals?.sets ?? 0
  return (
    <li>
      <Link
        to={`/treino/resumo/${session.id}`}
        className="flex min-h-[4.5rem] items-center gap-4 px-4 py-3 transition-colors duration-150 ease-out hover:bg-secondary/40 focus-visible:-outline-offset-2"
      >
        <span className="flex w-11 shrink-0 flex-col items-center">
          <span className="jf-num text-[1.75rem] leading-none">{Number(session.date.slice(8, 10))}</span>
          <span className="mt-1 text-[12px] text-muted-foreground">{formatWeekday(session.date)}</span>
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate font-semibold">{session.dayName}</span>
          <span className="mt-0.5 block text-[13px] text-muted-foreground">
            {[formatDuration(session.durationSec), volume > 0 ? formatVolume(volume) : plural(sets, 'série', 'séries'), session.retro ? 'registrado depois' : null]
              .filter((part) => part && part !== '–')
              .join(' · ')}
          </span>
        </span>
        {prs > 0 && (
          <span className="inline-flex h-7 shrink-0 items-center gap-1 rounded-full bg-primary/[0.14] px-2.5 text-[13px] font-semibold text-primary">
            <Trophy className="size-3.5" strokeWidth={2.25} aria-hidden="true" />
            {prs}
            <span className="sr-only">{prs === 1 ? 'recorde' : 'recordes'}</span>
          </span>
        )}
        <ChevronRight className="size-5 shrink-0 text-muted-foreground" aria-hidden="true" />
      </Link>
    </li>
  )
}

// /treino/historico — sessões concluídas por mês (orderBy date desc, índice simples), em páginas.
export function HistoryPage() {
  const { user } = useAuth()
  const history = useSessionHistory(user.uid)

  let body
  if (history.isPending) body = <LoadingLine>Carregando o histórico</LoadingLine>
  else if (history.isError && !history.isFetchNextPageError) body = <ErrorBlock message={errorMessage(history.error)} onRetry={() => history.refetch()} />
  else {
    const sessions = history.data.pages.flatMap((page) => page.sessions)
    if (!sessions.length && !history.hasNextPage) {
      body = (
        <EmptyState title="Nenhum treino concluído ainda" action={
          <Button asChild variant="secondary"><Link to="/treino">Abrir meu treino</Link></Button>
        }>
          Ao concluir um treino, você pode voltar aqui para consultar as séries e os recordes.
        </EmptyState>
      )
    } else {
      body = (
        <>
          {byMonth(sessions).map((group) => (
            <section key={group.month} aria-labelledby={`mes-${group.month}`} className="mb-6">
              <h2 id={`mes-${group.month}`} className="jf-display mb-3 text-[1.5rem]">
                {formatMonth(group.month)}
              </h2>
              <ul className="jf-surface divide-y divide-border/70 overflow-hidden rounded-3xl">
                {group.sessions.map((session) => (
                  <SessionRow key={session.id} session={session} />
                ))}
              </ul>
            </section>
          ))}
          {history.isFetchNextPageError ? (
            <ErrorBlock message={errorMessage(history.error)} onRetry={() => history.fetchNextPage()} />
          ) : history.hasNextPage && (
            <Button variant="secondary" className="w-full" onClick={() => history.fetchNextPage()} disabled={history.isFetchingNextPage}>
              {history.isFetchingNextPage && <Spinner className="size-4" />}
              Carregar mais
            </Button>
          )}
        </>
      )
    }
  }

  return (
    <>
      <BackLink to="/treino">Treino</BackLink>
      <PageHeader title="Histórico" subtitle="Seus treinos concluídos, em ordem de data." />
      {body}
    </>
  )
}
