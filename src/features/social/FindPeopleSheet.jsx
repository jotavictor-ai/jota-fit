import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { ChevronRight, Globe, Lock, Search, Users, X } from 'lucide-react'
import { Avatar } from '@/components/Avatar'
import { ErrorBlock, LoadingLine } from '@/components/Feedback'
import { Sheet } from '@/components/Sheet'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { errorMessage } from '@/lib/errors'
import { useClubPeers, useSearchOpenProfiles } from './queries'

function PersonRow({ person, subtitle, onSelect }) {
  const isPrivate = person.private !== false
  return (
    <li>
      <Link
        to={`/comunidade/pessoa/${person.uid}`}
        onClick={onSelect}
        className="flex min-h-14 items-center gap-3 px-4 py-3 transition-colors duration-150 ease-out hover:bg-secondary/50 focus-visible:-outline-offset-2"
      >
        <Avatar name={person.name} photoURL={person.photoURL} className="size-10" />
        <span className="min-w-0 flex-1">
          <span className="block truncate font-semibold text-foreground">{person.name}</span>
          <span className="mt-0.5 flex items-center gap-1.5 text-[12px] text-muted-foreground">
            {isPrivate ? (
              <Lock className="size-3 shrink-0" aria-hidden="true" />
            ) : (
              <Globe className="size-3 shrink-0" aria-hidden="true" />
            )}
            <span className="truncate">{subtitle ?? (isPrivate ? 'Perfil fechado' : 'Perfil aberto')}</span>
          </span>
        </span>
        <ChevronRight className="size-5 shrink-0 text-muted-foreground" aria-hidden="true" />
      </Link>
    </li>
  )
}

export function FindPeopleSheet({ open, onClose, uid }) {
  const [rawTerm, setRawTerm] = useState('')
  const [debouncedTerm, setDebouncedTerm] = useState('')

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedTerm(rawTerm.trim()), 200)
    return () => clearTimeout(timer)
  }, [rawTerm])

  const searchQuery = useSearchOpenProfiles(uid, debouncedTerm, { enabled: open })
  const peersQuery = useClubPeers(uid, { enabled: open })

  const results = searchQuery.data ?? []
  const peers = peersQuery.data ?? []

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Encontrar pessoas"
      subtitle="Busque perfis abertos ou abra o perfil de colegas das suas turmas."
    >
      <div className="space-y-6 pt-1">
        <div>
          <label htmlFor="social-search-input" className="sr-only">
            Buscar pessoas pelo nome
          </label>
          <div className="relative">
            <Search
              className="pointer-events-none absolute left-3.5 top-1/2 size-[18px] -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <Input
              id="social-search-input"
              value={rawTerm}
              onChange={(event) => setRawTerm(event.target.value)}
              placeholder="Buscar por nome"
              autoComplete="off"
              className="pl-10 pr-11"
            />
            {rawTerm && (
              <Button
                type="button"
                size="icon"
                variant="ghost"
                aria-label="Limpar busca"
                onClick={() => {
                  setRawTerm('')
                  setDebouncedTerm('')
                }}
                className="absolute right-0.5 top-1/2 size-11 -translate-y-1/2 text-muted-foreground"
              >
                <X className="size-4" />
              </Button>
            )}
          </div>
          <p className="mt-2 text-[12px] text-muted-foreground">
            A busca mostra apenas perfis abertos. Perfis fechados aparecem nas suas turmas.
          </p>
        </div>

        <section aria-labelledby="open-profiles-heading">
          <h3 id="open-profiles-heading" className="mb-2.5 text-sm font-semibold text-foreground">
            {debouncedTerm ? 'Perfis encontrados' : 'Perfis abertos'}
          </h3>
          {searchQuery.isPending ? (
            <LoadingLine>Buscando perfis</LoadingLine>
          ) : searchQuery.isError ? (
            <ErrorBlock message={errorMessage(searchQuery.error)} onRetry={() => searchQuery.refetch()} />
          ) : results.length === 0 ? (
            <p className="rounded-2xl bg-background/60 px-4 py-3.5 text-sm text-muted-foreground">
              {debouncedTerm
                ? `Nenhum perfil aberto encontrado para "${debouncedTerm}".`
                : 'Nenhum outro perfil aberto ainda.'}
            </p>
          ) : (
            <ul className="divide-y divide-border/70 overflow-hidden rounded-2xl bg-background/60">
              {results.map((person) => (
                <PersonRow key={person.uid} person={person} onSelect={onClose} />
              ))}
            </ul>
          )}
        </section>

        <section aria-labelledby="club-peers-heading">
          <div className="mb-2.5 flex items-center gap-2">
            <Users className="size-4 text-primary" aria-hidden="true" />
            <h3 id="club-peers-heading" className="text-sm font-semibold text-foreground">
              Das suas turmas
            </h3>
          </div>
          {peersQuery.isPending ? (
            <LoadingLine>Carregando colegas das turmas</LoadingLine>
          ) : peersQuery.isError ? (
            <ErrorBlock message={errorMessage(peersQuery.error)} onRetry={() => peersQuery.refetch()} />
          ) : peers.length === 0 ? (
            <p className="rounded-2xl bg-background/60 px-4 py-3.5 text-sm text-muted-foreground">
              Nenhum colega das suas turmas entrou no feed ainda.
            </p>
          ) : (
            <ul className="divide-y divide-border/70 overflow-hidden rounded-2xl bg-background/60">
              {peers.map((peer) => (
                <PersonRow
                  key={peer.uid}
                  person={peer}
                  subtitle={`${peer.clubName} · ${peer.private ? 'Perfil fechado' : 'Perfil aberto'}`}
                  onSelect={onClose}
                />
              ))}
            </ul>
          )}
        </section>
      </div>
    </Sheet>
  )
}
