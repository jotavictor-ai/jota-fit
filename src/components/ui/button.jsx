import { forwardRef } from 'react'
import { Slot } from '@radix-ui/react-slot'
import { cva } from 'class-variance-authority'
import { cn } from '@/lib/utils'

const buttonVariants = cva(
  'jf-press inline-flex select-none items-center justify-center gap-2 whitespace-nowrap rounded-xl font-semibold focus-visible:outline-2 disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0',
  {
    variants: {
      variant: {
        default:
          'bg-primary text-primary-foreground shadow-[inset_0_1px_0_hsl(0_0%_100%/0.25),0_1px_2px_hsl(0_0%_0%/0.4),0_8px_18px_-10px_hsl(0_0%_0%/0.7)] hover:bg-primary-strong',
        secondary: 'jf-surface-2 text-foreground hover:bg-secondary',
        ghost: 'text-foreground hover:bg-secondary',
        danger: 'bg-transparent text-destructive shadow-[inset_0_0_0_1px_hsl(var(--destructive)/0.35)] hover:bg-destructive/10',
      },
      size: {
        default: 'h-12 px-5 text-[15px] [&_svg]:size-[18px]',
        lg: 'h-14 px-6 text-base [&_svg]:size-5',
        sm: 'h-11 px-4 text-sm [&_svg]:size-4',
        icon: 'size-11 [&_svg]:size-5',
      },
    },
    defaultVariants: { variant: 'default', size: 'default' },
  },
)

export const Button = forwardRef(function Button({ className, variant, size, asChild = false, ...props }, ref) {
  const Comp = asChild ? Slot : 'button'
  return <Comp ref={ref} className={cn(buttonVariants({ variant, size }), className)} {...props} />
})
