import { Link } from 'react-router'
import { ChevronLeft } from 'lucide-react'
import { Button } from '@/components/ui/button'

// "← Treino": volta para a tela de cima, com alvo de 44 px.
export function BackLink({ to, children, onClick }) {
  return (
    <Button asChild variant="ghost" size="sm" className="-ml-3 mt-2">
      <Link to={to} onClick={onClick}>
        <ChevronLeft />
        {children}
      </Link>
    </Button>
  )
}
