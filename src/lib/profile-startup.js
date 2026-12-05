import { buildNewProfile } from './profile-model.js'

export async function openProfile(user, { getCached, getServer, create, onFresh, mark }) {
  const cached = await getCached().catch(() => null)
  if (cached?.exists()) {
    const current = cached.data()
    mark('profile-cache')
    if (onFresh) {
      getServer().then((fresh) => {
        if (fresh.exists()) onFresh(fresh.data(), user.uid, current)
      }).catch(() => {})
    }
    return current
  }

  // Sem cache, apenas a resposta do servidor pode dizer que é a primeira abertura.
  const fresh = await getServer()
  if (fresh.exists()) {
    mark('profile-server')
    return fresh.data()
  }
  await create(user)
  mark('profile-server')
  return { ...buildNewProfile(user, new Date()), isNew: true }
}
