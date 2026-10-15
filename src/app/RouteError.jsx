import { useRouteError } from 'react-router'
import { StatusScreen } from '@/components/StatusScreen'

// Pedaço do app que não carregou (deploy novo apagou o arquivo antigo, ou sem internet antes do cache).
function isChunkError(error) {
  return /dynamically imported module|module script failed|Failed to fetch|error loading dynamically/i.test(String(error?.message ?? error ?? ''))
}

// Erro numa tela: no lugar da tela do roteador (em inglês, de desenvolvedor), uma saída clara.
export function RouteError() {
  const error = useRouteError()
  const chunk = isChunkError(error)
  return (
    <StatusScreen
      title={chunk ? 'Tem versão nova do app' : 'Algo deu errado nesta tela'}
      message={chunk ? 'Recarregue para abrir a versão nova. Sem internet, tente de novo quando voltar.' : 'Recarregue o app. Se o erro voltar, tente mais tarde.'}
      action="Recarregar"
      onAction={() => window.location.reload()}
    />
  )
}
