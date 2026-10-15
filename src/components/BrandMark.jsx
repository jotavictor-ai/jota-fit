import { cn } from '@/lib/utils'

// Monograma JF (mesmo desenho dos ícones do PWA, sem o fundo).
export function Monogram({ className, title }) {
  return (
    <svg
      viewBox="120 144 272 224"
      className={cn('fill-current', className)}
      role={title ? 'img' : undefined}
      aria-hidden={title ? undefined : true}
      aria-label={title}
    >
      <path d="M202 150H250V300A62 62 0 0 1 126 300V280H174V300A14 14 0 0 0 202 300Z" />
      <path d="M274 150H386V198H322V236H366V280H322V362H274Z" />
    </svg>
  )
}

export function BrandMark({ className, size = 'md' }) {
  const big = size === 'lg'
  return (
    <span className={cn('inline-flex items-center gap-2.5', className)}>
      <span
        className={cn(
          'jf-surface-2 grid place-items-center text-primary',
          big ? 'size-14 rounded-2xl' : 'size-9 rounded-xl',
        )}
      >
        <Monogram className={big ? 'h-7' : 'h-[18px]'} />
      </span>
      <span className={cn('jf-display text-foreground', big ? 'text-[2.5rem]' : 'text-[1.375rem]')}>Jota Fit</span>
    </span>
  )
}
