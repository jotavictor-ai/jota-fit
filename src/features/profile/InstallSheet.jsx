import { EllipsisVertical, Share } from 'lucide-react'
import { Sheet } from '@/components/Sheet'
import { Button } from '@/components/ui/button'
import { requestNativeInstall, useAppInstalled, useInstallMethod } from './install'

function Steps({ title, steps }) {
  return (
    <section className="mt-6 first:mt-1">
      <h3 className="text-[15px] font-semibold">{title}</h3>
      <ol className="mt-3 space-y-3">
        {steps.map((step, index) => (
          <li key={index} className="flex gap-3">
            <span aria-hidden="true" className="jf-num grid size-7 shrink-0 place-items-center rounded-full bg-primary/[0.14] text-[15px] text-primary">
              {index + 1}
            </span>
            <p className="pt-0.5 text-[15px] leading-snug text-secondary-foreground">{step}</p>
          </li>
        ))}
      </ol>
    </section>
  )
}

const inline = 'mx-0.5 inline size-[18px] align-[-3px] text-foreground'

// Como pôr o Jota Fit na tela de início (PWA): Android pelo Chrome, iPhone pelo Safari.
export function InstallSheet({ open, onClose, iphoneOnly = false }) {
  const installed = useAppInstalled()
  const method = useInstallMethod()
  if (!open || installed) return null
  if (method === 'native') {
    return (
      <Sheet open onClose={onClose} title="Instalar Jota Fit">
        <Button className="w-full" onClick={() => { onClose(); requestNativeInstall() }}>Instalar Jota Fit</Button>
      </Sheet>
    )
  }
  const host = globalThis.location?.host ?? 'jota-fit.web.app'
  return (
    <Sheet open={open} onClose={onClose} title="Instalar no celular" subtitle="Abre em tela cheia, como um app, e funciona sem internet na academia.">
      {!iphoneOnly && method !== 'ios' && <Steps
        title="Android (Chrome)"
        steps={[
          `Abra ${host} no Chrome.`,
          <>
            Toque no menu <EllipsisVertical className={inline} aria-label="de três pontinhos" /> no canto de cima.
          </>,
          'Toque em “Instalar app” (ou “Adicionar à tela inicial”) e confirme.',
        ]}
      />}
      <Steps
        title="iPhone (Safari)"
        steps={[
          `Abra ${host} no Safari.`,
          <>
            Toque em Compartilhar <Share className={inline} aria-hidden="true" /> na barra de baixo.
          </>,
          'Role a lista e toque em “Adicionar à Tela de Início”, depois em “Adicionar”.',
        ]}
      />
      <p className="mt-6 text-[14px] leading-snug text-muted-foreground">O ícone do Jota Fit aparece na tela de início. Quando houver versão nova, o próprio app avisa.</p>
    </Sheet>
  )
}
