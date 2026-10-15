// Sair num aparelho que pode ser de outra pessoa: nada do usuário fica no navegador.
export const STORAGE_PREFIX = 'jotafit:'

export function clearAppStorage(storage) {
  const keys = []
  for (let i = 0; i < storage.length; i += 1) {
    const key = storage.key(i)
    if (key?.startsWith(STORAGE_PREFIX)) keys.push(key)
  }
  for (const key of keys) storage.removeItem(key)
}

// Ordem: signOut, terminate, clearIndexedDbPersistence, react-query, localStorage, recarregar em /entrar.
// O cache offline só limpa com o Firestore encerrado; se outra aba segurar o banco, segue e recarrega mesmo assim.
export async function signOutAndClear({ signOut, terminate, clearPersistence, queryClient, storage, goTo }) {
  await signOut()
  let cacheCleared = true
  try {
    await terminate()
    await clearPersistence()
  } catch {
    cacheCleared = false
  }
  queryClient.clear()
  clearAppStorage(storage)
  goTo('/entrar')
  return { cacheCleared }
}
