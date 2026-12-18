import { useState } from 'react'
import { Link } from 'react-router'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Check, Eye, EyeOff, RefreshCw, ShieldAlert, X } from 'lucide-react'
import { ErrorBlock, ErrorLine, LoadingLine } from '@/components/Feedback'
import { Notice } from '@/components/Notice'
import { Segmented } from '@/components/Segmented'
import { Spinner } from '@/components/StatusScreen'
import { Button } from '@/components/ui/button'
import { errorMessage } from '@/lib/errors'
import { toMillis } from '@/lib/invite-model'
import { listReportsByStatus, setPostHidden, setReportStatus } from '@/lib/social/moderation'
import { REPORT_REASONS } from '@/lib/social/shared'
import { formatDayMonth } from '@/lib/training/dates'
import { cn, dayMonth, plural } from '@/lib/utils'

const STATUS_OPTIONS = [
  { value: 'aberta', label: 'Abertas' },
  { value: 'resolvida', label: 'Resolvidas' },
  { value: 'descartada', label: 'Descartadas' },
]

const KIND_LABELS = {
  post: 'Publicação',
  perfil: 'Perfil',
  mensagem: 'Mensagem',
}

function ContentSnapshot({ report }) {
  const { target, content, contentError } = report
  if (contentError) {
    return (
      <p className="text-sm text-muted-foreground">
        Não foi possível carregar o documento em <span className="break-all font-mono text-xs">{report.path}</span>.
      </p>
    )
  }
  if (!content) {
    return <p className="text-sm text-muted-foreground">Conteúdo já foi apagado pelo autor.</p>
  }

  if (target.kind === 'post') {
    return (
      <div className="space-y-1.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="font-semibold text-foreground">{content.workoutName || 'Treino'}</p>
          <span
            className={cn(
              'rounded-full px-2.5 py-0.5 text-[11px] font-semibold',
              content.hidden ? 'bg-destructive/15 text-destructive' : 'bg-secondary text-secondary-foreground',
            )}
          >
            {content.hidden ? 'Ocultado' : 'Visível'}
          </span>
        </div>
        <p className="text-xs text-muted-foreground">
          Por {content.authorName || report.ownerUid}
          {content.date ? ` · ${formatDayMonth(content.date)}` : ''}
          {content.sets != null ? ` · ${plural(content.sets, 'série', 'séries')}` : ''}
        </p>
        {content.caption && (
          <p className="whitespace-pre-line break-words text-sm text-secondary-foreground">
            “{content.caption}”
          </p>
        )}
      </div>
    )
  }

  if (target.kind === 'perfil') {
    return (
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="font-semibold text-foreground">{content.name || report.ownerUid}</p>
          <p className="text-xs text-muted-foreground">
            {content.private ? 'Perfil fechado' : 'Perfil aberto'}
          </p>
        </div>
        <Button asChild variant="ghost" size="sm">
          <Link to={`/comunidade/pessoa/${target.profileUid}`}>Abrir perfil</Link>
        </Button>
      </div>
    )
  }

  return (
    <div className="space-y-1">
      {content.authorName && <p className="text-xs font-semibold text-foreground">{content.authorName}</p>}
      <p className="break-words text-sm text-secondary-foreground">
        {content.text || `Documento em ${report.path}`}
      </p>
    </div>
  )
}

function ReportCard({ report, onHidePost, onUpdateStatus, busyKey }) {
  const isPost = report.target?.kind === 'post' && report.content
  const isHidden = Boolean(report.content?.hidden)
  const reasonLabel = REPORT_REASONS[report.reason] ?? report.reason
  const created = dayMonth(toMillis(report.at))
  const busy = busyKey === report.id

  return (
    <li className="jf-surface rounded-3xl p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-full bg-primary/[0.14] px-2.5 py-0.5 text-[12px] font-semibold text-primary">
            {KIND_LABELS[report.kind] ?? report.kind}
          </span>
          <span className="text-sm font-semibold text-foreground">{reasonLabel}</span>
        </div>
        {created && <span className="text-xs text-muted-foreground">{created}</span>}
      </div>

      {report.note && (
        <p className="mt-2.5 break-words text-sm text-secondary-foreground">
          <span className="font-semibold text-foreground">Relato:</span> {report.note}
        </p>
      )}

      <div className="mt-3.5 border-y border-border/70 py-3.5">
        <ContentSnapshot report={report} />
      </div>

      <div className="mt-4 flex flex-wrap gap-2">
        {isPost && (
          <Button
            variant={isHidden ? 'secondary' : 'danger'}
            size="sm"
            disabled={busy}
            onClick={() => onHidePost(report, !isHidden)}
          >
            {busy ? (
              <Spinner className="size-4" />
            ) : isHidden ? (
              <Eye />
            ) : (
              <EyeOff />
            )}
            {isHidden ? 'Reexibir post' : 'Ocultar post'}
          </Button>
        )}

        {report.status === 'aberta' ? (
          <>
            <Button
              size="sm"
              disabled={busy}
              onClick={() => onUpdateStatus(report, 'resolvida')}
            >
              <Check />
              Resolver
            </Button>
            <Button
              variant="ghost"
              size="sm"
              disabled={busy}
              onClick={() => onUpdateStatus(report, 'descartada')}
            >
              <X />
              Descartar
            </Button>
          </>
        ) : (
          <Button
            variant="ghost"
            size="sm"
            disabled={busy}
            onClick={() => onUpdateStatus(report, 'aberta')}
          >
            Reabrir
          </Button>
        )}
      </div>
    </li>
  )
}

export default function ModeracaoPainelContent() {
  const queryClient = useQueryClient()
  const [status, setStatus] = useState('aberta')
  const [busyKey, setBusyKey] = useState(null)
  const [notice, setNotice] = useState('')
  const [actionError, setActionError] = useState(null)

  const query = useQuery({
    queryKey: ['social', 'moderation', status],
    queryFn: () => listReportsByStatus(status),
  })

  const hideMutation = useMutation({
    mutationFn: ({ authorUid, postId, hidden }) => setPostHidden(authorUid, postId, hidden),
    onSuccess: (_, vars) => {
      setActionError(null)
      setNotice(vars.hidden ? 'Post ocultado do feed.' : 'Post visível novamente.')
      queryClient.invalidateQueries({ queryKey: ['social', 'moderation'] })
    },
    onError: (err) => setActionError(errorMessage(err)),
  })

  const statusMutation = useMutation({
    mutationFn: ({ reportId, nextStatus }) => setReportStatus(reportId, nextStatus),
    onSuccess: (_, vars) => {
      setActionError(null)
      const msg =
        vars.nextStatus === 'resolvida'
          ? 'Denúncia marcada como resolvida.'
          : vars.nextStatus === 'descartada'
            ? 'Denúncia descartada.'
            : 'Denúncia reaberta.'
      setNotice(msg)
      queryClient.invalidateQueries({ queryKey: ['social', 'moderation'] })
    },
    onError: (err) => setActionError(errorMessage(err)),
  })

  async function handleHidePost(report, hidden) {
    if (!report.target?.authorUid || !report.target?.postId) return
    setBusyKey(report.id)
    try {
      await hideMutation.mutateAsync({
        authorUid: report.target.authorUid,
        postId: report.target.postId,
        hidden,
      })
    } finally {
      setBusyKey(null)
    }
  }

  async function handleUpdateStatus(report, nextStatus) {
    setBusyKey(report.id)
    try {
      await statusMutation.mutateAsync({ reportId: report.id, nextStatus })
    } finally {
      setBusyKey(null)
    }
  }

  const reports = query.data ?? []

  return (
    <section aria-labelledby="moderacao-heading" className="mt-10 border-t border-border/70 pt-8">
      <div className="mb-4 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <ShieldAlert className="size-5 text-primary" aria-hidden="true" />
          <h2 id="moderacao-heading" className="jf-display text-[2rem] leading-none">
            Moderação
          </h2>
        </div>
        <Button
          variant="ghost"
          size="sm"
          onClick={() => query.refetch()}
          disabled={query.isFetching}
          aria-label="Atualizar denúncias"
        >
          <RefreshCw className={cn('size-4', query.isFetching && 'jf-spin')} aria-hidden="true" />
          Atualizar
        </Button>
      </div>

      <p className="mb-4 text-sm text-muted-foreground">
        Denúncias da comunidade. Só você vê esta fila e pode ocultar publicações.
      </p>

      <Segmented
        label="Filtrar denúncias por estado"
        options={STATUS_OPTIONS}
        value={status}
        onChange={setStatus}
      />

      {notice && (
        <div className="mt-4">
          <Notice onClose={() => setNotice('')}>{notice}</Notice>
        </div>
      )}

      {actionError && (
        <div className="mt-4">
          <ErrorLine>{actionError}</ErrorLine>
        </div>
      )}

      <div className="mt-5">
        {query.isPending ? (
          <LoadingLine>Carregando fila de moderação</LoadingLine>
        ) : query.isError ? (
          <div className="jf-surface rounded-3xl p-5">
            <ErrorBlock message={errorMessage(query.error)} onRetry={() => query.refetch()} />
          </div>
        ) : reports.length === 0 ? (
          <p className="jf-surface rounded-3xl px-5 py-5 text-muted-foreground">
            {status === 'aberta'
              ? 'Nenhuma denúncia aberta.'
              : status === 'resolvida'
                ? 'Nenhuma denúncia resolvida.'
                : 'Nenhuma denúncia descartada.'}
          </p>
        ) : (
          <ul className="space-y-4">
            {reports.map((report) => (
              <ReportCard
                key={report.id}
                report={report}
                busyKey={busyKey}
                onHidePost={handleHidePost}
                onUpdateStatus={handleUpdateStatus}
              />
            ))}
          </ul>
        )}
      </div>
    </section>
  )
}
