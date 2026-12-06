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

// O cache offline só limpa com o Firestore encerrado. Outra aba pode impedir a limpeza.
export async function retryPersistenceClear({ terminate, clearPersistence }) {
  await terminate()
  await clearPersistence()
}

// Depois de terminar o Firestore, recarregar cria uma instância utilizável para o próximo login.
export async function retryLogoutCleanup({ terminate, clearPersistence, goTo }) {
  await retryPersistenceClear({ terminate, clearPersistence })
  goTo('/entrar')
}

// Ordem: signOut, terminate, clearIndexedDbPersistence, react-query, localStorage, recarregar em /entrar.
export async function signOutAndClear({ signOut, terminate, clearPersistence, queryClient, storage, goTo }) {
  await signOut()
  let cacheCleared = true
  try {
    await retryPersistenceClear({ terminate, clearPersistence })
  } catch {
    cacheCleared = false
  }
  queryClient.clear()
  clearAppStorage(storage)
  goTo(cacheCleared ? '/entrar' : '/entrar?limpeza=pendente')
  return { cacheCleared }
}
