import { useState } from 'react'
import { Check, Eye, EyeOff, Globe, Lock } from 'lucide-react'
import { ErrorLine } from '@/components/Feedback'
import { Spinner } from '@/components/StatusScreen'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

const PRIVACY_OPTIONS = [
  {
    value: true,
    title: 'Perfil fechado',
    badge: 'Padrão',
    description: 'Só quem você aceitar vê seus treinos. Você aprova cada pedido.',
    icon: Lock,
  },
  {
    value: false,
    title: 'Perfil aberto',
    badge: null,
    description: 'Qualquer pessoa do app encontra seu nome, segue na hora e vê seus posts.',
    icon: Globe,
  },
]

export function PrivacyChoiceGroup({ value, onChange, disabled = false, name = 'social-privacy' }) {
  return (
    <fieldset disabled={disabled} className="space-y-2.5">
      <legend className="sr-only">Privacidade do perfil no feed</legend>
      {PRIVACY_OPTIONS.map((option) => {
        const Icon = option.icon
        const selected = value === option.value
        return (
          <label
            key={String(option.value)}
            className={cn(
              'jf-press flex cursor-pointer items-start gap-3.5 rounded-2xl p-4 transition-colors duration-150 ease-out',
              selected
                ? 'bg-primary/[0.09] shadow-[inset_0_0_0_1.5px_hsl(var(--primary))]'
                : 'bg-secondary/60 shadow-[inset_0_0_0_1px_hsl(0_0%_100%/0.07)] hover:bg-secondary',
              disabled && 'cursor-not-allowed opacity-60',
            )}
          >
            <input
              type="radio"
              name={name}
              checked={selected}
              onChange={() => onChange(option.value)}
              className="sr-only"
            />
            <span
              className={cn(
                'mt-0.5 grid size-9 shrink-0 place-items-center rounded-full',
                selected ? 'bg-primary text-primary-foreground' : 'bg-card text-muted-foreground',
              )}
            >
              <Icon className="size-[18px]" strokeWidth={2} aria-hidden="true" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="flex flex-wrap items-center gap-2">
                <span className="font-semibold text-foreground">{option.title}</span>
                {option.badge && (
                  <span className="rounded-full bg-primary/15 px-2 py-0.5 text-[11px] font-semibold text-primary">
                    {option.badge}
                  </span>
                )}
              </span>
              <span className="mt-1 block text-[14px] leading-snug text-muted-foreground">
                {option.description}
              </span>
            </span>
            <span
              aria-hidden="true"
              className={cn(
                'mt-1 grid size-5 shrink-0 place-items-center rounded-full border',
                selected ? 'border-primary bg-primary text-primary-foreground' : 'border-muted-foreground/40',
              )}
            >
              {selected && <Check className="size-3.5" strokeWidth={3} />}
            </span>
          </label>
        )
      })}
    </fieldset>
  )
}

export function FeedOptIn({
  onSubmit,
  pending = false,
  error = null,
  ctaLabel = 'Entrar no feed',
  compact = false,
}) {
  // Padrão marcado: perfil fechado (decisão de produto A.N.A.).
  const [isPrivate, setIsPrivate] = useState(true)

  function handleSubmit(event) {
    event.preventDefault()
    onSubmit(isPrivate)
  }

  return (
    <form
      onSubmit={handleSubmit}
      className={cn(compact ? 'space-y-5' : 'jf-surface jf-rise rounded-3xl p-5 sm:p-6 space-y-5')}
    >
      {!compact && (
        <div>
          <h2 className="jf-display text-[2rem] leading-none">Entrar no feed</h2>
          <p className="mt-2 text-[15px] leading-relaxed text-muted-foreground">
            Participar é escolha sua. Até você entrar, ninguém vê seu perfil nem seus treinos.
          </p>
        </div>
      )}

      <ul className="divide-y divide-border/70 border-y border-border/70">
        <li className="flex items-start gap-3 py-3">
          <Eye className="mt-0.5 size-[18px] shrink-0 text-primary" strokeWidth={2} aria-hidden="true" />
          <p className="text-[14px] leading-relaxed text-secondary-foreground">
            <span className="font-semibold text-foreground">O que aparece:</span> seu nome, sua foto e só os cards de treino que você escolher publicar.
          </p>
        </li>
        <li className="flex items-start gap-3 py-3">
          <EyeOff className="mt-0.5 size-[18px] shrink-0 text-muted-foreground" strokeWidth={2} aria-hidden="true" />
          <p className="text-[14px] leading-relaxed text-secondary-foreground">
            <span className="font-semibold text-foreground">O que fica só com você:</span> peso corporal, medidas, alimentação, ficha e suplementos nunca entram no feed.
          </p>
        </li>
      </ul>

      <div>
        <p className="mb-3 text-sm font-semibold text-foreground">Escolha quem pode ver seus treinos</p>
        <PrivacyChoiceGroup value={isPrivate} onChange={setIsPrivate} disabled={pending} />
      </div>

      {error && <ErrorLine>{error}</ErrorLine>}

      <div className="space-y-2.5 pt-1">
        <Button type="submit" size="lg" className="w-full" disabled={pending}>
          {pending && <Spinner className="size-4 text-primary-foreground" />}
          {ctaLabel}
        </Button>
        <p className="text-center text-[13px] text-muted-foreground">
          Você pode mudar essa escolha ou sair do feed quando quiser em Privacidade.
        </p>
      </div>
    </form>
  )
}
