import { cn } from '@/lib/utils'

const LINK_STATUS = {
  active: { label: 'Ativo', className: 'bg-accent/15 text-accent' },
  paused: { label: 'Pausado', className: 'bg-secondary text-secondary-foreground' },
}

export function StatusPill({ status, className }) {
  const item = LINK_STATUS[status]
  if (!item) return null
  return (
    <span className={cn('inline-flex shrink-0 rounded-full px-2.5 py-1 text-[13px] font-semibold leading-none', item.className, className)}>
      {item.label}
    </span>
  )
}
