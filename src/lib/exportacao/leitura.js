import {
  collection, doc, documentId, getDocFromServer, getDocsFromServer, limit, or, orderBy,
  query, startAfter, waitForPendingWrites, where,
} from 'firebase/firestore'
import { auth, db } from '@/lib/firebase'
import { serverOrCache, unavailableError } from '@/lib/reads'
import { readFoodDayV2, readProgramV2, readSessionV2 } from '@/lib/jf07-firestore'

const POR_PAGINA = 100
const V2_READERS = { programs: readProgramV2, sessions: readSessionV2, foodDays: readFoodDayV2 }
// Subcoleções conhecidas do app, inclusive as duas antigas cobertas pela regra genérica.
// A regra de skills permite só o documento progress, lido pelo caminho exato abaixo.
const SUBCOLECOES = [
  'programs', 'exercises', 'sessions', 'exerciseStats', 'foodDays', 'foods', 'meals', 'weights',
  'stats', 'intake', 'nutrition', 'supplements', 'supplementDays', 'goals', 'foodLogs',
]

function origens(uid) {
  const perfil = doc(db, 'users', uid)
  return [
    ['perfil', perfil],
    ...SUBCOLECOES.map((nome) => [nome, collection(perfil, nome)]),
    ['skills', doc(perfil, 'skills', 'progress')],
    ['coachLinks', query(collection(db, 'coachLinks'), or(where('personalUid', '==', uid), where('alunoId', '==', uid)))],
    ['invites', query(collection(db, 'invites'), where('personalUid', '==', uid))],
  ]
}

function conferirConta(uid, sinal) {
  if (sinal?.aborted) throw new DOMException('Exportação interrompida.', 'AbortError')
  if (!uid || auth.currentUser?.uid !== uid) throw Object.assign(new Error('Entre de novo.'), { code: 'unauthenticated' })
  if (globalThis.navigator?.onLine === false) throw unavailableError()
}

export async function lerDadosDaConta({ aoAvancar, sinal } = {}) {
  const { uid, email } = auth.currentUser ?? {}
  conferirConta(uid, sinal)
  const fontes = origens(uid)
  let concluidas = 0
  let documentos = 0
  const informar = () => aoAvancar?.({ concluidas, total: fontes.length, documentos })

  async function doServidor(acao) {
    conferirConta(uid, sinal)
    // O prazo vale para cada página. Se expirar, a exportação inteira falha.
    const resposta = await serverOrCache(acao, () => Promise.reject(unavailableError()), 20_000)
    conferirConta(uid, sinal)
    if (resposta?.metadata?.hasPendingWrites || resposta?.metadata?.fromCache) throw unavailableError()
    return resposta
  }

  informar()
  await doServidor(() => waitForPendingWrites(db))
  const colecoes = {}
  let perfil = null
  for (const [nome, alvo] of fontes) {
    if (alvo.type === 'document') {
      const snap = await doServidor(() => getDocFromServer(alvo))
      if (nome === 'perfil') perfil = snap.exists() ? snap.data() : null
      else colecoes[nome] = snap.exists() ? [{ id: snap.id, dados: snap.data() }] : []
      if (snap.exists()) documentos++
    } else {
      const registros = []
      let cursor
      do {
        const pagina = query(alvo, orderBy(documentId()), ...(cursor ? [startAfter(cursor)] : []), limit(POR_PAGINA))
        const snap = await doServidor(() => getDocsFromServer(pagina))
        for (const item of snap.docs) {
          const data = item.data()
          const dados = data.schemaVersion === 2 && V2_READERS[nome]
            ? await V2_READERS[nome](item.ref.path, data, { serverOnly: true }) : data
          conferirConta(uid, sinal)
          registros.push({ id: item.id, dados })
        }
        documentos += snap.size
        cursor = snap.size === POR_PAGINA ? snap.docs.at(-1) : null
        if (cursor) informar()
      } while (cursor)
      colecoes[nome] = registros
    }
    concluidas++
    informar()
  }
  conferirConta(uid, sinal)
  return { uid, email, perfil, colecoes }
}
