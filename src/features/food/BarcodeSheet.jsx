import { useEffect, useEffectEvent, useId, useRef, useState } from 'react'
import { CameraOff, ScanBarcode, Search } from 'lucide-react'
import { ErrorLine, LoadingLine } from '@/components/Feedback'
import { Sheet } from '@/components/Sheet'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { normalizeBarcode } from '@/lib/food/off'
import { startScanner } from './scanner'

const CAMERA_TEXT = {
  starting: 'Abrindo a câmera…',
  on: 'Aponte para o código de barras da embalagem.',
  denied: 'Sem permissão para a câmera. Libere nas configurações do navegador ou digite o código.',
  off: 'Câmera indisponível neste aparelho. Digite o código abaixo.',
  interrupted: 'A câmera parou.',
  read: 'Código lido.',
}

// Câmera (quando existe) e o campo para digitar. `onLookup(code)` resolve o código (cache ou OFF).
function Scanner({ onLookup }) {
  const video = useRef(null)
  const formId = useId()
  const [camera, setCamera] = useState('starting')
  const [attempt, setAttempt] = useState(0)
  const [code, setCode] = useState('')
  const [error, setError] = useState(null)
  const [searching, setSearching] = useState(false)
  const busy = useRef(false)
  const cameraFailed = ['denied', 'off', 'interrupted'].includes(camera)

  async function lookup(raw) {
    const normalized = normalizeBarcode(raw)
    if (!normalized) {
      setError('O código tem de 8 a 14 números.')
      return
    }
    if (busy.current) return
    busy.current = true
    setError(null)
    setSearching(true)
    try {
      await onLookup(normalized)
    } catch {
      setError('Não deu para buscar agora. Tente de novo.')
    } finally {
      busy.current = false
      setSearching(false)
    }
  }
  const onDetected = useEffectEvent((value) => {
    setCamera('read')
    setCode(value)
    lookup(value)
  })

  useEffect(() => {
    let current
    let detected = false
    function closeCamera() {
      current?.abort()
      current = null
    }
    function openCamera() {
      if (current || detected || document.hidden) return
      const session = new AbortController()
      current = session
      startScanner(video.current, value => {
        detected = true
        closeCamera()
        onDetected(value)
      }, {
        signal: session.signal,
        onEnded: () => {
          closeCamera()
          setCamera('interrupted')
        },
      }).then(() => {
        if (!session.signal.aborted) setCamera('on')
      }).catch(err => {
        if (!session.signal.aborted) setCamera(err?.name === 'NotAllowedError' ? 'denied' : 'off')
      })
    }
    function onVisibility() {
      if (document.hidden) {
        closeCamera()
        if (!detected) setCamera('starting')
      } else {
        openCamera()
      }
    }
    openCamera()
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      document.removeEventListener('visibilitychange', onVisibility)
      closeCamera()
    }
  }, [attempt])

  function retryCamera() {
    setCamera('starting')
    setAttempt(previous => previous + 1)
  }

  return (
    <>
      <div className="relative overflow-hidden rounded-2xl bg-background shadow-[inset_0_0_0_1px_hsl(var(--border))]" style={{ aspectRatio: camera === 'on' || camera === 'starting' ? '4 / 3' : undefined }}>
        <video ref={video} muted playsInline aria-label="Prévia da câmera para ler o código de barras" className={camera === 'on' ? 'block size-full object-cover' : 'hidden'} />
        {camera === 'on' && <span aria-hidden="true" className="pointer-events-none absolute inset-x-8 top-1/2 h-24 -translate-y-1/2 rounded-xl shadow-[0_0_0_2px_hsl(var(--primary)),0_0_0_999px_hsl(240_10%_2%/0.45)]" />}
        <p role="status" className={camera === 'on' ? 'absolute inset-x-0 bottom-0 bg-background/80 px-4 py-2 text-center text-[13px]' : 'flex items-start gap-3 px-4 py-4 text-[15px] text-secondary-foreground'}>
          {cameraFailed && <CameraOff className="mt-0.5 size-5 shrink-0 text-muted-foreground" aria-hidden="true" />}
          {CAMERA_TEXT[camera]}
        </p>
        {cameraFailed && <Button type="button" variant="secondary" size="sm" className="mx-4 mb-4" onClick={retryCamera}>Tentar de novo</Button>}
      </div>

      <form
        id={formId}
        className="mt-5"
        onSubmit={(event) => {
          event.preventDefault()
          lookup(code)
        }}
        noValidate
      >
        <label htmlFor={`${formId}-codigo`} className="block text-sm font-medium text-secondary-foreground">
          Ou digite os números do código
        </label>
        <div className="mt-2 flex gap-2">
          <Input
            id={`${formId}-codigo`}
            inputMode="numeric"
            autoComplete="off"
            enterKeyHint="search"
            placeholder="7891000100103"
            value={code}
            onChange={(event) => setCode(event.target.value.replace(/[^\d\s-]/g, ''))}
            aria-invalid={Boolean(error)}
            aria-describedby={error ? `${formId}-erro` : undefined}
            className="jf-tabular"
          />
          <Button type="submit" className="shrink-0" disabled={searching}>
            <Search />
            Buscar
          </Button>
        </div>
        <div className="mt-3">
          {searching ? <LoadingLine>Buscando o produto</LoadingLine> : <ErrorLine id={`${formId}-erro`}>{error}</ErrorLine>}
        </div>
      </form>
    </>
  )
}

export function BarcodeSheet({ open, onClose, onLookup }) {
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Código de barras"
      subtitle="Produto de mercado: os valores vêm do Open Food Facts e ficam guardados no seu app."
      media={<ScanBarcode className="mt-4 size-6 shrink-0 text-primary" strokeWidth={1.75} aria-hidden="true" />}
    >
      {open && <Scanner onLookup={onLookup} />}
    </Sheet>
  )
}
