import { cn } from '@/lib/utils'

// Pictogramas das trilhas (desenho próprio, no traço dos ícones do app): a pose que dá nome a cada trilha.
// Grade 24 × 24, traço 1,8 e pontas redondas; a cabeça é um círculo cheio. Cor pelo currentColor.
const POSES = {
  // Flexão: corpo inclinado, braço reto até o chão.
  base: (
    <>
      <path d="M3 20.6H21" opacity="0.45" />
      <circle cx="5.3" cy="9.8" r="2" fill="currentColor" stroke="none" />
      <path d="M7.4 11.1L20.6 19.6" />
      <path d="M8.6 11.9V19.6" />
    </>
  ),
  // Parada de mão: de cabeça para baixo, braços em V até o chão.
  equilibrio: (
    <>
      <path d="M4 21.2H20" opacity="0.45" />
      <path d="M7.4 20.4L11 12.6M16.6 20.4L13 12.6" />
      <circle cx="12" cy="16.4" r="1.7" fill="currentColor" stroke="none" />
      <path d="M12 12.4V2.8" />
    </>
  ),
  // L-sit: tronco de pé, pernas na horizontal, braço de apoio até o chão.
  core: (
    <>
      <path d="M3.4 21H9.4" opacity="0.45" />
      <circle cx="8" cy="4.6" r="2" fill="currentColor" stroke="none" />
      <path d="M8 7V14.6H20.8" />
      <path d="M7 8.8L6.2 20.6" />
    </>
  ),
  // Barra: braços dobrados até a barra, corpo pendurado.
  puxada: (
    <>
      <path d="M3 3.4H21" />
      <path d="M6.4 3.4L8.4 9.2L12 10.8L15.6 9.2L17.6 3.4" />
      <circle cx="12" cy="6.8" r="1.9" fill="currentColor" stroke="none" />
      <path d="M12 10.8V21" />
    </>
  ),
  // Planche: corpo na horizontal sobre o braço reto.
  planche: (
    <>
      <path d="M3 21H15" opacity="0.45" />
      <circle cx="6.2" cy="11.4" r="1.9" fill="currentColor" stroke="none" />
      <path d="M8.3 12.8H21" />
      <path d="M9.6 12.8V20.6" />
    </>
  ),
  // Front lever: na barra, corpo na horizontal, a cabeça perto das mãos.
  'front-lever': (
    <>
      <path d="M3 3.4H21" />
      <path d="M10.6 3.4L7.8 14" />
      <circle cx="5" cy="13" r="1.9" fill="currentColor" stroke="none" />
      <path d="M7.6 14.2H21" />
    </>
  ),
  // Back lever: o mesmo corpo na horizontal, de barriga para baixo, braços para trás.
  'back-lever': (
    <>
      <path d="M3 3.4H21" />
      <path d="M13.4 3.4L16.2 14" />
      <circle cx="19" cy="15.6" r="1.9" fill="currentColor" stroke="none" />
      <path d="M16.4 14.2H3" />
    </>
  ),
  // Bandeira: o poste, um braço puxa, o outro empurra, corpo na horizontal.
  bandeira: (
    <>
      <path d="M4.4 3V21" />
      <path d="M4.4 6.4L9 10.4M4.4 14.6L9 11" />
      <circle cx="11" cy="7.6" r="1.8" fill="currentColor" stroke="none" />
      <path d="M9 10.7H21" />
    </>
  ),
  // Pistol: agachado numa perna, a outra esticada à frente, braços à frente.
  pernas: (
    <>
      <path d="M3 21H21" opacity="0.45" />
      <circle cx="10.4" cy="4.8" r="1.9" fill="currentColor" stroke="none" />
      <path d="M10 7.2L8.6 14" />
      <path d="M10 8.8L18 9" />
      <path d="M8.6 14L20.6 15.2" />
      <path d="M8.6 14L13 16.6L10.2 20.6" />
    </>
  ),
}

export function Pictogram({ icon, className, title, style }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={cn('size-6 shrink-0', className)}
      style={style}
      role={title ? 'img' : undefined}
      aria-hidden={title ? undefined : true}
      aria-label={title}
    >
      {POSES[icon] ?? POSES.base}
    </svg>
  )
}
