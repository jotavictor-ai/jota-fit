import { useState } from 'react'
import { useMutation } from '@tanstack/react-query'
import { Check, CircleCheck, Flag, ShieldBan } from 'lucide-react'
import { ErrorLine } from '@/components/Feedback'
import { Sheet } from '@/components/Sheet'
import { Spinner } from '@/components/StatusScreen'
import { Button } from '@/components/ui/button'
import { errorMessage } from '@/lib/errors'
import { blockUser } from '@/lib/social/service'
import { REPORT_REASONS, reportContent } from '@/lib/social/shared'
import { cn, firstName } from '@/lib/utils'

const NOTE_MAX = 300
const REASON_LIST = Object.entries(REPORT_REASONS)

// Folha reutilizável de denúncia (post ou perfil) usando reportContent da fundação.
export function ReportSheet({ open, onClose, uid, target }) {
  const [reason, setReason] = useState('spam')
  const [note, setNote] = useState('')
  const [sent, setSent] = useState(false)

  const mutation = useMutation({
    mutationFn: () =>
      reportContent(uid, {
        kind: target.kind,
        path: target.path,
        ownerUid: target.ownerUid,
        reason,
        note,
      }),
    onSuccess: () => {
      setSent(true)
    },
  })

  function handleClose() {
    setSent(false)
    setReason('spam')
    setNote('')
    mutation.reset()
    onClose()
  }

  function handleSubmit(event) {
    event.preventDefault()
    if (!target) return
    mutation.mutate()
  }

  const title = target?.kind === 'perfil' ? 'Denunciar perfil' : 'Denunciar publicação'
  const subtitle = target?.label || ''

  return (
    <Sheet open={open && Boolean(target)} onClose={handleClose} title={title} subtitle={subtitle}>
      {sent ? (
        <div className="space-y-4 py-2">
          <div className="flex items-start gap-3">
            <span className="grid size-10 shrink-0 place-items-center rounded-full bg-accent/15 text-accent">
              <CircleCheck className="size-5" strokeWidth={2} aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="font-semibold text-foreground">Denúncia enviada</p>
              <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
                Obrigado por avisar. A moderação vai analisar o conteúdo.
              </p>
            </div>
          </div>
          <Button variant="secondary" className="w-full" onClick={handleClose}>
            Fechar
          </Button>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4 pt-1">
          <fieldset disabled={mutation.isPending} className="space-y-2">
            <legend className="mb-2 text-sm font-semibold text-foreground">Qual é o motivo?</legend>
            {REASON_LIST.map(([key, label]) => {
              const selected = reason === key
              return (
                <label
                  key={key}
                  className={cn(
                    'jf-press flex min-h-12 cursor-pointer items-center justify-between gap-3 rounded-2xl px-4 py-3 transition-colors duration-150 ease-out',
                    selected
                      ? 'bg-primary/[0.09] shadow-[inset_0_0_0_1.5px_hsl(var(--primary))]'
                      : 'bg-background/70 shadow-[inset_0_0_0_1px_hsl(0_0%_100%/0.07)] hover:bg-secondary/70',
                  )}
                >
                  <input
                    type="radio"
                    name="report-reason"
                    value={key}
                    checked={selected}
                    onChange={() => setReason(key)}
                    className="sr-only"
                  />
                  <span className="text-[15px] font-medium text-foreground">{label}</span>
                  <span
                    aria-hidden="true"
                    className={cn(
                      'grid size-5 shrink-0 place-items-center rounded-full border',
                      selected ? 'border-primary bg-primary text-primary-foreground' : 'border-muted-foreground/40',
                    )}
                  >
                    {selected && <Check className="size-3.5" strokeWidth={3} />}
                  </span>
                </label>
              )
            })}
          </fieldset>

          <div>
            <div className="mb-1.5 flex items-baseline justify-between gap-2">
              <label htmlFor="report-note" className="text-sm font-medium text-secondary-foreground">
                Detalhes <span className="font-normal text-muted-foreground">(opcional)</span>
              </label>
              <span className="jf-tabular text-xs text-muted-foreground">
                {note.trim().length}/{NOTE_MAX}
              </span>
            </div>
            <textarea
              id="report-note"
              rows={3}
              maxLength={NOTE_MAX}
              value={note}
              onChange={(event) => setNote(event.target.value)}
              placeholder="Se quiser, explique o que aconteceu."
              disabled={mutation.isPending}
              className="w-full resize-none rounded-xl bg-background px-4 py-3 text-[15px] text-foreground shadow-[inset_0_0_0_1px_hsl(var(--input)),inset_0_1px_2px_hsl(0_0%_0%/0.4)] transition-shadow duration-150 ease-out placeholder:text-muted-foreground focus-visible:shadow-[inset_0_0_0_1px_hsl(var(--primary)),inset_0_1px_2px_hsl(0_0%_0%/0.4)] focus-visible:outline-none disabled:opacity-50"
            />
          </div>

          {mutation.isError && <ErrorLine>{errorMessage(mutation.error)}</ErrorLine>}

          <div className="flex gap-2 pt-1">
            <Button type="button" variant="ghost" disabled={mutation.isPending} onClick={handleClose}>
              Cancelar
            </Button>
            <Button type="submit" className="flex-1" disabled={mutation.isPending}>
              {mutation.isPending ? <Spinner className="size-4 text-primary-foreground" /> : <Flag />}
              Enviar denúncia
            </Button>
          </div>
        </form>
      )}
    </Sheet>
  )
}

// Folha de confirmação de bloqueio: explica o efeito e executa blockUser no batch.
export function BlockConfirmSheet({ open, onClose, uid, target, onBlocked }) {
  const mutation = useMutation({
    mutationFn: () => blockUser(uid, target.uid),
    onSuccess: () => {
      const blocked = target
      mutation.reset()
      onClose()
      onBlocked?.(blocked)
    },
  })

  function handleClose() {
    mutation.reset()
    onClose()
  }

  const name = target?.name || 'esta pessoa'
  const first = firstName(name) || 'Esta pessoa'

  return (
    <Sheet open={open && Boolean(target)} onClose={handleClose} title={`Bloquear ${first}?`}>
      <div className="space-y-4 pt-1">
        <p className="text-[15px] leading-relaxed text-secondary-foreground">
          {first} deixa de ver seu perfil, suas publicações e não consegue seguir você. Se vocês se seguiam, a conexão é desfeita nos dois sentidos.
        </p>
        <p className="text-sm text-muted-foreground">
          Você pode desbloquear quando quiser em Privacidade.
        </p>

        {mutation.isError && <ErrorLine>{errorMessage(mutation.error)}</ErrorLine>}

        <div className="flex gap-2 pt-1">
          <Button type="button" variant="ghost" disabled={mutation.isPending} onClick={handleClose}>
            Cancelar
          </Button>
          <Button
            type="button"
            variant="danger"
            className="flex-1 bg-destructive text-destructive-foreground shadow-none hover:bg-destructive/90"
            disabled={mutation.isPending}
            onClick={() => mutation.mutate()}
          >
            {mutation.isPending ? <Spinner className="size-4 text-destructive-foreground" /> : <ShieldBan />}
            Bloquear
          </Button>
        </div>
      </div>
    </Sheet>
  )
}
