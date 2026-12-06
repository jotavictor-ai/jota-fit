import { collection, doc, getDocs, getDocsFromCache, getDocsFromServer, writeBatch } from 'firebase/firestore'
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

export async function readProgramV2(path, data, { serverOnly = false } = {}) {
  const lookup = await children(`${path}/days`, serverOnly)
  await Promise.all(Array.from({ length: data.dayCount ?? 0 }, async (_, index) => {
    const dayPath = `${path}/days/${String(index).padStart(2, '0')}`
    if (!lookup.has(dayPath)) return
    for (const [key, value] of await children(`${dayPath}/items`, serverOnly)) lookup.set(key, value)
  }))
  return joinProgram(data, path, lookup)
}

export async function readSessionV2(path, data, { serverOnly = false } = {}) {
  const lookup = await children(`${path}/exercises`, serverOnly)
  await Promise.all(Array.from({ length: data.exerciseCount ?? 0 }, async (_, index) => {
    const exercisePath = `${path}/exercises/${String(index).padStart(2, '0')}`
    if (!lookup.has(exercisePath)) return
    for (const [key, value] of await children(`${exercisePath}/sets`, serverOnly)) lookup.set(key, value)
  }))
  return joinSession(data, path, lookup)
}

export async function readFoodDayV2(path, data, { serverOnly = false } = {}) {
  return joinFoodDay(data, path, await children(`${path}/items`, serverOnly))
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
