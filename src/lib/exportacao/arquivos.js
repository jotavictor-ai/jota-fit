import { montarExportacao } from './montagem.js'
import { montarPlanilhas } from './planilhas.js'

const PLANILHAS = { treino: 'Séries de treino', alimentacao: 'Alimentação', peso: 'Peso', skills: 'Skills' }

export function gerarArquivos(leitura, quando = new Date()) {
  const dados = montarExportacao(leitura, quando)
  const dia = dados.exportadoEm.slice(0, 10)
  const arquivos = [{
    rotulo: 'Dados completos', nome: 'jota-fit-dados-' + dia + '.json',
    blob: new Blob([JSON.stringify(dados, null, 2) + '\n'], { type: 'application/json' }),
  }]
  for (const [tipo, texto] of Object.entries(montarPlanilhas(dados))) {
    arquivos.push({
      rotulo: PLANILHAS[tipo], nome: 'jota-fit-' + tipo + '-' + dia + '.csv',
      blob: new Blob([texto], { type: 'text/csv' }),
    })
  }
  const bytes = arquivos.reduce((soma, arquivo) => soma + arquivo.blob.size, 0)
  return { arquivos, resumo: { data: dados.exportadoEm, bytes } }
}

const chaveResumo = (uid) => 'jotafit:ultima-exportacao:' + uid

export function lerResumo(uid) {
  try {
    const resumo = JSON.parse(globalThis.localStorage?.getItem(chaveResumo(uid)) ?? 'null')
    return Number.isSafeInteger(resumo?.bytes) && resumo.bytes > 0 && Number.isFinite(Date.parse(resumo.data)) ? resumo : null
  } catch {
    return null
  }
}

export function guardarResumo(uid, { data, bytes }) {
  try {
    globalThis.localStorage?.setItem(chaveResumo(uid), JSON.stringify({ data, bytes }))
  } catch {
    // Mesmo sem armazenamento local, os arquivos continuam disponíveis nesta tela.
  }
}
