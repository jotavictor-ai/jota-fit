import { useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { Check, Undo2 } from 'lucide-react'
import { ErrorBlock, ErrorLine, LoadingLine } from '@/components/Feedback'
import { Button } from '@/components/ui/button'
import { useAuth } from '@/features/auth/AuthProvider'
import { errorMessage } from '@/lib/errors'
import { formatAttempt, pendingValidations } from '@/lib/skills/model'
import { formatDayMonth } from '@/lib/training/dates'
import { useValidationActions } from './actions'
import { useStudentSkills } from './queries'
import { SkillNode } from './SkillNode'
import { LevelCard, Overview, TrackHeader, TrackTabs } from './SkillsPage'
import { Trail } from './Trail'

// Uma conquista esperando o personal: o que foi feito (data, melhor marca) e "Validar"; validada agora, "Desfazer".
function PendingRow({ item, alunoId, validated, onValidate, onUndo }) {
  const { skill, entry } = item
  return (
    <li className="flex items-center gap-3 py-3 pl-3 pr-2">
      <Link to={`/skills/${skill.id}?aluno=${alunoId}`} className="flex min-w-0 flex-1 items-center gap-3 rounded-2xl focus-visible:outline-offset-2">
        <SkillNode skill={skill} state={validated ? 'conquistada' : 'aguardando'} size={44} />
        <span className="min-w-0 flex-1">
          <span className="block truncate font-semibold leading-snug">{skill.name}</span>
          <span className="block text-[13px] leading-snug text-muted-foreground">
            {formatDayMonth(entry.achievedAt)}
            {entry.best ? ` · melhor ${formatAttempt(skill, entry.best)}` : ''}
          </span>
          {validated && <span role="status" className="block text-[13px] font-medium text-primary">Validada · {skill.xp} XP confirmados</span>}
        </span>
      </Link>
      {validated ? (
        <Button variant="ghost" size="sm" className="shrink-0 px-3" onClick={onUndo} aria-label={`Desfazer a validação de ${skill.name}`}>
          <Undo2 />
          Desfazer
        </Button>
      ) : (
        <Button size="sm" className="shrink-0" onClick={onValidate} aria-label={`Validar ${skill.name}`}>
          <Check />
          Validar
        </Button>
      )}
    </li>
  )
}

// Aba Skills do aluno (personal com vínculo ativo): o que espera validação, o nível e o mapa do aluno só leitura.
export function StudentSkills({ alunoId, first }) {
  const { user, profile } = useAuth()
  const student = useStudentSkills(alunoId)
  const view = student.view
  const validation = useValidationActions(alunoId, { uid: user.uid, name: profile.name })
  // Validadas nesta visita continuam na lista, com "Desfazer" (some ao sair da tela).
  const [validatedNow, setValidatedNow] = useState([])
  const [error, setError] = useState(null)
  const [params, setParams] = useSearchParams()

  if (student.error) return <ErrorBlock message={errorMessage(student.error)} onRetry={student.refetch} />
  if (!view) return <LoadingLine>Carregando o mapa de {first}</LoadingLine>

  const pending = pendingValidations(view.catalog, view.progress, view.context.coachSince)
  const keptIds = new Set(pending.map((item) => item.skill.id))
  const rows = [
    ...pending,
    ...validatedNow
      .filter((id) => !keptIds.has(id) && view.progress.skills[id]?.validatedBy?.uid === user.uid)
      .map((id) => ({ skill: view.catalog.byId.get(id), entry: view.progress.skills[id], validated: true })),
  ]
  const run = (promise) => {
    setError(null)
    promise.catch((err) => setError(errorMessage(err)))
  }

  const asked = params.get('trilha')
  const trackId = asked === 'todas' || view.catalog.trackById.has(asked) ? asked : (view.next?.track ?? view.catalog.tracks[0].id)
  const track = view.catalog.trackById.get(trackId)
  const select = (id) => {
    const next = new URLSearchParams(params)
    next.set('trilha', id)
    setParams(next, { replace: true, preventScrollReset: true })
  }

  return (
    <div className="grid grid-cols-1 gap-8">
      <section aria-labelledby="validar-titulo">
        <h2 id="validar-titulo" className="jf-display mb-4 text-[1.75rem]">
          Aguardando validação
        </h2>
        {rows.length ? (
          <ul className="jf-surface divide-y divide-border/70 rounded-3xl">
            {rows.map((item) => (
              <PendingRow
                key={item.skill.id}
                item={item}
                alunoId={alunoId}
                validated={Boolean(item.validated)}
                onValidate={() => {
                  setValidatedNow((list) => (list.includes(item.skill.id) ? list : [...list, item.skill.id]))
                  run(validation.validate(item.skill))
                }}
                onUndo={() => {
                  setValidatedNow((list) => list.filter((id) => id !== item.skill.id))
                  run(validation.undo(item.skill))
                }}
              />
            ))}
          </ul>
        ) : (
          <p className="jf-surface rounded-3xl px-5 py-4 text-muted-foreground">Nada esperando agora. Quando {first} marcar uma skill como conquistada, ela aparece aqui.</p>
        )}
        <div className="mt-2">
          <ErrorLine>{error}</ErrorLine>
        </div>
      </section>

      <section aria-labelledby="mapa-aluno">
        <h2 id="mapa-aluno" className="jf-display mb-4 text-[1.75rem]">
          Mapa de {first}
        </h2>
        <LevelCard view={view} coachName="você" linkFor={(skill) => `/skills/${skill.id}?aluno=${alunoId}`} />
        <TrackTabs
          tracks={view.catalog.tracks}
          value={trackId}
          onChange={select}
          label={`Trilhas de ${first}`}
          className="mt-4"
        />
        {trackId === 'todas' ? (
          <Overview view={view} onSelect={select} />
        ) : (
          <>
            <TrackHeader view={view} track={track} />
            <Trail view={view} track={track} linkFor={(skill) => `/skills/${skill.id}?aluno=${alunoId}`} />
          </>
        )}
      </section>
    </div>
  )
}
