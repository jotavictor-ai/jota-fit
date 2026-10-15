// Fixo no pé, acima da área segura: a ação principal da tela sempre à mão (telas sem a navegação em ilha).
export function CtaBar({ children }) {
  return (
    <div className="jf-cta-bar jf-safe-bottom pointer-events-none fixed inset-x-0 bottom-0 z-30 flex justify-center px-5 pt-8">
      <div className="pointer-events-auto w-full max-w-[680px]">{children}</div>
    </div>
  )
}
