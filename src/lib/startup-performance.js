// Só Performance Timeline local. Nenhum nome, UID, URL de perfil ou envio.
export function markStartup(stage) {
  const timing = globalThis.performance
  const name = `jotafit:${stage}`
  if (timing?.mark && !timing.getEntriesByName?.(name)?.length) timing.mark(name)
}
