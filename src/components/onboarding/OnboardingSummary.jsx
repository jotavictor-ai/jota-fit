import { MapPin } from 'lucide-react'
import { BrandMark } from '@/components/BrandMark'
import { summaryRows } from '@/lib/intake/model'

export function OnboardingSummary({ intake }) {
  const rows = summaryRows(intake, { compact: true })
  return (
    <section aria-label="Resumo do treino" className="jf-onboard-panel rounded-3xl p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <BrandMark />
        <span className="rounded-full bg-secondary px-3 py-1 text-sm font-medium">{rows.find(row => row.step === 'experiencia').value}</span>
      </div>
      <p className="mt-5 text-sm text-muted-foreground">Seu objetivo</p>
      <p className="jf-display mt-1 text-[2.5rem] text-primary">{rows.find(row => row.step === 'objetivo').value}</p>
      <dl className="mt-5 grid grid-cols-2 gap-4 border-y border-border py-4">
        <div className="flex flex-col-reverse">
          <dt className="mt-1 text-sm text-muted-foreground">dias por semana</dt>
          <dd className="jf-num text-4xl leading-none">{intake.daysPerWeek}</dd>
        </div>
        <div className="flex flex-col-reverse border-l border-border pl-5">
          <dt className="mt-1 text-sm text-muted-foreground">minutos por treino</dt>
          <dd className="jf-num text-4xl leading-none">{intake.sessionMin}</dd>
        </div>
      </dl>
      <p className="mt-4 flex items-start gap-2 text-[15px]">
        <MapPin aria-hidden="true" className="mt-0.5 size-[18px] shrink-0 text-primary" />
        {rows.find(row => row.step === 'local').value}
      </p>
    </section>
  )
}
