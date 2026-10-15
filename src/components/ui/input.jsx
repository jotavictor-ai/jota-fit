import { forwardRef } from 'react'
import { cn } from '@/lib/utils'

export const Input = forwardRef(function Input({ className, type = 'text', ...props }, ref) {
  return (
    <input
      ref={ref}
      type={type}
      className={cn(
        'h-12 w-full rounded-xl bg-background px-4 text-base text-foreground shadow-[inset_0_0_0_1px_hsl(var(--input)),inset_0_1px_2px_hsl(0_0%_0%/0.4)] transition-shadow duration-150 ease-out placeholder:text-muted-foreground focus-visible:shadow-[inset_0_0_0_1px_hsl(var(--primary)),inset_0_1px_2px_hsl(0_0%_0%/0.4)] focus-visible:outline-none aria-[invalid=true]:shadow-[inset_0_0_0_1px_hsl(var(--destructive))] disabled:opacity-50',
        className,
      )}
      {...props}
    />
  )
})
