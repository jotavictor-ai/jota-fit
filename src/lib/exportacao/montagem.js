import { Bytes, DocumentReference, GeoPoint, Timestamp } from 'firebase/firestore'

// O app também grava horários em milissegundos dentro de séries, refeições e marcações.
const HORARIOS = new Set(['at', 'createdAt', 'updatedAt', 'startedAt', 'finishedAt', 'doneAt', 'expiresAt'])

function normalizar(valor, campo) {
  if (valor instanceof Timestamp) {
    if (valor.nanoseconds % 1_000_000 === 0) return valor.toDate().toISOString()
    const segundo = new Date(valor.seconds * 1000).toISOString()
    return segundo.replace('000Z', String(valor.nanoseconds).padStart(9, '0') + 'Z')
  }
  if (valor instanceof Date) return valor.toISOString()
  if (typeof valor === 'number' && HORARIOS.has(campo) && Number.isFinite(new Date(valor).getTime())) {
    return new Date(valor).toISOString()
  }
  if (valor instanceof DocumentReference) return valor.path
  if (valor instanceof GeoPoint) return { latitude: valor.latitude, longitude: valor.longitude }
  if (valor instanceof Bytes) return valor.toBase64()
  if (Array.isArray(valor)) return valor.map((item) => normalizar(item))
  if (valor && typeof valor === 'object') {
    return Object.fromEntries(Object.entries(valor).map(([chave, item]) => [chave, normalizar(item, chave)]))
  }
  return valor
}

function exportarDocumento(colecao, { id, dados }) {
  // O ID do convite e inviteToken abrem o link. O histórico do acompanhamento pode sair sem eles.
  if (colecao === 'invites') return { dados: normalizar(dados) }
  if (colecao === 'coachLinks') {
    dados = Object.fromEntries(Object.entries(dados).filter(([campo]) => campo !== 'inviteToken'))
  }
  return { id, dados: normalizar(dados) }
}

export function montarExportacao({ uid, email, perfil, colecoes }, quando) {
  const grupos = Object.entries(colecoes)
  return {
    versaoFormato: 1,
    exportadoEm: quando.toISOString(),
    uid,
    email,
    contagens: Object.fromEntries(grupos.map(([nome, documentos]) => [nome, documentos.length])),
    perfil: normalizar(perfil),
    colecoes: Object.fromEntries(grupos.map(([nome, documentos]) => [
      nome, documentos.map((documento) => exportarDocumento(nome, documento)),
    ])),
  }
}
