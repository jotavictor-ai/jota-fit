import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Button } from '@/components/ui/button'
import { trainingKeys } from './queries'

const LABELS = {
  start: 'Não foi possível iniciar o treino. Tente novamente.',
  finish: 'Não foi possível concluir o treino. A sessão continua em andamento.',
  discard: 'Não foi possível descartar o treino. A sessão continua em andamento.',
  edit: 'Não foi possível salvar as alterações. O resumo anterior foi restaurado.',
  delete: 'Não foi possível excluir o treino. O resumo anterior foi restaurado.',
}

export function LateWriteNotice({ uid }) {
  const queryClient = useQueryClient()
  const key = trainingKeys.writeIssue(uid)
  const { data: issue } = useQuery({ queryKey: key, queryFn: () => null, enabled: false })
  if (!issue) return null
  return (
    <div role="alert" className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-destructive/10 px-4 py-3 text-sm text-foreground">
      <p>{LABELS[issue.operation]} {issue.message}</p>
      <Button variant="ghost" size="sm" onClick={() => queryClient.setQueryData(key, null)}>Entendi</Button>
    </div>
  )
}
