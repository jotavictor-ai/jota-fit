import { useEffect, useId, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { useQueryClient } from '@tanstack/react-query'
import {
  Camera,
  Check,
  CircleCheck,
  ImagePlus,
  Plus,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react'
import { BackLink } from '@/components/BackLink'
import { Chip } from '@/components/Chip'
import { ConfirmAction } from '@/components/ConfirmAction'
import { CtaBar } from '@/components/CtaBar'
import { EmptyState } from '@/components/EmptyState'
import { ErrorBlock, ErrorLine, LoadingLine } from '@/components/Feedback'
import { Spinner } from '@/components/StatusScreen'
import { Button } from '@/components/ui/button'
import { useAuth } from '@/features/auth/AuthProvider'
import { useDayActions } from '@/features/food/actions'
import { useFoodDay } from '@/features/food/queries'
import { DISCLAIMER, foodErrorMessage, useToday } from '@/features/food/shared'
import { errorMessage } from '@/lib/errors'
import { SLOTS, isSlot, slotForHour, slotIn } from '@/lib/food/day'
import { formatGrams, formatKcal } from '@/lib/food/format'
import { analisarRefeicao, FotoAnaliseError } from '@/lib/foto/analisador'
import { AI_CONSENT_VERSION, MAX_ITENS_FOTO, isFotoIaLigada } from '@/lib/foto/config'
import { FotoImagemError, reduzirImagem } from '@/lib/foto/imagem'
import { criarRascunhoItem, rascunhoParaFoodItem, totaisRascunhos } from '@/lib/foto/itens'
import {
  fotoKeys,
  incrementAiUsage,
  revokeAiConsent,
  saveAiConsent,
  useAiConsent,
  useAiUsage,
} from '@/lib/foto/store'
import { LIMITES, liberado, usePlano } from '@/lib/plano/acesso'
import { isDateKey, monthKey, relativeDay } from '@/lib/training/dates'
import { cn, plural } from '@/lib/utils'
import { FotoItemSheet } from './FotoItemSheet'

const CONFIANCA_LABEL = {
  alta: 'Confiança alta',
  media: 'Confiança média',
  baixa: 'Confiança baixa',
}

const CONFIANCA_STYLE = {
  alta: 'bg-accent/15 text-accent',
  media: 'bg-primary/15 text-primary',
  baixa: 'bg-secondary text-muted-foreground',
}

function FotoMacrosCard({ totals }) {
  const macros = [
    ['Proteína', totals.proteinG],
    ['Carbo', totals.carbsG],
    ['Gordura', totals.fatG],
  ]
  return (
    <div className="jf-surface flex flex-wrap items-end justify-between gap-4 rounded-3xl p-5">
      <div>
        <p className="text-sm text-muted-foreground">Total estimado</p>
        <p className="mt-1 flex items-baseline gap-1.5 leading-none">
          <span className="jf-num text-[2.75rem] leading-[0.88]">{formatKcal(totals.kcal)}</span>
          <span className="text-sm text-secondary-foreground">kcal</span>
        </p>
      </div>
      <dl className="flex gap-5 text-right">
        {macros.map(([label, value]) => (
          <div key={label} className="flex flex-col-reverse">
            <dt className="text-xs text-muted-foreground">{label}</dt>
            <dd className="jf-num text-2xl leading-none">
              {formatGrams(value)}
              <span className="ml-0.5 font-sans text-xs font-normal text-muted-foreground">g</span>
            </dd>
          </div>
        ))}
      </dl>
    </div>
  )
}

function SlotStrip({ value, onChange }) {
  const listRef = useRef(null)

  useEffect(() => {
    const list = listRef.current
    if (!list) return
    const active = list.querySelector('[aria-pressed="true"]')
    if (!active) return
    const listRect = list.getBoundingClientRect()
    const tabRect = active.getBoundingClientRect()
    const nextLeft = list.scrollLeft + (tabRect.left - listRect.left) - (listRect.width - tabRect.width) / 2
    list.scrollTo({ left: Math.max(0, nextLeft), behavior: 'auto' })
  }, [value])

  return (
    <fieldset>
      <legend className="text-sm font-medium text-secondary-foreground">Refeição do dia</legend>
      <div ref={listRef} className="jf-scroll-x -mx-5 mt-2 flex gap-2 overflow-x-auto px-5">
        {SLOTS.map((item) => (
          <Chip key={item.id} pressed={value === item.id} onClick={() => onChange(item.id)}>
            {item.short}
          </Chip>
        ))}
      </div>
    </fieldset>
  )
}

function UsoMensalCard({ usadas }) {
  const limite = LIMITES.fotosIaPorMesPro
  const restantes = Math.max(0, limite - usadas)
  const ratio = Math.min(1, usadas / limite)

  return (
    <section aria-label="Uso mensal de análises por foto" className="jf-surface rounded-3xl p-5">
      <div className="flex items-end justify-between gap-4">
        <div>
          <p className="text-sm text-muted-foreground">Fotos neste mês</p>
          <p className="mt-1 flex items-baseline gap-1.5 leading-none">
            <span className="jf-num text-[2.5rem] leading-[0.88]">{restantes}</span>
            <span className="text-sm text-secondary-foreground">
              {restantes === 1 ? 'restante' : 'restantes'}
            </span>
          </p>
        </div>
        <p className="jf-tabular text-sm text-muted-foreground">
          {usadas} de {limite} usadas
        </p>
      </div>
      <div
        role="progressbar"
        aria-label="Uso mensal de fotos"
        aria-valuenow={usadas}
        aria-valuemin={0}
        aria-valuemax={limite}
        className="mt-3.5 h-1.5 overflow-hidden rounded-full bg-secondary"
      >
        <div
          className="jf-progress-fill h-full w-full rounded-full bg-primary"
          style={{ transform: `scaleX(${ratio})` }}
        />
      </div>
    </section>
  )
}

function TelaDesligada({ backHref }) {
  return (
    <EmptyState
      art="alimentacao"
      title="Em breve"
      action={
        <div className="flex w-full flex-col gap-2.5 sm:flex-row">
          <Button asChild size="lg" className="h-12 w-full sm:w-auto">
            <Link to={backHref}>Voltar para Nutrição</Link>
          </Button>
          <Button asChild variant="secondary" size="lg" className="h-12 w-full sm:w-auto">
            <Link to="/planos" state={{ from: backHref }}>
              Ver planos
            </Link>
          </Button>
        </div>
      }
    >
      O registro de refeição por foto está sendo preparado. Quando abrir, você vai tirar uma foto do prato, revisar alimentos e macros e salvar direto na refeição do dia, sem guardar a foto no app.
    </EmptyState>
  )
}

function TelaGratis({ backHref }) {
  const beneficios = [
    `Até ${LIMITES.fotosIaPorMesPro} fotos analisadas por mês com estimativa de porções e macros`,
    'Tudo editável antes de salvar na refeição do dia',
    'A foto não fica guardada no app e o restante da Nutrição continua grátis',
  ]

  return (
    <section aria-labelledby="foto-pro-titulo" className="jf-surface rounded-3xl p-5 sm:p-6">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2.5">
            <h2 id="foto-pro-titulo" className="jf-display text-[2rem] leading-[1.02]">
              Registre o prato pela foto
            </h2>
            <span className="inline-flex items-center gap-1 rounded-full bg-primary/15 px-2.5 py-1 text-xs font-semibold text-primary">
              <Sparkles className="size-3.5" aria-hidden="true" />
              Plano Pro
            </span>
          </div>
        </div>
      </div>

      <p className="mt-3 text-[15px] leading-relaxed text-secondary-foreground">
        A leitura de refeição por foto faz parte do plano Pro. Todos os outros jeitos de registrar sua dieta continuam grátis.
      </p>

      <ul className="mt-4 space-y-2.5 border-t border-border/70 pt-4">
        {beneficios.map((item) => (
          <li key={item} className="flex items-start gap-2.5 text-[15px] leading-snug">
            <Check className="mt-0.5 size-[18px] shrink-0 text-primary" strokeWidth={2.25} aria-hidden="true" />
            <span>{item}</span>
          </li>
        ))}
      </ul>

      <div className="mt-6 flex flex-col gap-2.5 sm:flex-row">
        <Button asChild size="lg" className="h-14 w-full sm:flex-1">
          <Link to="/planos" state={{ from: backHref }}>
            Ver planos
          </Link>
        </Button>
        <Button asChild variant="secondary" size="lg" className="h-14 w-full sm:flex-1">
          <Link to={backHref}>Voltar para Nutrição</Link>
        </Button>
      </div>
    </section>
  )
}

function TelaConsentimento({ onAccept, pending, error, backHref }) {
  const pontos = [
    'A foto é enviada para análise da IA do Google para estimar alimentos, gramas e macros.',
    'A imagem é reduzida no seu aparelho para até 1024 px e não fica guardada no app.',
    'A estimativa pode errar. Você sempre revisa e ajusta cada item antes de salvar.',
    'Você pode desistir quando quiser e revogar este consentimento nesta mesma tela.',
  ]

  return (
    <section aria-labelledby="consent-titulo" className="jf-surface rounded-3xl p-5 sm:p-6">
      <div className="flex items-center gap-3">
        <span className="grid size-11 shrink-0 place-items-center rounded-full bg-primary/15 text-primary">
          <ShieldCheck className="size-5" aria-hidden="true" />
        </span>
        <h2 id="consent-titulo" className="jf-display text-[1.875rem] leading-[1.02]">
          Como sua foto é usada
        </h2>
      </div>

      <p className="mt-3 text-[15px] leading-relaxed text-secondary-foreground">
        Antes da primeira análise, confirme se está de acordo com o uso da câmera neste recurso:
      </p>

      <ul className="mt-4 space-y-3 border-t border-border/70 pt-4">
        {pontos.map((texto) => (
          <li key={texto} className="flex items-start gap-2.5 text-[15px] leading-snug text-foreground">
            <Check className="mt-0.5 size-[18px] shrink-0 text-primary" strokeWidth={2.25} aria-hidden="true" />
            <span>{texto}</span>
          </li>
        ))}
      </ul>

      {error && (
        <div className="mt-4">
          <ErrorLine>{error}</ErrorLine>
        </div>
      )}

      <div className="mt-6 flex flex-col gap-2.5 sm:flex-row">
        <Button type="button" size="lg" className="h-14 w-full text-base sm:flex-1" onClick={onAccept} disabled={pending}>
          {pending && <Spinner className="size-[18px] text-primary-foreground" />}
          Entendi e quero usar
        </Button>
        <Button asChild variant="secondary" size="lg" className="h-14 w-full sm:w-auto">
          <Link to={backHref}>Agora não</Link>
        </Button>
      </div>
    </section>
  )
}

function TelaLimite({ usadas, date, backHref }) {
  const limite = LIMITES.fotosIaPorMesPro
  return (
    <section aria-labelledby="limite-titulo" className="jf-surface rounded-3xl p-5 sm:p-6">
      <p className="text-sm text-muted-foreground">Limite mensal atingido</p>
      <p className="mt-1 flex items-baseline gap-2 leading-none">
        <span className="jf-num text-[3rem] leading-[0.88] text-primary">{usadas}</span>
        <span className="jf-num text-2xl text-muted-foreground">/ {limite}</span>
        <span className="text-sm text-secondary-foreground">fotos neste mês</span>
      </p>

      <div
        role="progressbar"
        aria-label="Limite mensal de fotos atingido"
        aria-valuenow={usadas}
        aria-valuemin={0}
        aria-valuemax={limite}
        className="mt-4 h-1.5 overflow-hidden rounded-full bg-secondary"
      >
        <div className="h-full w-full rounded-full bg-primary" />
      </div>

      <h2 id="limite-titulo" className="jf-display mt-5 text-[1.75rem] leading-[1.05]">
        Sua cota deste mês acabou
      </h2>
      <p className="mt-2 text-[15px] leading-relaxed text-secondary-foreground">
        A contagem renova no dia 1º do próximo mês. Você continua podendo registrar sua comida por busca, código de barras ou texto livre.
      </p>

      <div className="mt-5 flex flex-col gap-2.5 sm:flex-row">
        <Button asChild size="lg" className="h-14 w-full sm:flex-1">
          <Link to={`/comida/escrever?date=${date}`}>Escrever o que comi</Link>
        </Button>
        <Button asChild variant="secondary" size="lg" className="h-14 w-full sm:flex-1">
          <Link to={backHref}>Voltar para Nutrição</Link>
        </Button>
      </div>
    </section>
  )
}

function TelaSalvo({ info, backHref, onAgain }) {
  return (
    <section aria-labelledby="salvo-titulo" className="jf-surface rounded-3xl p-5 sm:p-6">
      <div className="flex items-center gap-3">
        <span className="grid size-12 shrink-0 place-items-center rounded-full bg-accent/15 text-accent">
          <CircleCheck className="size-6" strokeWidth={2} aria-hidden="true" />
        </span>
        <div>
          <h2 id="salvo-titulo" className="jf-display text-[2rem] leading-none">
            Refeição salva
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {plural(info.count, 'item lançado', 'itens lançados')} {slotIn(info.slot)} · {info.queued ? 'salvo no aparelho para sincronizar' : 'já está na sua Nutrição'}
          </p>
        </div>
      </div>

      <div className="mt-5 border-t border-border/70 pt-4">
        <p className="flex items-baseline gap-1.5 leading-none">
          <span className="jf-num text-[2.5rem] leading-[0.88]">{formatKcal(info.totals.kcal)}</span>
          <span className="text-sm text-secondary-foreground">kcal</span>
        </p>
        <p className="jf-tabular mt-1.5 text-sm text-muted-foreground">
          Proteína {formatGrams(info.totals.proteinG)} g · Carbo {formatGrams(info.totals.carbsG)} g · Gordura {formatGrams(info.totals.fatG)} g
        </p>
        <p className="mt-3 text-[13px] text-muted-foreground">
          A foto usada na análise foi descartada e não ficou guardada no app.
        </p>
      </div>

      <div className="mt-6 flex flex-col gap-2.5 sm:flex-row">
        <Button asChild size="lg" className="h-14 w-full text-base sm:flex-1">
          <Link to={backHref}>Ver na Nutrição</Link>
        </Button>
        <Button type="button" variant="secondary" size="lg" className="h-14 w-full sm:w-auto" onClick={onAgain}>
          Registrar outra foto
        </Button>
      </div>
    </section>
  )
}

// /comida/foto: fluxo completo da refeição por foto com IA (frente FOTO-PLANO).
export function FotoRefeicaoPage({ analisador }) {
  const { user } = useAuth()
  const uid = user.uid
  const queryClient = useQueryClient()
  const today = useToday()
  const month = monthKey(today)
  const [params] = useSearchParams()
  const date = isDateKey(params.get('date')) && params.get('date') <= today ? params.get('date') : today
  const fallbackSlot = isSlot(params.get('slot')) ? params.get('slot') : slotForHour(new Date().getHours())
  const backHref = date === today ? '/comida' : `/comida?date=${date}`

  const ligada = isFotoIaLigada()
  const planoState = usePlano()
  const temAcessoFoto = liberado('foto-ia', planoState.plano)

  // Mantém o dia carregado para conferir o limite de 120 itens e somar na cache da Nutrição.
  useFoodDay(uid, date, { enabled: ligada && temAcessoFoto })
  const actions = useDayActions(uid, date)

  const consentQuery = useAiConsent(uid, { enabled: ligada && temAcessoFoto })
  const consentido = consentQuery.data?.version === AI_CONSENT_VERSION
  const usageQuery = useAiUsage(uid, month, { enabled: ligada && temAcessoFoto && consentido })

  const [consentPending, setConsentPending] = useState(false)
  const [consentError, setConsentError] = useState(null)
  const [revokePending, setRevokePending] = useState(false)
  const [revokeError, setRevokeError] = useState(null)

  // Fluxo da foto: 'pronto' | 'analisando' | 'erro' | 'resultado' | 'salvo'
  const [phase, setPhase] = useState('pronto')
  const [analiseEtapa, setAnaliseEtapa] = useState('')
  const [previewUrl, setPreviewUrl] = useState(null)
  const [analiseErro, setAnaliseErro] = useState(null)
  const [exemplo, setExemplo] = useState(false)
  const [itens, setItens] = useState([])
  const [slot, setSlot] = useState(fallbackSlot)
  const [editing, setEditing] = useState(null)
  const [saveError, setSaveError] = useState(null)
  const [saving, setSaving] = useState(false)
  const [savedInfo, setSavedInfo] = useState(null)

  const cameraInputRef = useRef(null)
  const galleryInputRef = useRef(null)
  const abortRef = useRef(null)
  const inputId = useId()

  useEffect(() => {
    return () => {
      abortRef.current?.abort()
    }
  }, [])

  function limparSelecao() {
    abortRef.current?.abort()
    abortRef.current = null
    setPreviewUrl(null)
    setItens([])
    setExemplo(false)
    setAnaliseErro(null)
    setSaveError(null)
    setEditing(null)
    setPhase('pronto')
  }

  async function handleAcceptConsent() {
    setConsentPending(true)
    setConsentError(null)
    try {
      const saved = await saveAiConsent(uid, AI_CONSENT_VERSION)
      queryClient.setQueryData(fotoKeys.consent(uid), saved)
    } catch (err) {
      setConsentError(errorMessage(err))
    } finally {
      setConsentPending(false)
    }
  }

  async function handleRevokeConsent() {
    setRevokePending(true)
    setRevokeError(null)
    try {
      await revokeAiConsent(uid)
      queryClient.setQueryData(fotoKeys.consent(uid), null)
      limparSelecao()
    } catch (err) {
      setRevokeError(errorMessage(err))
    } finally {
      setRevokePending(false)
    }
  }

  async function handleFileSelected(event) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return

    const usadasAtuais = usageQuery.data ?? 0
    if (usadasAtuais >= LIMITES.fotosIaPorMesPro) {
      limparSelecao()
      return
    }

    abortRef.current?.abort()
    const controller = new AbortController()
    abortRef.current = controller

    setAnaliseErro(null)
    setSaveError(null)
    setPreviewUrl(null)
    setAnaliseEtapa('Reduzindo a foto no aparelho')
    setPhase('analisando')

    try {
      const reduzida = await reduzirImagem(file)
      if (controller.signal.aborted) return

      setPreviewUrl(reduzida.dataUrl)
      setAnaliseEtapa('Identificando alimentos e porções')

      const resposta = await analisarRefeicao(
        { base64: reduzida.base64, mimeType: reduzida.mimeType },
        { executor: analisador, signal: controller.signal },
      )
      if (controller.signal.aborted) return

      try {
        const novoTotal = await incrementAiUsage(uid, month)
        queryClient.setQueryData(fotoKeys.usage(uid, month), novoTotal)
      } catch (usageErr) {
        if (usageErr?.code === 'foto/limite-mensal') {
          queryClient.setQueryData(fotoKeys.usage(uid, month), LIMITES.fotosIaPorMesPro)
          setPreviewUrl(null)
          setPhase('pronto')
          return
        }
        // Falha pontual no contador após análise não descarta a revisão da pessoa.
      }

      setExemplo(Boolean(resposta.exemplo))
      setItens(resposta.itens.map((item) => criarRascunhoItem(item)))
      setPhase('resultado')
    } catch (err) {
      if (controller.signal.aborted || err?.code === 'foto/cancelada') {
        setPreviewUrl(null)
        setPhase('pronto')
        return
      }
      const msg =
        err instanceof FotoImagemError || err instanceof FotoAnaliseError
          ? err.message
          : errorMessage(err)
      setAnaliseErro(msg)
      setPhase('erro')
    } finally {
      if (abortRef.current === controller) abortRef.current = null
    }
  }

  function handleSaveItem(salvo) {
    setSaveError(null)
    if (editing?.mode === 'add') {
      setItens((prev) => [...prev, salvo].slice(0, MAX_ITENS_FOTO))
    } else {
      setItens((prev) => prev.map((item) => (item.id === salvo.id ? salvo : item)))
    }
    setEditing(null)
  }

  function handleRemoveItem(id) {
    setSaveError(null)
    setItens((prev) => prev.filter((item) => item.id !== id))
    if (editing?.item?.id === id) setEditing(null)
  }

  const totals = totaisRascunhos(itens)

  async function handleSaveMeal() {
    if (!itens.length || saving) return
    setSaving(true)
    setSaveError(null)
    try {
      const now = Date.now()
      const foodItems = itens.map((item, index) =>
        rascunhoParaFoodItem(item, { slot, now: now + index }),
      )
      const outcome = await actions.add(foodItems)
      // Descarta a imagem da memória assim que os itens são lançados.
      setPreviewUrl(null)
      setSavedInfo({
        count: foodItems.length,
        slot,
        totals,
        queued: outcome === 'queued',
      })
      setItens([])
      setPhase('salvo')
    } catch (err) {
      setSaveError(foodErrorMessage(err))
    } finally {
      setSaving(false)
    }
  }

  let body
  const usadas = usageQuery.data ?? 0
  const limiteAtingido = usadas >= LIMITES.fotosIaPorMesPro

  if (!ligada) {
    body = <TelaDesligada backHref={backHref} />
  } else if (planoState.carregando) {
    body = (
      <div className="jf-surface rounded-3xl px-5 py-2">
        <LoadingLine>Conferindo seu plano</LoadingLine>
      </div>
    )
  } else if (planoState.erro) {
    body = (
      <div className="jf-surface rounded-3xl p-5">
        <ErrorBlock
          message={`Não consegui conferir seu plano agora. ${errorMessage(planoState.erro)}`}
          onRetry={() => planoState.refetch()}
        />
        <Button asChild variant="secondary" className="mt-4 w-full sm:w-auto">
          <Link to={backHref}>Voltar para Nutrição</Link>
        </Button>
      </div>
    )
  } else if (!temAcessoFoto) {
    body = <TelaGratis backHref={backHref} />
  } else if (consentQuery.isPending) {
    body = (
      <div className="jf-surface rounded-3xl px-5 py-2">
        <LoadingLine>Abrindo registro por foto</LoadingLine>
      </div>
    )
  } else if (consentQuery.isError) {
    body = (
      <div className="jf-surface rounded-3xl p-5">
        <ErrorBlock message={errorMessage(consentQuery.error)} onRetry={() => consentQuery.refetch()} />
      </div>
    )
  } else if (!consentido) {
    body = (
      <TelaConsentimento
        onAccept={handleAcceptConsent}
        pending={consentPending}
        error={consentError}
        backHref={backHref}
      />
    )
  } else if (usageQuery.isPending) {
    body = (
      <div className="jf-surface rounded-3xl px-5 py-2">
        <LoadingLine>Conferindo suas fotos deste mês</LoadingLine>
      </div>
    )
  } else if (usageQuery.isError) {
    body = (
      <div className="jf-surface rounded-3xl p-5">
        <ErrorBlock
          message={`Não consegui conferir seu limite mensal. ${errorMessage(usageQuery.error)}`}
          onRetry={() => usageQuery.refetch()}
        />
      </div>
    )
  } else if (phase === 'salvo' && savedInfo) {
    body = (
      <TelaSalvo
        info={savedInfo}
        backHref={backHref}
        onAgain={() => {
          setSavedInfo(null)
          limparSelecao()
        }}
      />
    )
  } else if (limiteAtingido && phase !== 'resultado') {
    body = <TelaLimite usadas={usadas} date={date} backHref={backHref} />
  } else if (phase === 'analisando') {
    body = (
      <section aria-live="polite" className="jf-surface rounded-3xl p-5 sm:p-6">
        {previewUrl && (
          <div className="mb-5 overflow-hidden rounded-2xl bg-background outline outline-1 outline-white/10">
            <img
              src={previewUrl}
              alt="Foto da refeição em análise"
              className="aspect-[4/3] w-full object-cover"
            />
          </div>
        )}
        <div className="flex items-center gap-3">
          <Spinner className="size-5 shrink-0 text-primary" />
          <div>
            <p className="font-semibold">{analiseEtapa || 'Analisando a foto'}</p>
            <p className="text-sm text-muted-foreground">A foto não fica guardada no app.</p>
          </div>
        </div>
        <Button type="button" variant="secondary" className="mt-5 w-full sm:w-auto" onClick={limparSelecao}>
          Cancelar
        </Button>
      </section>
    )
  } else if (phase === 'resultado') {
    body = (
      <div className="space-y-4">
        {exemplo && (
          <p
            role="status"
            className="rounded-2xl bg-primary/12 px-4 py-3 text-sm text-primary shadow-[inset_0_0_0_1px_hsl(var(--primary)/0.3)]"
          >
            Exemplo de teste: estimativa simulada para validação, sem chamada externa da IA.
          </p>
        )}

        {previewUrl && (
          <div className="jf-surface flex flex-col gap-3 rounded-3xl p-4 sm:flex-row sm:items-center">
            <div className="flex min-w-0 flex-1 items-center gap-3.5">
              <img
                src={previewUrl}
                alt="Prévia temporária do prato"
                className="size-16 shrink-0 rounded-2xl object-cover outline outline-1 outline-white/10"
              />
              <div className="min-w-0">
                <p className="font-semibold">Revise antes de salvar</p>
                <p className="mt-0.5 text-[13px] leading-snug text-muted-foreground">
                  Toque em qualquer item para ajustar gramas, nome ou macros.
                </p>
              </div>
            </div>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              className="w-full shrink-0 sm:w-auto"
              onClick={limparSelecao}
              disabled={saving}
            >
              <RefreshCw />
              Outra foto
            </Button>
          </div>
        )}

        <FotoMacrosCard totals={totals} />

        <SlotStrip value={slot} onChange={setSlot} />

        {itens.length > 0 ? (
          <section aria-labelledby="foto-itens-titulo">
            <div className="mb-3 flex items-center justify-between gap-2">
              <h2 id="foto-itens-titulo" className="jf-display text-[1.75rem]">
                Alimentos ({itens.length})
              </h2>
              {itens.length < MAX_ITENS_FOTO && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setEditing({ mode: 'add', item: null })}
                >
                  <Plus />
                  Adicionar item
                </Button>
              )}
            </div>

            <ul
              aria-label="Alimentos estimados pela foto"
              className="jf-surface divide-y divide-border/70 overflow-hidden rounded-3xl"
            >
              {itens.map((item) => (
                <li key={item.id} className="flex items-center gap-1 pr-1.5">
                  <button
                    type="button"
                    onClick={() => setEditing({ mode: 'edit', item })}
                    className="flex min-h-[4.75rem] min-w-0 flex-1 items-center gap-3 py-3.5 pl-4 text-left transition-colors duration-150 ease-out hover:bg-secondary/40 focus-visible:-outline-offset-2"
                  >
                    <span className="min-w-0 flex-1">
                      <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                        <span className="truncate font-semibold">{item.nome}</span>
                        {item.confianca && (
                          <span
                            className={cn(
                              'inline-flex shrink-0 items-center rounded-full px-2 py-0.5 text-[11px] font-semibold',
                              CONFIANCA_STYLE[item.confianca],
                            )}
                          >
                            {CONFIANCA_LABEL[item.confianca]}
                          </span>
                        )}
                      </span>
                      <span className="jf-tabular mt-1 block truncate text-[13px] text-muted-foreground">
                        {item.gramas} g · P {formatGrams(item.proteina)}g · C {formatGrams(item.carboidrato)}g · G {formatGrams(item.gordura)}g
                      </span>
                    </span>
                    <span className="shrink-0 text-right leading-none">
                      <span className="jf-num text-xl">{formatKcal(item.kcal)}</span>
                      <span className="ml-1 text-xs text-muted-foreground">kcal</span>
                    </span>
                  </button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="shrink-0"
                    aria-label={`Remover ${item.nome}`}
                    onClick={() => handleRemoveItem(item.id)}
                  >
                    <X />
                  </Button>
                </li>
              ))}
            </ul>
          </section>
        ) : (
          <EmptyState
            art="alimentacao"
            title="Nenhum item na lista"
            action={
              <div className="flex w-full flex-col gap-2.5 sm:flex-row">
                <Button type="button" className="w-full sm:w-auto" onClick={() => setEditing({ mode: 'add', item: null })}>
                  <Plus />
                  Adicionar alimento
                </Button>
                <Button type="button" variant="secondary" className="w-full sm:w-auto" onClick={limparSelecao}>
                  Escolher outra foto
                </Button>
              </div>
            }
          >
            Você removeu todos os alimentos estimados. Adicione manualmente ou envie outra foto.
          </EmptyState>
        )}

        <ErrorLine>{saveError}</ErrorLine>

        <p className="text-[13px] text-muted-foreground">
          {DISCLAIMER} A foto não fica guardada depois de salvar.
        </p>
      </div>
    )
  } else {
    body = (
      <div className="space-y-4">
        <UsoMensalCard usadas={usadas} />

        {phase === 'erro' && analiseErro && (
          <div className="rounded-3xl bg-destructive/[0.07] p-5 shadow-[inset_0_0_0_1px_hsl(var(--destructive)/0.35)]">
            <ErrorLine>{analiseErro}</ErrorLine>
            <div className="mt-4 flex flex-wrap gap-2">
              <Button type="button" variant="secondary" size="sm" onClick={() => galleryInputRef.current?.click()}>
                Escolher outra foto
              </Button>
              <Button type="button" variant="ghost" size="sm" onClick={limparSelecao}>
                Fechar aviso
              </Button>
            </div>
          </div>
        )}

        <section aria-labelledby="foto-captura-titulo" className="jf-surface rounded-3xl p-5 sm:p-6">
          <h2 id="foto-captura-titulo" className="jf-display text-[1.875rem] leading-none">
            Enviar foto do prato
          </h2>
          <p className="mt-2 text-[15px] leading-relaxed text-secondary-foreground">
            Fotografe de cima, com boa luz. A imagem é reduzida no aparelho para até 1024 px e descartada depois da análise.
          </p>

          <input
            ref={cameraInputRef}
            id={`${inputId}-camera`}
            type="file"
            accept="image/*"
            capture="environment"
            className="sr-only"
            aria-label="Tirar foto da refeição"
            onChange={handleFileSelected}
          />
          <input
            ref={galleryInputRef}
            id={`${inputId}-galeria`}
            type="file"
            accept="image/*"
            className="sr-only"
            aria-label="Escolher foto da galeria"
            onChange={handleFileSelected}
          />

          <div className="mt-5 flex flex-col gap-2.5 sm:flex-row">
            <Button
              type="button"
              size="lg"
              className="h-14 w-full text-base sm:flex-1"
              onClick={() => cameraInputRef.current?.click()}
            >
              <Camera />
              Tirar foto
            </Button>
            <Button
              type="button"
              variant="secondary"
              size="lg"
              className="h-14 w-full text-base sm:flex-1"
              onClick={() => galleryInputRef.current?.click()}
            >
              <ImagePlus />
              Escolher da galeria
            </Button>
          </div>
        </section>

        <div className="pt-2">
          <ConfirmAction
            size="sm"
            className="w-full sm:w-auto"
            label="Revogar consentimento da foto com IA"
            message="Revogar consentimento? Você deixa de enviar fotos para análise até confirmar de novo. Nada da sua Nutrição é apagado."
            confirmLabel="Revogar"
            pending={revokePending}
            onConfirm={handleRevokeConsent}
          />
          {revokeError && (
            <div className="mt-2">
              <ErrorLine>{revokeError}</ErrorLine>
            </div>
          )}
        </div>
      </div>
    )
  }

  return (
    <>
      <BackLink to={backHref}>Nutrição</BackLink>

      <header className="mb-5 mt-3">
        <h1 className="jf-display text-[2.5rem] leading-[0.95] sm:text-5xl">Refeição por foto</h1>
        <p className="mt-1.5 text-muted-foreground">
          {ligada
            ? `${relativeDay(date, today) === 'hoje' ? 'Hoje' : relativeDay(date, today)} · estimativa rápida para revisar e salvar no dia`
            : 'Em breve na sua Nutrição'}
        </p>
      </header>

      {body}

      {ligada && temAcessoFoto && consentido && phase === 'resultado' && itens.length > 0 && (
        <CtaBar>
          <Button
            type="button"
            size="lg"
            className="h-14 w-full rounded-2xl text-base"
            onClick={handleSaveMeal}
            disabled={saving}
          >
            {saving && <Spinner className="size-[18px] text-primary-foreground" />}
            Salvar {plural(itens.length, 'item', 'itens')} {slotIn(slot)} · {formatKcal(totals.kcal)} kcal
          </Button>
        </CtaBar>
      )}

      <FotoItemSheet
        target={editing}
        onClose={() => setEditing(null)}
        onSave={handleSaveItem}
        onRemove={handleRemoveItem}
      />
    </>
  )
}
