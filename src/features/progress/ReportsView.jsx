import { PillTabs, TabPanel } from '@/components/PillTabs'
import { Segmented } from '@/components/Segmented'
import { OwnSkillsReport } from '@/features/skills/SkillsReport'
import { PERIODS, periodLabel } from '@/lib/reports/training'
import { BodyReport } from './BodyReport'
import { DietReport } from './DietReport'
import { MusclesReport } from './MusclesReport'
import { Loaded } from './parts'
import { TrainingReport } from './TrainingReport'

// Primeira data com dado da aba (para "Desde 8 de jul" no Geral).
function firstDateFor(tab, data) {
  if (tab === 'corpo') return data.body.data?.first?.date ?? null
  if (tab === 'dieta') return Object.keys(data.nutrition.data?.days ?? {}).sort()[0] ?? null
  return Object.keys(data.reports.data?.days ?? {}).sort()[0] ?? null
}

// Conteúdo de uma aba dos relatórios, com as leituras que ela precisa. `own`: é a própria pessoa (links para
// registrar e para o resumo do treino); o personal vê o mesmo, só leitura.
export function ReportPanel({ tab, data, period, today, own, alunoId, muscles = false }) {
  if (tab === 'treino' || tab === 'musculos') {
    const content = (
      <Loaded queries={[data.reports, data.training]} label="Carregando os relatórios">
        {tab === 'treino' ? (
          <>
            <TrainingReport reports={data.reports.data} training={data.training.data} period={period} today={today} own={own} />
            {muscles && (
              <div className="mt-8">
                <h3 className="jf-display mb-4 text-[1.75rem]">Músculos</h3>
                <MusclesReport reports={data.reports.data} training={data.training.data} program={data.program.data} period={period} own={own} />
              </div>
            )}
          </>
        ) : (
          <MusclesReport reports={data.reports.data} training={data.training.data} program={data.program.data} period={period} own={own} />
        )}
      </Loaded>
    )
    return content
  }
  if (tab === 'corpo') {
    return (
      <Loaded queries={[data.body]} label="Carregando o peso">
        <BodyReport body={data.body.data} profile={data.profile.data} period={period} today={today} own={own} />
      </Loaded>
    )
  }
  return (
    <Loaded queries={[data.nutrition, data.profile]} label="Carregando a dieta">
      <DietReport nutrition={data.nutrition.data} profile={data.profile.data} period={period} today={today} own={own} alunoId={alunoId} />
    </Loaded>
  )
}

// Período em segmentado (Semana · Mês · Geral) e o intervalo que ele cobre.
export function PeriodControl({ periodId, onPeriod, period, tab, data }) {
  return (
    <>
      <Segmented options={PERIODS} value={periodId} onChange={onPeriod} label="Período" />
      <p className="mt-3 px-1 text-[13px] text-muted-foreground" aria-live="polite">
        {periodLabel(period, firstDateFor(tab, data))}
      </p>
    </>
  )
}

// Abas em pílula + período + a aba escolhida (aluno em /progresso). A aba Skills não tem período: mostra os
// últimos meses e o XP desde a primeira conquista.
export function ReportsView({ tabs, tab, onTab, periodId, onPeriod, period, data, today, own, idPrefix }) {
  return (
    <>
      <PillTabs tabs={tabs} value={tab} onChange={onTab} label="Relatórios" idPrefix={idPrefix} fill />
      {tab !== 'skills' && (
        <div className="mt-3">
          <PeriodControl periodId={periodId} onPeriod={onPeriod} period={period} tab={tab} data={data} />
        </div>
      )}
      <TabPanel idPrefix={idPrefix} id={tab} className={tab === 'skills' ? 'mt-4' : 'mt-3'}>
        {tab === 'skills' ? <OwnSkillsReport today={today} /> : <ReportPanel tab={tab} data={data} period={period} today={today} own={own} />}
      </TabPanel>
    </>
  )
}
