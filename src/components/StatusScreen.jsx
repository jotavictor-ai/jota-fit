import { LoaderCircle } from 'lucide-react'
import { Monogram } from '@/components/BrandMark'
import { Button } from '@/components/ui/button'

export function Spinner({ className = 'size-5' }) {
  return <LoaderCircle className={`jf-spin text-primary ${className}`} aria-hidden="true" />
}

// Tela cheia para carregando / erro antes do shell existir.
export function StatusScreen({ title, message, action, onAction, loading = false }) {
  return (
    <main className="grid min-h-dvh place-items-center px-6">
      <div className="flex max-w-sm flex-col items-center text-center" role={loading ? 'status' : 'alert'}>
        <Monogram className="h-9 text-primary" />
        {loading ? (
          <span className="mt-6 flex items-center gap-2 text-sm text-muted-foreground">
            <Spinner className="size-4" />
            {title ?? 'Carregando'}
          </span>
        ) : (
          <>
            <h1 className="jf-display mt-6 text-3xl">{title}</h1>
            {message && <p className="mt-2 text-muted-foreground">{message}</p>}
            {action && (
              <Button className="mt-6" onClick={onAction}>
                {action}
              </Button>
            )}
          </>
        )}
      </div>
    </main>
  )
}
