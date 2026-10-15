import { useState } from 'react'
import { useLocation, useSearchParams } from 'react-router'
import { BackLink } from '@/components/BackLink'
import { PageHeader } from '@/components/PageHeader'
import { useAuth } from '@/features/auth/AuthProvider'
import { useToday } from '@/features/food/shared'
import { isPeriod, periodOf } from '@/lib/reports/training'
import { useReportData } from './queries'
import { ReportsView } from './ReportsView'

const TABS = [
  { id: 'treino', label: 'Treino' },
  { id: 'musculos', label: 'Músculos' },
  { id: 'corpo', label: 'Corpo' },
  { id: 'dieta', label: 'Dieta' },
  { id: 'skills', label: 'Skills' },
]

const BACK = { '/treino': 'Treino', '/': 'Hoje' }

// /progresso — relatórios da própria pessoa: Treino · Músculos · Corpo · Dieta, por Semana · Mês · Geral, e Skills.
// Aba e período ficam no endereço (voltar e recarregar mantêm). Lê só os resumos, do cache primeiro.
export function ProgressPage() {
  const { user } = useAuth()
  const location = useLocation()
  const [params, setParams] = useSearchParams()
  const [from] = useState(() => (BACK[location.state?.from] ? location.state.from : '/'))
  const today = useToday()
  const tab = TABS.some((item) => item.id === params.get('aba')) ? params.get('aba') : 'treino'
  const periodId = isPeriod(params.get('periodo')) ? params.get('periodo') : 'semana'
  const data = useReportData(user.uid)

  function update(next) {
    const merged = { aba: tab, periodo: periodId, ...next }
    // Trocar aba ou período não volta a tela para o topo.
    setParams(merged.aba === 'treino' && merged.periodo === 'semana' ? {} : merged, { replace: true, preventScrollReset: true })
  }

  return (
    <>
      <BackLink to={from}>{BACK[from]}</BackLink>
      <PageHeader title="Progresso" />
      <ReportsView
        tabs={TABS}
        tab={tab}
        onTab={(id) => update({ aba: id })}
        periodId={periodId}
        onPeriod={(id) => update({ periodo: id })}
        period={periodOf(periodId, today)}
        data={data}
        today={today}
        own
        idPrefix="progresso"
      />
    </>
  )
}
