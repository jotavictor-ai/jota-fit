import { useState } from 'react'
import { Link } from 'react-router'
import { Flag, MoreHorizontal, ShieldBan, Trash2, Trophy, UserRound } from 'lucide-react'
import { Avatar } from '@/components/Avatar'
import { BodyPair } from '@/components/BodyMap'
import { ConfirmAction } from '@/components/ConfirmAction'
import { ErrorLine } from '@/components/Feedback'
import { Sheet } from '@/components/Sheet'
import { Button } from '@/components/ui/button'
import { MUSCLE_LABELS } from '@/lib/catalog/muscles'
import { errorMessage } from '@/lib/errors'
import { localDateKey, shortDay } from '@/lib/training/dates'
import { formatDuration, formatVolume } from '@/lib/training/format'
import { cn, firstName, plural } from '@/lib/utils'

const INT_FMT = new Intl.NumberFormat('pt-BR')

function CardMetric({ value, unit, label, gold = false }) {
  return (
    <div className="flex min-w-0 flex-col-reverse">
      <dt className="mt-1 text-[12px] text-muted-foreground">{label}</dt>
      <dd className="flex items-baseline gap-1">
        <span className={cn('jf-num text-[1.75rem] leading-none', gold ? 'text-primary' : 'text-foreground')}>
          {value}
        </span>
        {unit && <span className="text-[13px] text-muted-foreground">{unit}</span>}
      </dd>
    </div>
  )
}

function durationParts(durationSec) {
  if (durationSec == null) return null
  const text = formatDuration(durationSec)
  if (text === '–') return null
  const [value, unit = ''] = text.split(/ (?=[a-z]+$)/)
  return { value, unit }
}

// Miolo visual do card de treino (reutilizado no feed, no perfil da pessoa e na prévia de publicação).
export function WorkoutCardBody({ card, today = localDateKey(), showDate = true, trailing = null }) {
  const duration = durationParts(card.durationSec)
  const muscles = Array.isArray(card.muscles) ? card.muscles : []
  const volumeText = card.volumeKg > 0 ? formatVolume(card.volumeKg).replace(' kg', '') : null

  const metrics = [
    {
      key: 'sets',
      value: INT_FMT.format(card.sets ?? 0),
      unit: '',
      label: (card.sets ?? 0) === 1 ? 'série' : 'séries',
      gold: true,
    },
  ]
  if (duration) {
    metrics.push({ key: 'duration', value: duration.value, unit: duration.unit, label: 'duração', gold: false })
  }
  if (volumeText) {
    metrics.push({ key: 'volume', value: volumeText, unit: 'kg', label: 'volume', gold: false })
  }
  if (metrics.length < 3 && (card.reps ?? 0) > 0) {
    metrics.push({
      key: 'reps',
      value: INT_FMT.format(card.reps),
      unit: '',
      label: card.reps === 1 ? 'repetição' : 'repetições',
      gold: false,
    })
  }

  return (
    <>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <h3 className="jf-display text-[1.85rem] leading-[1.02] text-foreground break-words">
            {card.workoutName}
          </h3>
          {(showDate && card.date) || card.prCount > 0 ? (
            <div className="mt-1.5 flex flex-wrap items-center gap-2">
              {showDate && card.date && (
                <p className="text-[13px] text-muted-foreground">
                  Treino de {shortDay(card.date, today)}
                </p>
              )}
              {card.prCount > 0 && (
                <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-primary/[0.14] px-2.5 py-0.5 text-[12px] font-semibold text-primary">
                  <Trophy className="size-3" strokeWidth={2.25} aria-hidden="true" />
                  {plural(card.prCount, 'recorde', 'recordes')}
                </span>
              )}
            </div>
          ) : null}
        </div>
        {trailing}
      </div>

      {card.caption && (
        <p className="mt-3 max-w-[60ch] whitespace-pre-line break-words text-[15px] leading-relaxed text-secondary-foreground">
          {card.caption}
        </p>
      )}

      <dl
        className={cn(
          'mt-4 grid gap-x-3 gap-y-3 border-t border-border/70 pt-4',
          metrics.length >= 3 ? 'grid-cols-3' : 'grid-cols-2',
        )}
      >
        {metrics.map((metric) => (
          <CardMetric
            key={metric.key}
            value={metric.value}
            unit={metric.unit}
            label={metric.label}
            gold={metric.gold}
          />
        ))}
      </dl>

      {card.prHighlight && (
        <p className="mt-3.5 flex items-center gap-2 text-[13px] text-secondary-foreground">
          <Trophy className="size-4 shrink-0 text-primary" strokeWidth={2} aria-hidden="true" />
          <span className="min-w-0 truncate">
            <span className="font-semibold text-foreground">Destaque:</span> {card.prHighlight}
          </span>
        </p>
      )}

      {muscles.length > 0 && (
        <div className="mt-4 flex items-center gap-3.5 border-t border-border/70 pt-3.5">
          <BodyPair primary={muscles} width={38} gap={4} />
          <p className="min-w-0 text-[13px] leading-snug text-muted-foreground">
            {muscles.map((m) => MUSCLE_LABELS[m] ?? m).join(', ')}
          </p>
        </div>
      )}
    </>
  )
}

export function WorkoutPostCard({
  post,
  viewerUid,
  today = localDateKey(),
  onDelete,
  deleting = false,
  deleteError = null,
  onReport,
  onBlock,
  showAuthorHeader = true,
}) {
  const [menuOpen, setMenuOpen] = useState(false)
  const isMine = viewerUid === post.authorUid
  const authorFirst = firstName(post.authorName) || 'esta pessoa'

  async function handleDelete() {
    if (!onDelete) return
    const ok = await onDelete(post)
    if (ok !== false) setMenuOpen(false)
  }

  const menuButton = (
    <Button
      size="icon"
      variant="ghost"
      className="-mr-2 -mt-1 shrink-0 text-muted-foreground hover:text-foreground"
      aria-label={`Opções da publicação ${post.workoutName} de ${post.authorName}`}
      onClick={() => setMenuOpen(true)}
    >
      <MoreHorizontal />
    </Button>
  )

  return (
    <article className="jf-surface rounded-3xl p-5">
      {showAuthorHeader && (
        <div className="mb-3.5 flex items-center justify-between gap-3">
          <Link
            to={`/comunidade/pessoa/${post.authorUid}`}
            className="flex min-w-0 flex-1 items-center gap-3 rounded-xl focus-visible:outline-2"
          >
            <Avatar name={post.authorName} photoURL={post.authorPhotoURL} className="size-10" />
            <div className="min-w-0">
              <p className="truncate font-semibold leading-snug text-foreground">{post.authorName}</p>
              <p className="text-[12px] text-muted-foreground">
                Treino de {shortDay(post.date, today)}
              </p>
            </div>
          </Link>
          {menuButton}
        </div>
      )}

      <WorkoutCardBody
        card={post}
        today={today}
        showDate={!showAuthorHeader}
        trailing={showAuthorHeader ? null : menuButton}
      />

      <Sheet
        open={menuOpen}
        onClose={() => setMenuOpen(false)}
        title={isMine ? 'Sua publicação' : post.authorName}
        subtitle={post.workoutName}
      >
        <div className="space-y-2.5 pt-1">
          {isMine ? (
            <>
              <ConfirmAction
                size="lg"
                className="w-full"
                icon={Trash2}
                label="Apagar publicação"
                message="Apagar esta publicação do feed? O treino continua salvo no seu histórico."
                confirmLabel="Apagar publicação"
                pending={deleting}
                onConfirm={handleDelete}
              />
              {deleteError && <ErrorLine>{errorMessage(deleteError)}</ErrorLine>}
            </>
          ) : (
            <>
              <Button asChild variant="secondary" size="lg" className="w-full justify-start" onClick={() => setMenuOpen(false)}>
                <Link to={`/comunidade/pessoa/${post.authorUid}`}>
                  <UserRound />
                  Ver perfil de {authorFirst}
                </Link>
              </Button>
              {onReport && (
                <Button
                  variant="secondary"
                  size="lg"
                  className="w-full justify-start"
                  onClick={() => {
                    setMenuOpen(false)
                    onReport(post)
                  }}
                >
                  <Flag />
                  Denunciar publicação
                </Button>
              )}
              {onBlock && (
                <Button
                  variant="danger"
                  size="lg"
                  className="w-full justify-start"
                  onClick={() => {
                    setMenuOpen(false)
                    onBlock(post)
                  }}
                >
                  <ShieldBan />
                  Bloquear {authorFirst}
                </Button>
              )}
            </>
          )}
        </div>
      </Sheet>
    </article>
  )
}
