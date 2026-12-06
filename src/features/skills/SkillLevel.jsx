import { Clock3 } from 'lucide-react'
import { cn, plural } from '@/lib/utils'

// O mapa, o Hoje e o relatório recebem o mesmo resumo. Uma conquista em validação
// já conta como degrau alcançado. Seu XP só aparece no saldo quando for confirmado.
export function SkillLevel({ summary, coachName, className }) {
  const achieved = summary.conquered + summary.pending
  const remaining = summary.needed - summary.inLevel
  return (
    <div className={cn('min-w-0', className)}>
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <p className="jf-display text-[2rem]">Nível {summary.level}</p>
        <p className="flex items-baseline gap-1.5 text-sm text-secondary-foreground">
          <strong className="jf-num text-[1.625rem] leading-none text-primary">{summary.xp} XP</strong> no total
        </p>
      </div>
      <div role="progressbar" aria-label={`Progresso no nível ${summary.level}`} aria-valuemin={0}
        aria-valuemax={summary.needed} aria-valuenow={summary.inLevel} aria-valuetext={`${summary.inLevel} de ${summary.needed} XP neste nível`}
        className="my-2.5 h-1.5 overflow-hidden rounded-full bg-foreground/10">
        <div className="jf-progress-fill h-full origin-left rounded-full bg-primary" style={{ transform: `scaleX(${summary.ratio})` }} />
      </div>
      <div className="flex flex-wrap justify-between gap-x-4 gap-y-1 text-[13px] text-muted-foreground">
        <span>Faltam {remaining} XP para o nível {summary.level + 1}</span>
        <span>{achieved} de {summary.total} conquistadas</span>
      </div>
      {summary.pending > 0 && (
        <p className="mt-2 flex items-start gap-1.5 text-[13px] text-secondary-foreground">
          <Clock3 aria-hidden="true" className="mt-0.5 size-3.5 shrink-0" />
          <span>{plural(summary.pending, 'conquista', 'conquistas')} em validação · {summary.pendingXp} XP quando {coachName || 'o personal'} validar</span>
        </p>
      )}
    </div>
  )
}
