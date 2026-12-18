import { useState } from 'react'
import { Flag, Trash2 } from 'lucide-react'
import { ConfirmAction } from '@/components/ConfirmAction'
import { ErrorLine } from '@/components/Feedback'
import { Sheet } from '@/components/Sheet'
import { Spinner } from '@/components/StatusScreen'
import { Button } from '@/components/ui/button'
import { errorMessage } from '@/lib/errors'
import { REPORT_REASONS, reportContent } from '@/lib/social/shared'
import { cn } from '@/lib/utils'

const REASON_ENTRIES = Object.entries(REPORT_REASONS)
const REPORT_NOTE_MAX = 300

function MessageActionsBody({
  message,
  messagePath,
  myUid,
  canDelete,
  canReport,
  onDelete,
  onClose,
  onReported,
}) {
  const [mode, setMode] = useState('menu') // 'menu' | 'report'
  const [reason, setReason] = useState('ofensivo')
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)

  async function handleDelete() {
    setError(null)
    setBusy(true)
    try {
      await onDelete(message)
      onClose()
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  async function handleReport(event) {
    event.preventDefault()
    if (!messagePath) {
      setError('Não foi possível identificar esta mensagem.')
      return
    }
    setError(null)
    setBusy(true)
    try {
      await reportContent(myUid, {
        kind: 'mensagem',
        path: messagePath,
        ownerUid: message.authorUid,
        reason,
        note,
        excerpt: message.text,
      })
      onReported?.('Denúncia enviada para análise.')
      onClose()
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-4">
      <div className="rounded-2xl bg-background/80 px-4 py-3 shadow-[inset_0_0_0_1px_hsl(0_0%_100%/0.06)]">
        <p className="text-xs font-semibold text-muted-foreground">{message.authorName}</p>
        <p className="mt-1 line-clamp-4 whitespace-pre-wrap break-words text-sm leading-relaxed text-foreground">
          {message.text}
        </p>
      </div>

      {mode === 'menu' ? (
        <div className="space-y-2.5">
          {canReport && (
            <Button
              type="button"
              variant="secondary"
              className="w-full justify-start"
              disabled={busy}
              onClick={() => {
                setError(null)
                setMode('report')
              }}
            >
              <Flag />
              Denunciar mensagem
            </Button>
          )}
          {canDelete && (
            <ConfirmAction
              icon={Trash2}
              label="Apagar mensagem"
              message="Apagar esta mensagem? Ela some para todos na conversa e não dá para desfazer."
              confirmLabel="Apagar agora"
              pending={busy}
              onConfirm={handleDelete}
              className="w-full justify-start"
            />
          )}
          {!canReport && !canDelete && (
            <p className="text-sm text-muted-foreground">
              Esta conversa está em modo só leitura.
            </p>
          )}
          <ErrorLine>{error}</ErrorLine>
        </div>
      ) : (
        <form onSubmit={handleReport} noValidate className="space-y-4">
          <fieldset className="space-y-2" disabled={busy}>
            <legend className="text-sm font-medium text-secondary-foreground">
              Qual o motivo da denúncia?
            </legend>
            <p className="text-[13px] text-muted-foreground">O texto desta mensagem vai junto para quem analisa a denúncia.</p>
            <div className="grid grid-cols-1 gap-2">
              {REASON_ENTRIES.map(([key, label]) => {
                const selected = reason === key
                return (
                  <label
                    key={key}
                    className={cn(
                      'jf-press flex min-h-11 cursor-pointer items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium',
                      selected
                        ? 'bg-primary/[0.14] text-foreground shadow-[inset_0_0_0_1px_hsl(var(--primary)/0.6)]'
                        : 'bg-background/70 text-secondary-foreground shadow-[inset_0_0_0_1px_hsl(0_0%_100%/0.07)]',
                    )}
                  >
                    <input
                      type="radio"
                      name="report-reason"
                      value={key}
                      checked={selected}
                      onChange={() => setReason(key)}
                      className="size-4 accent-[hsl(var(--primary))]"
                    />
                    <span>{label}</span>
                  </label>
                )
              })}
            </div>
          </fieldset>

          <div>
            <div className="flex items-baseline justify-between gap-2">
              <label htmlFor="report-note" className="text-sm font-medium text-secondary-foreground">
                Detalhe <span className="font-normal text-muted-foreground">(opcional)</span>
              </label>
              <span className="jf-tabular text-xs text-muted-foreground">
                {note.trim().length}/{REPORT_NOTE_MAX}
              </span>
            </div>
            <textarea
              id="report-note"
              rows={2}
              maxLength={REPORT_NOTE_MAX}
              placeholder="Se quiser, explique o que aconteceu"
              value={note}
              onChange={(event) => setNote(event.target.value)}
              disabled={busy}
              className="jf-chat-noscrollbar mt-2 w-full resize-none rounded-xl bg-background px-4 py-2.5 text-sm leading-relaxed text-foreground shadow-[inset_0_0_0_1px_hsl(var(--input))] placeholder:text-muted-foreground focus-visible:shadow-[inset_0_0_0_1px_hsl(var(--primary))] focus-visible:outline-none disabled:opacity-50"
            />
          </div>

          <ErrorLine>{error}</ErrorLine>

          <div className="flex items-center justify-end gap-2">
            <Button
              type="button"
              variant="ghost"
              disabled={busy}
              onClick={() => {
                setError(null)
                setMode('menu')
              }}
            >
              Voltar
            </Button>
            <Button type="submit" disabled={busy}>
              {busy ? <Spinner className="size-4 text-primary-foreground" /> : <Flag />}
              Enviar denúncia
            </Button>
          </div>
        </form>
      )}
    </div>
  )
}

export function MessageActionsSheet({
  message,
  messagePath,
  myUid,
  canDelete,
  canReport,
  onDelete,
  onClose,
  onReported,
}) {
  return (
    <Sheet
      open={Boolean(message)}
      onClose={onClose}
      title="Mensagem"
      className="jf-chat-sheet"
    >
      {message && (
        <MessageActionsBody
          key={message.id}
          message={message}
          messagePath={messagePath}
          myUid={myUid}
          canDelete={canDelete}
          canReport={canReport}
          onDelete={onDelete}
          onClose={onClose}
          onReported={onReported}
        />
      )}
    </Sheet>
  )
}
