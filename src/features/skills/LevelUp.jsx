import { useEffect, useRef } from 'react'
import { Check } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { formatTarget } from '@/lib/skills/model'
import { SkillNode } from './SkillNode'
import { Unbroken } from './Unbroken'

// "Passar de fase": tela própria por cima de tudo (dialog nativo, foco preso), um momento só e curto.
// A medalha cresce, um anel se espalha uma vez, o check entra, o XP enche a barra do antes ao depois e as skills
// liberadas aparecem em sequência. Sem confete. Com personal, a conquista espera a validação (o XP também).
// data = { skill, unlocks, pending, before, after } (before/after = levelInfo do XP).
export function LevelUp({ data, coachName, onMap, onClose }) {
  const ref = useRef(null)

  useEffect(() => {
    const dialog = ref.current
    if (dialog && !dialog.open) dialog.showModal()
    document.documentElement.classList.add('jf-lock')
    return () => document.documentElement.classList.remove('jf-lock')
  }, [])

  const { skill, unlocks, pending, before, after } = data
  const leveled = !pending && after.level > before.level
  const from = leveled ? 0 : before.ratio
  const to = pending ? before.ratio : after.ratio
  const shown = pending ? before : after
  const who = coachName || 'seu personal'

  return (
    <dialog
      ref={ref}
      aria-labelledby="levelup-title"
      className="jf-levelup"
      onCancel={(event) => {
        event.preventDefault()
        onClose()
      }}
    >
      <div className="jf-safe-top mx-auto flex w-full max-w-[480px] flex-1 flex-col items-center justify-center overflow-y-auto px-6 py-8 text-center">
        <div className="relative grid size-32 shrink-0 place-items-center">
          <span aria-hidden="true" className="jf-medal-ring absolute inset-0 rounded-full shadow-[inset_0_0_0_3px_hsl(var(--primary))]" />
          <span aria-hidden="true" data-state="conquistada" className="jf-node jf-medal relative grid size-full place-items-center rounded-full">
            <Check className="jf-medal-check size-16 text-primary-foreground" strokeWidth={3} />
          </span>
        </div>

        <h1 id="levelup-title" className="jf-display jf-rise mt-8 text-[2.75rem] leading-[0.95] [overflow-wrap:anywhere]" style={{ '--jf-delay': '220ms' }}>
          <Unbroken text={skill.name} />
        </h1>
        <p className="jf-rise mt-3 text-[17px] text-secondary-foreground" style={{ '--jf-delay': '300ms' }}>
          {pending ? `Conquistada. Agora ${who} confere e valida.` : `Conquistada: ${formatTarget(skill)}, critério batido.`}
        </p>

        <div className="jf-rise mt-8 w-full max-w-[320px]" style={{ '--jf-delay': '380ms' }}>
          <p className="flex items-baseline justify-center gap-2">
            <span className="jf-num text-[2.5rem] leading-none text-primary">+{skill.xp}</span>
            <span className="text-[15px] text-muted-foreground">{pending ? `XP quando ${who} validar` : 'XP'}</span>
          </p>
          <div className="mt-4 h-2 overflow-hidden rounded-full bg-secondary" role="img" aria-label={`Nível ${shown.level}: ${shown.inLevel} de ${shown.needed} XP`}>
            <div className="jf-xp-fill h-full rounded-full bg-primary" style={{ '--jf-from': from, '--jf-to': to }} />
          </div>
          <p className="mt-2 flex justify-between text-[13px] text-muted-foreground">
            <span className={leveled ? 'font-semibold text-primary' : undefined}>{leveled ? `Subiu para o nível ${after.level}` : `Nível ${shown.level}`}</span>
            <span>
              <span className="jf-num text-[15px] text-foreground">{shown.inLevel}</span>/{shown.needed} XP
            </span>
          </p>
        </div>

        {unlocks.length > 0 && (
          <section aria-labelledby="levelup-unlocks" className="mt-9 w-full max-w-[360px] text-left">
            <h2 id="levelup-unlocks" className="jf-rise text-center text-[15px] font-semibold text-secondary-foreground" style={{ '--jf-delay': '620ms' }}>
              {unlocks.length === 1 ? 'Liberou a próxima' : `Liberou ${unlocks.length} skills`}
            </h2>
            <ul className="mt-3 grid gap-2">
              {unlocks.map((item, index) => (
                <li
                  key={item.id}
                  className="jf-rise jf-surface flex items-center gap-3 rounded-2xl p-2.5"
                  style={{ '--jf-delay': `${700 + index * 90}ms` }}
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
      </div>
      <footer className="jf-safe-bottom mx-auto grid w-full max-w-[480px] shrink-0 gap-2 px-6 pt-2">
        <Button size="lg" className="h-14 text-base" onClick={onMap} autoFocus>
          Ver no mapa
        </Button>
        <Button size="lg" variant="ghost" onClick={onClose}>
          Continuar aqui
        </Button>
      </footer>
    </dialog>
  )
}
