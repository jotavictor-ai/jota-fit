import { UtensilsCrossed } from 'lucide-react'
import { EmptyState, PageHeader } from '@/components/EmptyState'

export function FoodPage() {
  return (
    <>
      <PageHeader title="Comida" subtitle="O que você comeu hoje, contra a meta." />
      <EmptyState
        icon={UtensilsCrossed}
        title="Diário de comida"
        description="Registrar as refeições do dia, bater os macros com a meta e acompanhar água e peso."
        upcoming={[
          'Refeições com busca e código de barras',
          'Macros do dia contra a meta do personal',
          'Água e peso',
        ]}
        phase={4}
      />
    </>
  )
}
