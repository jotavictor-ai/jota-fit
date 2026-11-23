import { BrandMark } from '@/components/BrandMark'

// Sem links nem dados do usuário enquanto Auth/Profile não autorizam a rota.
export function AppOpening({ profile = false }) {
  return (
    <main className="min-h-dvh">
      <div className="jf-safe-top border-b border-border/40">
        <div className="mx-auto flex h-16 max-w-[720px] items-center px-5">
          <BrandMark />
        </div>
      </div>
      <div className="mx-auto w-full max-w-[720px] px-5 pt-10" role="status">
        <p className="text-sm text-muted-foreground">{profile ? 'Abrindo seu perfil…' : 'Abrindo o app…'}</p>
        <div className="jf-surface mt-6 h-40 rounded-3xl" aria-hidden="true" />
      </div>
    </main>
  )
}
