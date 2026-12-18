import { CommunityHeader } from './CommunityTabs'

// Fundação da onda social (18/12/2026): tela provisória de cada rota nova. Cada frente troca a sua pelo componente
// real; nenhuma tela entregue pode continuar usando este arquivo.
export function StubScreen({ title, community = true }) {
  return (
    <>
      {community ? <CommunityHeader /> : <h1 className="jf-display mb-4 mt-4 text-[2.75rem]">{title}</h1>}
      <p role="status" className="jf-surface rounded-3xl px-5 py-6 text-muted-foreground">
        {title}: em construção.
      </p>
    </>
  )
}
