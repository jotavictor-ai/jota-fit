import { Link } from 'react-router'
import { ChevronRight, Flag } from 'lucide-react'
import { PoseFigure } from '@/features/skills/PoseFigure'
import { formatQuizAnswer } from '@/lib/intake/quiz'

function shortCriterion(text) {
  if (!text) return ''
  const first = String(text).split(/\.\s+/)[0].trim()
  return first.replace(/\.$/, '')
}

function TrackCard({ item }) {
  const skill = item.skill
  const answer = formatQuizAnswer(item.questionKey, item.answer)
  const subtitle = skill?.communityName && skill.communityName !== skill.name ? skill.communityName : null
  const criterion = shortCriterion(skill?.criterion)

  return (
    <li className="jf-surface flex flex-col justify-between rounded-2xl p-3 sm:rounded-3xl sm:p-4">
      <div className="flex items-center gap-3 sm:gap-3.5">
        {skill?.pose && (
          <div className="grid size-14 shrink-0 place-items-center overflow-hidden rounded-xl bg-[hsl(240_6%_7%)] shadow-[inset_0_0_0_1px_hsl(0_0%_100%/0.07)] sm:size-[4.25rem]">
            <PoseFigure skill={skill} state="disponivel" size={54} idSuffix={`-intake-${item.trackId}`} className="sm:scale-[1.12]" decorative />
          </div>
        )}
        <div className="min-w-0 flex-1">
          <div className="flex items-baseline justify-between gap-2">
            <span className="truncate text-[12px] font-semibold text-primary sm:text-[13px]">{item.trackName}</span>
            {answer && <span className="jf-tabular shrink-0 text-[12px] font-medium text-muted-foreground">{answer}</span>}
          </div>
          <p className="mt-0.5 text-[16px] font-semibold leading-tight text-foreground [overflow-wrap:anywhere] sm:text-[17px]">
            {skill?.name ?? item.startSkillId}
          </p>
          {subtitle && (
            <p className="mt-0.5 text-[12px] leading-tight text-muted-foreground">{subtitle}</p>
          )}
        </div>
      </div>
      {criterion && (
        <p className="mt-2 border-t border-border/60 pt-2 text-[12.5px] leading-snug text-secondary-foreground/85 sm:mt-2.5 sm:pt-2.5 sm:text-[13px]">
          {criterion}
        </p>
      )}
    </li>
  )
}

// Tela curta "Seu ponto de partida" dentro do cadastro: degrau calculado por placement.js para cada trilha,
// figura de pose, critério em uma linha e aviso claro de que nada conta como conquista ainda.
export function QuizResult({ placement, fromExisting = false, titleRef }) {
  const goal = placement.goal
  const remainingCount = placement.remaining?.length ?? 0

  return (
    <div className="jf-onboard-in">
      <h1 ref={titleRef} tabIndex={-1} className="jf-display text-[2.375rem] leading-[0.95] focus-visible:outline-none sm:text-[3rem]">
        Seu ponto de partida
      </h1>
      <p className="mt-1.5 max-w-[54ch] text-[14px] leading-snug text-muted-foreground sm:mt-2 sm:text-[15px]">
        {fromExisting
          ? 'Você já fez o teste de 1 minuto antes. Nada aqui conta como conquista ainda, é só onde começar no mapa.'
          : 'Nada aqui conta como conquista ainda. É só onde começar no mapa de skills.'}
      </p>

      {goal && (
        <div className="jf-onboard-panel mt-3 flex items-center justify-between gap-3 rounded-2xl px-3.5 py-2.5 sm:mt-5 sm:rounded-3xl sm:px-5 sm:py-3.5">
          <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
            <span className="grid size-8 shrink-0 place-items-center rounded-full bg-primary/[0.14] text-primary sm:size-10">
              <Flag className="size-4 sm:size-5" strokeWidth={2} aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="text-[12px] leading-none text-muted-foreground">Meta</p>
              <p className="mt-0.5 truncate text-[15px] font-semibold leading-tight text-foreground sm:text-[17px]">{goal.label}</p>
            </div>
          </div>
          {placement.goalReached ? (
            <span className="shrink-0 rounded-full bg-primary/[0.16] px-2.5 py-1 text-[12px] font-semibold text-primary">
              Base pronta
            </span>
          ) : (
            <div className="shrink-0 text-right">
              <span className="jf-num block text-[1.5rem] leading-none text-primary sm:text-[1.75rem]">{remainingCount}</span>
              <span className="mt-0.5 block text-[12px] leading-none text-muted-foreground">
                {remainingCount === 1 ? 'degrau até a meta' : 'degraus até a meta'}
              </span>
            </div>
          )}
        </div>
      )}

      <ul aria-label="Degraus iniciais por trilha" className="mt-3 grid grid-cols-1 gap-2.5 sm:mt-4 sm:gap-3 md:grid-cols-2">
        {placement.tracks.map((item) => (
          <TrackCard key={item.trackId} item={item} />
        ))}
      </ul>
    </div>
  )
}

// Cartão compacto exibido no resumo final da ficha e em "Minha ficha" quando a conta já tem resultado do teste.
export function PlacementSummaryCard({ placement }) {
  if (!placement?.ok) return null
  return (
    <section aria-labelledby="degraus-teste-heading" className="jf-surface mt-4 rounded-3xl p-5">
      <div className="flex items-baseline justify-between gap-2">
        <h2 id="degraus-teste-heading" className="text-[15px] font-semibold text-foreground">
          Seus degraus no mapa
        </h2>
        {placement.goal && (
          <span className="text-[13px] text-muted-foreground">Meta: {placement.goal.label}</span>
        )}
      </div>
      <ul className="mt-3 divide-y divide-border/60">
        {placement.tracks.map((item) => {
          const skill = item.skill
          return (
            <li key={item.trackId} className="flex items-center gap-3 py-2.5 first:pt-0 last:pb-0">
              {skill?.pose && (
                <div className="grid size-11 shrink-0 place-items-center overflow-hidden rounded-xl bg-[hsl(240_6%_7%)] shadow-[inset_0_0_0_1px_hsl(0_0%_100%/0.07)]">
                  <PoseFigure skill={skill} state="disponivel" size={40} idSuffix={`-resumo-${item.trackId}`} decorative />
                </div>
              )}
              <div className="min-w-0 flex-1">
                <p className="text-[12px] font-medium text-primary">{item.trackName}</p>
                <p className="truncate text-[15px] font-semibold leading-snug text-foreground">
                  {skill?.name ?? item.startSkillId}
                </p>
              </div>
              <span className="jf-tabular shrink-0 text-[12px] text-muted-foreground">
                {formatQuizAnswer(item.questionKey, item.answer)}
              </span>
            </li>
          )
        })}
      </ul>
      <p className="mt-3 text-[13px] leading-snug text-muted-foreground">
        Nada é conquista automática. Serve de referência para abrir o mapa no degrau certo.
      </p>
      <Link
        to="/skills"
        className="jf-press mt-3 flex min-h-11 items-center justify-between rounded-2xl bg-secondary/70 px-4 text-sm font-semibold text-foreground hover:bg-secondary"
      >
        <span>Abrir mapa de skills</span>
        <ChevronRight className="size-4 text-muted-foreground" aria-hidden="true" />
      </Link>
    </section>
  )
}
