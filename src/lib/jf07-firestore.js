import { collection, doc, getDocFromServer, getDocs, getDocsFromCache, getDocsFromServer, writeBatch } from 'firebase/firestore'
import { db } from '@/lib/firebase'
import { serverOrCache } from '@/lib/reads'
import { chunksOf, joinFoodDay, joinProgram, joinSession } from './jf07-v2'

function pathRef(path, kind) {
  const [users, uid, ...relative] = path.split('/')
  if (users !== 'users' || !uid) throw new Error('Caminho v2 inválido.')
  const root = doc(db, 'users', uid)
  return kind === 'collection' ? collection(root, ...relative) : doc(root, ...relative)
}

async function children(path, serverOnly = false) {
  const target = pathRef(path, 'collection')
  const snap = serverOnly ? await getDocsFromServer(target) : await serverOrCache(() => getDocs(target), () => getDocsFromCache(target))
  return new Map(snap.docs.map((item) => [item.ref.path, item.data()]))
}

// O pai pode vir do cache do aparelho e os filhos do servidor. Se outro escritor (outro aparelho ou o
// adaptador do Alfred) mudou os filhos, o pai antigo aponta para filho que não existe mais: em vez de
// falhar, relê o pai do servidor e remonta tudo com dados do mesmo momento.
async function joinConsistent(path, data, serverOnly, gather, join) {
  try {
    return join(data, path, await gather(data, serverOnly))
  } catch (error) {
    if (serverOnly || !String(error?.message).startsWith('Documento v2 incompleto')) throw error
    const fresh = await getDocFromServer(pathRef(path))
    if (!fresh.exists()) throw error
    const current = { ...fresh.data(), ...('id' in data && { id: data.id }) }
    return join(current, path, await gather(current, true))
  }
}

async function programChildren(path, data, serverOnly) {
  const lookup = await children(`${path}/days`, serverOnly)
  await Promise.all(Array.from({ length: data.dayCount ?? 0 }, async (_, index) => {
    const dayPath = `${path}/days/${String(index).padStart(2, '0')}`
    if (!lookup.has(dayPath)) return
    for (const [key, value] of await children(`${dayPath}/items`, serverOnly)) lookup.set(key, value)
  }))
  return lookup
}

async function sessionChildren(path, data, serverOnly) {
  const lookup = await children(`${path}/exercises`, serverOnly)
  await Promise.all(Array.from({ length: data.exerciseCount ?? 0 }, async (_, index) => {
    const exercisePath = `${path}/exercises/${String(index).padStart(2, '0')}`
    if (!lookup.has(exercisePath)) return
    for (const [key, value] of await children(`${exercisePath}/sets`, serverOnly)) lookup.set(key, value)
  }))
  return lookup
}

export function readProgramV2(path, data, { serverOnly = false } = {}) {
  return joinConsistent(path, data, serverOnly, (current, server) => programChildren(path, current, server), joinProgram)
}

export function readSessionV2(path, data, { serverOnly = false } = {}) {
  return joinConsistent(path, data, serverOnly, (current, server) => sessionChildren(path, current, server), joinSession)
}

export function readFoodDayV2(path, data, { serverOnly = false } = {}) {
  return joinConsistent(path, data, serverOnly, (_, server) => children(`${path}/items`, server), joinFoodDay)
}

export function commitV2Writes(writes, { updateParent = false } = {}) {
  const commits = []
  for (const [chunkIndex, chunk] of chunksOf(writes).entries()) {
    const batch = writeBatch(db)
    for (const [index, write] of chunk.entries()) {
      const ref = pathRef(write.path)
      if (chunkIndex === 0 && index === 0 && updateParent) batch.update(ref, write.data)
      else batch.set(ref, write.data)
    }
    commits.push(batch.commit())
  }
  return Promise.all(commits)
}
