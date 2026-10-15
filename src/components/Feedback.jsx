import { CircleAlert } from 'lucide-react'
import { Spinner } from '@/components/StatusScreen'
import { Button } from '@/components/ui/button'

export function ErrorLine({ children, id }) {
  if (!children) return null
  return (
    <p id={id} role="alert" className="flex items-start gap-2 text-sm text-destructive">
      <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
      {children}
    </p>
  )
}

export function LoadingLine({ children }) {
  return (
    <p role="status" className="flex min-h-14 items-center gap-3 text-sm text-muted-foreground">
      <Spinner className="size-4" />
      {children}
    </p>
  )
}

export function ErrorBlock({ message, onRetry }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 py-2">
      <ErrorLine>{message}</ErrorLine>
      {onRetry && (
        <Button variant="ghost" size="sm" onClick={onRetry}>
          Tentar de novo
        </Button>
      )}
    </div>
  )
}
