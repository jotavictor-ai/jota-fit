import { Link } from 'react-router'
import { Camera, ChevronRight } from 'lucide-react'
import { isFotoIaLigada } from '@/lib/foto/config'
import { useAcesso } from '@/lib/plano/acesso'
import { cn } from '@/lib/utils'

// Encaixe na Nutrição (FROZEN), logo abaixo da faixa de dias.
// Mantido bem enxuto para proteger o orçamento de JS da aba Comida.
export function FotoRefeicaoEntry({ uid, date }) {
  const ligada = isFotoIaLigada()
  const { permitido, carregando } = useAcesso('foto-ia')
  if (!uid) return null

  const href = date ? `/comida/foto?date=${date}` : '/comida/foto'
  const proBadge = ligada && !carregando && !permitido

  let titulo = 'Refeição por foto · em breve'
  let sub = 'Veja como vai funcionar o registro pela câmera'
  if (ligada) {
    titulo = permitido ? 'Registrar por foto' : 'Refeição por foto'
    sub = permitido
      ? 'Tire foto do prato e revise antes de salvar'
      : 'Estime porções e macros pela foto no plano Pro'
  }

  return (
    <Link
      to={href}
      className="jf-surface mt-3 flex min-h-16 items-center gap-3 rounded-2xl px-4 py-3 text-left transition-colors duration-150 ease-out hover:bg-secondary/50 focus-visible:-outline-offset-2"
    >
      <span
        className={cn(
          'grid size-10 shrink-0 place-items-center rounded-full',
          ligada && permitido ? 'bg-primary/15 text-primary' : 'bg-secondary text-primary',
        )}
      >
        <Camera className="size-5" strokeWidth={1.85} aria-hidden="true" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex flex-wrap items-center gap-2">
          <span className="truncate text-[15px] font-semibold">{titulo}</span>
          {proBadge && (
            <span className="inline-flex items-center rounded-full bg-primary/15 px-2 py-0.5 text-xs font-semibold text-primary">
              Pro
            </span>
          )}
        </span>
        <span className="mt-0.5 block truncate text-[13px] text-muted-foreground">{sub}</span>
      </span>
      <ChevronRight className="size-5 shrink-0 text-muted-foreground" aria-hidden="true" />
    </Link>
  )
}
