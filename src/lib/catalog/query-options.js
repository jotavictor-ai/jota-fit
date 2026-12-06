// Estes arquivos são locais ao PWA. Até sem rede a leitura do SW termina em dados ou erro.
export const catalogQueryOptions = {
  networkMode: 'always',
  refetchOnReconnect: true,
  retry: 1,
  staleTime: Infinity,
  gcTime: Infinity,
}
