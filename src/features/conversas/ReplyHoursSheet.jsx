import { useState } from 'react'
import { Clock } from 'lucide-react'
import { ErrorLine } from '@/components/Feedback'
import { Sheet } from '@/components/Sheet'
import { Spinner } from '@/components/StatusScreen'
import { Button } from '@/components/ui/button'
import { errorMessage } from '@/lib/errors'
import {
  NO_PUSH_NOTICE,
  REPLY_HOURS_MAX,
  REPLY_HOURS_PRESETS,
  cleanReplyHours,
  validateReplyHours,
} from '@/lib/conversas/model'
import { saveChatSettings } from '@/lib/conversas/store'
import { useOnline } from '@/lib/use-online'

function ReplyHoursForm({ uid, initialValue, onClose, onSaved }) {
  const online = useOnline()
  const [value, setValue] = useState(initialValue ?? '')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState(null)

  const cleaned = cleanReplyHours(value)
  const overLimit = cleaned.length > REPLY_HOURS_MAX

  async function submitValue(nextText) {
    const problem = validateReplyHours(nextText)
    if (problem) {
      setError(problem)
      return
    }
    setError(null)
    setSaving(true)
    try {
      const status = await saveChatSettings(uid, nextText, {
        online,
        onLateError: (err) => setError(errorMessage(err)),
      })
      const finalClean = cleanReplyHours(nextText)
      onSaved?.(
        status === 'queued'
          ? 'Horário guardado neste aparelho. Sobe quando a conexão voltar.'
          : finalClean
            ? 'Horário de resposta salvo.'
            : 'Horário de resposta limpo.',
      )
      onClose()
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setSaving(false)
    }
  }

  function handleSubmit(event) {
    event.preventDefault()
    submitValue(value)
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-4">
      <div>
        <div className="flex items-baseline justify-between gap-2">
          <label htmlFor="reply-hours-input" className="text-sm font-medium text-secondary-foreground">
            Frase curta de horário
          </label>
          <span
            className={overLimit ? 'jf-tabular text-xs font-semibold text-destructive' : 'jf-tabular text-xs text-muted-foreground'}
          >
            {cleaned.length}/{REPLY_HOURS_MAX}
          </span>
        </div>
        <textarea
          id="reply-hours-input"
          rows={3}
          maxLength={REPLY_HOURS_MAX + 20}
          placeholder="Ex.: Respondo de segunda a sexta, das 8h às 18h"
          value={value}
          onChange={(event) => {
            setValue(event.target.value)
            if (error) setError(null)
          }}
          disabled={saving}
          aria-invalid={Boolean(error || overLimit)}
          aria-describedby={error ? 'reply-hours-error' : 'reply-hours-hint'}
          className="jf-chat-noscrollbar mt-2 w-full resize-none rounded-xl bg-background px-4 py-3 text-[15px] leading-relaxed text-foreground shadow-[inset_0_0_0_1px_hsl(var(--input)),inset_0_1px_2px_hsl(0_0%_0%/0.4)] transition-shadow duration-150 ease-out placeholder:text-muted-foreground focus-visible:shadow-[inset_0_0_0_1px_hsl(var(--primary)),inset_0_1px_2px_hsl(0_0%_0%/0.4)] focus-visible:outline-none disabled:opacity-50"
        />
        <p id="reply-hours-hint" className="mt-2 text-[13px] leading-relaxed text-muted-foreground">
          Sem frase definida, seus alunos veem que você responde quando puder. {NO_PUSH_NOTICE}
        </p>
      </div>

      <div>
        <p className="text-xs font-medium text-muted-foreground">Sugestões rápidas</p>
        <div className="mt-2 flex flex-wrap gap-2">
          {REPLY_HOURS_PRESETS.map((preset) => (
            <button
              key={preset}
              type="button"
              disabled={saving}
              onClick={() => {
                setValue(preset)
                setError(null)
              }}
              className="jf-press min-h-10 rounded-xl bg-secondary px-3 py-2 text-left text-[13px] leading-snug text-secondary-foreground hover:bg-secondary/80 disabled:opacity-50"
            >
              {preset}
            </button>
          ))}
        </div>
      </div>

      <ErrorLine id="reply-hours-error">{error}</ErrorLine>

      <div className="flex flex-wrap items-center gap-2 pt-1">
        {initialValue && (
          <Button
            type="button"
            variant="ghost"
            disabled={saving}
            onClick={() => submitValue('')}
          >
            Limpar
          </Button>
        )}
        <Button type="button" variant="ghost" className="ml-auto" disabled={saving} onClick={onClose}>
          Cancelar
        </Button>
        <Button type="submit" disabled={saving || overLimit}>
          {saving ? <Spinner className="size-4 text-primary-foreground" /> : <Clock />}
          Salvar horário
        </Button>
      </div>
    </form>
  )
}

export function ReplyHoursSheet({ open, onClose, uid, currentValue, onSaved }) {
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Horário de resposta"
      subtitle="Aparece no topo das suas turmas e conversas com alunos."
      className="jf-chat-sheet"
    >
      <ReplyHoursForm uid={uid} initialValue={currentValue} onClose={onClose} onSaved={onSaved} />
    </Sheet>
  )
}
