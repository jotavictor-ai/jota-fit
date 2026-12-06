import { useEffect, useRef } from 'react'
import { Check, Clock3 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { ProgressStoryButton } from '@/features/progress/ProgressStoryButton'
import { formatTarget } from '@/lib/skills/model'
import { Pictogram } from './Pictogram'
import { SkillNode } from './SkillNode'
import { Unbroken } from './Unbroken'

export function LevelUp({ data, coachName, onMap, onClose, makeStory }) {
  const ref = useRef(null)

  useEffect(() => {
    const dialog = ref.current
    if (dialog && !dialog.open) dialog.showModal()
    document.documentElement.classList.add('jf-celebrating')
    return () => document.documentElement.classList.remove('jf-celebrating')
  }, [])

  const { skill, track, unlocks, pending, before, after } = data
  const leveled = after.level > before.level
  const from = leveled ? 0 : before.ratio
  const who = coachName || 'seu personal'
  const Mark = pending ? Clock3 : Check

  return (
    <dialog
      ref={ref}
      aria-labelledby="levelup-title"
      className="jf-levelup"
      onCancel={(event) => {
        if (event.target !== event.currentTarget) return
        event.preventDefault()
        onClose()
      }}
    >
      <div className="jf-safe-top mx-auto flex min-h-0 w-full max-w-[480px] flex-1 flex-col items-center overflow-y-auto px-6 py-6 text-center">
        <div aria-hidden="true" className="relative mt-auto grid size-24 shrink-0 place-items-center">
          <span aria-hidden="true" className="jf-medal-ring absolute inset-0 rounded-full shadow-[inset_0_0_0_3px_hsl(var(--primary))]" />
          <span className="jf-medal relative grid size-full place-items-center rounded-full border border-primary/45 bg-primary/10 text-primary">
            <Pictogram icon={track.icon} className="size-14" />
            <span className="jf-medal-check absolute -bottom-1 -right-1 grid size-9 place-items-center rounded-full border-4 border-background bg-primary text-primary-foreground"><Mark className="size-5" strokeWidth={2.5} /></span>
          </span>
        </div>

        <p className="mt-5 text-sm font-semibold text-primary">Skill conquistada · {track.short}</p>
        <h1 id="levelup-title" className="jf-display mt-2 text-[2.75rem] leading-[0.95] [overflow-wrap:anywhere]">
          <Unbroken text={skill.name} />
        </h1>
        <p className="mt-2 text-base text-secondary-foreground">Critério atingido · {formatTarget(skill)}</p>

        <div className="jf-surface mt-6 w-full max-w-[360px] rounded-3xl px-5 py-4 text-left">
          {pending ? (
            <>
              <p className="flex items-center gap-2 font-semibold text-secondary-foreground"><Clock3 aria-hidden="true" className="size-4" />{skill.xp} XP em validação</p>
              <p className="mt-1 text-sm text-muted-foreground">O XP entra quando {who} validar.</p>
            </>
          ) : <p className="jf-num text-[2.25rem] leading-none text-primary">+{after.xp - before.xp} XP</p>}
          <div className="mt-4 h-2 overflow-hidden rounded-full bg-secondary" role="progressbar" aria-label={`Progresso no nível ${after.level}`} aria-valuenow={after.inLevel} aria-valuemin={0} aria-valuemax={after.needed}>
            <div className="jf-xp-fill h-full rounded-full bg-primary" style={{ '--jf-from': from, '--jf-to': after.ratio }} />
          </div>
          <p className="mt-2 flex justify-between text-[13px] text-muted-foreground">
            <span className={leveled ? 'font-semibold text-primary' : undefined}>{leveled ? `Subiu para o nível ${after.level}` : `Nível ${after.level}`}</span>
            <span>
              <span className="jf-num text-[15px] text-foreground">{after.inLevel}</span>/{after.needed} XP
            </span>
          </p>
        </div>

        {unlocks.length > 0 && (
          <section aria-labelledby="levelup-unlocks" className="mt-6 w-full max-w-[360px] text-left">
            <h2 id="levelup-unlocks" className="text-[15px] font-semibold text-secondary-foreground">
              {unlocks.length === 1 ? 'Liberou a próxima' : `Liberou ${unlocks.length} skills`}
            </h2>
            <ul className="mt-3 grid gap-2">
              {unlocks.map((item) => (
                <li
                  key={item.id}
                  className="jf-surface flex items-center gap-3 rounded-2xl p-2.5"
                >
                  <SkillNode skill={item} state="disponivel" size={40} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold">{item.name}</span>
                    <span className="jf-num block text-[15px] text-secondary-foreground">{formatTarget(item)}</span>
                  </span>
                </li>
              ))}
            </ul>
          </section>
        )}
        <div aria-hidden="true" className="mb-auto" />
      </div>
      <footer className="jf-safe-bottom mx-auto grid w-full max-w-[480px] shrink-0 gap-2 px-6 pt-2">
        <Button size="lg" className="h-14 text-base" onClick={onMap} autoFocus>
          Ver no mapa
        </Button>
        <div className="grid grid-cols-2 gap-2">
          <ProgressStoryButton label="Compartilhar conquista" makeStory={makeStory}>Compartilhar</ProgressStoryButton>
          <Button size="sm" variant="ghost" onClick={onClose}>Continuar aqui</Button>
        </div>
      </footer>
    </dialog>
  )
}
