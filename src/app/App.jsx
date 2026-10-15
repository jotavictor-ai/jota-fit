import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { RouterProvider } from 'react-router'
import { router } from '@/app/router'
import { StatusScreen } from '@/components/StatusScreen'
import { UpdatePrompt } from '@/components/UpdatePrompt'
import { AuthProvider } from '@/features/auth/AuthProvider'
import { isFirebaseConfigured } from '@/lib/firebase'

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { refetchOnWindowFocus: false, networkMode: 'offlineFirst' },
    mutations: { networkMode: 'offlineFirst' },
  },
})

export function App() {
  if (!isFirebaseConfigured) {
    return (
      <StatusScreen
        title="Falta configurar o Firebase"
        message="As variáveis VITE_FIREBASE_* não chegaram neste build. Confira o .env.local ou as variáveis da Vercel."
      />
    )
  }

  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <RouterProvider router={router} />
      </AuthProvider>
      <UpdatePrompt />
    </QueryClientProvider>
  )
}
