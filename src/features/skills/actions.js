import { useMemo } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { addAttempt, conquer, removeAttempt, sanitizeAttempt, sanitizeEntry, storedSummary, unconquer } from '@/lib/skills/model'
import { commitSkill, commitValidation } from '@/lib/skills/store'
import { settleWrite } from '@/lib/writes'
import { skillKeys, skillProgressQuery } from './queries'

// Uma fila por pessoa: duas gravações seguidas (tentativa, conquista) partem cada uma do resultado da anterior.
const queues = new Map()

// Ações da própria pessoa no mapa: a tela muda na hora (cache do React Query) e a gravação segue para o
// Firestore; sem internet, fica na fila do aparelho ('queued'). Recusa do servidor: a tela volta ao que ele tem.
// `catalog` e `context` (desde quando tem personal) entram no resumo gravado (xp, nível).
export function useSkillActions(uid, { catalog, context }) {
  const queryClient = useQueryClient()

  return useMemo(() => {
    const key = skillKeys.progress(uid)
    const resync = () => queryClient.invalidateQueries({ queryKey: key })
    const settle = (commit) =>
      settleWrite(commit, { onLateError: resync }).catch((error) => {
        resync()
        throw error
      })

    // transform(entrada atual ou null) -> entrada nova ou null (apagar). Devolve 'saved' | 'queued'.
    function change(skill, transform) {
      const job = (queues.get(uid) ?? Promise.resolve()).then(async () => {
        const progress = (await queryClient.ensureQueryData(skillProgressQuery(queryClient, uid))) ?? { skills: {} }
        const before = progress.skills[skill.id] ?? null
        const next = transform(before)
        const skills = { ...progress.skills }
        // A validação do personal fica na tela enquanto a conquista continua (a gravação não toca nela).
        if (next) skills[skill.id] = next.status === 'conquistada' && before?.validatedBy ? { ...next, validatedBy: before.validatedBy } : next
        else delete skills[skill.id]
        const summary = storedSummary(catalog, { skills }, context)
        queryClient.setQueryData(key, { ...progress, skills, ...summary })
        const clear = before?.status === 'conquistada' && next?.status !== 'conquistada' ? ['achievedAt', 'validatedBy'] : []
        // Num objeto: a promessa devolvida direto seria adotada e a fila esperaria o servidor (sem internet, o
        // próximo toque só apareceria quando a rede voltasse).
        return { commit: commitSkill(uid, skill.id, { entry: next ? sanitizeEntry(skill, next) : null, clear, summary }) }
      })
      queues.set(
        uid,
        job.catch(() => {}),
      )
      return job.then(({ commit }) => settle(commit))
    }

    return {
      addAttempt: (skill, attempt) => change(skill, (entry) => addAttempt(skill, entry, sanitizeAttempt(skill, attempt))),
      removeAttempt: (skill, index) => change(skill, (entry) => (entry ? removeAttempt(skill, entry, index) : null)),
      conquer: (skill, date) => change(skill, (entry) => conquer(entry, date)),
      unconquer: (skill) => change(skill, (entry) => (entry ? unconquer(entry) : null)),
    }
  }, [queryClient, uid, catalog, context])
}

// Personal: validar (ou desfazer) a skill conquistada do aluno. Só o campo validatedBy muda.
export function useValidationActions(alunoId, coach) {
  const queryClient = useQueryClient()
  return useMemo(() => {
    const key = skillKeys.progress(alunoId)
    function set(skill, validated) {
      const value = validated ? { uid: coach.uid, name: coach.name, at: Date.now() } : null
      queryClient.setQueryData(key, (old) => {
        if (!old?.skills?.[skill.id]) return old
        const entry = { ...old.skills[skill.id] }
        if (value) entry.validatedBy = value
        else delete entry.validatedBy
        return { ...old, skills: { ...old.skills, [skill.id]: entry } }
      })
      return settleWrite(commitValidation(alunoId, skill.id, validated ? coach : null), {
        onLateError: () => queryClient.invalidateQueries({ queryKey: key }),
      }).catch((error) => {
        queryClient.invalidateQueries({ queryKey: key })
        throw error
      })
    }
    return { validate: (skill) => set(skill, true), undo: (skill) => set(skill, false) }
  }, [queryClient, alunoId, coach])
}
