import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Download, Share2 } from 'lucide-react'
import { ErrorLine } from '@/components/Feedback'
import { Spinner } from '@/components/StatusScreen'
import { Button } from '@/components/ui/button'
import { errorMessage } from '@/lib/errors'
import { gerarArquivos, guardarResumo, lerResumo } from '@/lib/exportacao/arquivos'
import { lerDadosDaConta } from '@/lib/exportacao/leitura'
import { shareableFile } from '@/lib/share'

const DATA = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' })
const NUMERO = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 })

function tamanho(bytes) {
  if (bytes < 1000) return bytes + ' B'
  if (bytes < 1_000_000) return NUMERO.format(bytes / 1000) + ' kB'
  return NUMERO.format(bytes / 1_000_000) + ' MB'
}

function Arquivo({ arquivo, aoAvisar }) {
  const { blob, nome, rotulo } = arquivo
  const compartilhavel = useMemo(() => shareableFile(blob, nome), [blob, nome])
  const [compartilhando, setCompartilhando] = useState(false)
  const ligarDownload = useCallback((link) => {
    if (!link) return
    const url = URL.createObjectURL(blob)
    link.href = url
    return () => URL.revokeObjectURL(url)
  }, [blob])

  async function compartilhar() {
    aoAvisar('')
    setCompartilhando(true)
    try {
      await navigator.share({ files: [compartilhavel] })
    } catch (erro) {
      if (erro.name !== 'AbortError') aoAvisar('O compartilhamento não abriu. Você pode baixar o arquivo.')
    } finally {
      setCompartilhando(false)
    }
  }

  return (
    <li className="flex items-center gap-2 px-5 sm:px-6">
      <a ref={ligarDownload} download={nome} aria-label={'Baixar ' + rotulo}
        className="flex min-h-16 min-w-0 flex-1 items-center justify-between gap-3 rounded-lg py-2 hover:text-primary">
        <span className="min-w-0">
          <span className="block font-semibold">{rotulo}</span>
          <span className="block text-[13px] text-muted-foreground">{nome.split('.').at(-1).toUpperCase()} · {tamanho(blob.size)}</span>
        </span>
        <span className="flex items-center gap-2 text-sm font-semibold"><Download aria-hidden="true" className="size-4" />Baixar</span>
      </a>
      {compartilhavel && (
        <Button type="button" variant="ghost" size="icon" aria-label={'Compartilhar ' + rotulo}
          title={'Compartilhar ' + rotulo} disabled={compartilhando} onClick={compartilhar}><Share2 aria-hidden="true" /></Button>
      )}
    </li>
  )
}

export function DataExportCard({ uid }) {
  const pedido = useRef(null)
  const [resumo, setResumo] = useState(() => lerResumo(uid))
  const [arquivos, setArquivos] = useState(null)
  const [progresso, setProgresso] = useState(null)
  const [aviso, setAviso] = useState('')
  useEffect(() => () => pedido.current?.abort(), [])

  async function exportar() {
    if (pedido.current) return
    const controle = new AbortController()
    pedido.current = controle
    setAviso('')
    setArquivos(null)
    try {
      const leitura = await lerDadosDaConta({ sinal: controle.signal, aoAvancar: setProgresso })
      if (controle.signal.aborted || leitura.uid !== uid) return
      const resultado = gerarArquivos(leitura)
      setArquivos(resultado.arquivos)
      setResumo(resultado.resumo)
      guardarResumo(uid, resultado.resumo)
    } catch (erro) {
      if (!controle.signal.aborted) {
        setAviso(erro.code === 'unavailable'
          ? 'Você precisa de internet para exportar todos os seus dados. Confira a conexão e tente de novo.'
          : errorMessage(erro))
      }
    } finally {
      pedido.current = null
      if (!controle.signal.aborted) setProgresso(null)
    }
  }

  return (
    <section aria-labelledby="titulo-exportacao" className="mt-8">
      <h2 id="titulo-exportacao" className="jf-display mb-4 text-[1.75rem]">Seus dados</h2>
      <div className="jf-surface overflow-hidden rounded-3xl">
        <div className="space-y-4 p-5 sm:p-6">
          <p className="text-[15px] leading-relaxed text-secondary-foreground">
            As planilhas CSV trazem seus treinos, alimentação, peso e skills. O JSON também inclui seu perfil, ficha,
            metas, estatísticas, suplementos, remédios, vínculos e convites.
          </p>
          <Button type="button" className="w-full sm:w-auto" variant={arquivos ? 'secondary' : 'default'} disabled={Boolean(progresso)} onClick={exportar}>
            {progresso ? <Spinner className="size-4 text-current" /> : <Download aria-hidden="true" />}
            {progresso ? 'Exportando' : arquivos ? 'Exportar de novo' : 'Exportar meus dados'}
          </Button>
          {resumo && (
            <p className="text-sm"><span className="block text-muted-foreground">Última exportação neste aparelho</span>
              <time dateTime={resumo.data}>{DATA.format(new Date(resumo.data))}</time> · {tamanho(resumo.bytes)} no total
            </p>
          )}
          <div role="status" className="empty:hidden">
            {progresso && <>
              <progress aria-label="Progresso da exportação" className="block h-1.5 w-full accent-primary" value={progresso.concluidas} max={progresso.total} />
              <p className="mt-2 text-sm text-muted-foreground">{NUMERO.format(progresso.documentos)} {progresso.documentos === 1 ? 'registro lido' : 'registros lidos'}</p>
            </>}
            {arquivos && <p className="font-semibold">Arquivos para baixar</p>}
          </div>
          {aviso && <ErrorLine>{aviso}</ErrorLine>}
        </div>
        {arquivos && <ul aria-label="Arquivos da exportação" className="divide-y divide-border/70 border-t border-border/70">
          {arquivos.map((arquivo) => <Arquivo key={arquivo.nome} arquivo={arquivo} aoAvisar={setAviso} />)}
        </ul>}
      </div>
    </section>
  )
}
